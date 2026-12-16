import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server, type Socket } from 'socket.io'
import type { ClientToServerEvents, FighterSnapshot, HitEvent, HitKind, PropKind, ServerToClientEvents } from '../shared/protocol'
import { EMOTE_COOLDOWN_MS, TOURNAMENT, isBotLevel, isElement, isEmote, otherSlot, type BotLevel, type Slot } from '../shared/rules'
import { randomUUID } from 'node:crypto'
import { startBot } from './bot'
import { Room, defaultHooks } from './room'
import { Tournament } from './tournament'

const PORT = Number(process.env.PORT ?? 3101)
const IS_PROD = process.env.NODE_ENV === 'production'
const RECONNECT_GRACE_MS = 30_000

interface SocketData {
  code?: string
  slot?: Slot
  tcode?: string
  playerId?: string
  watch?: string
  emoteAt?: number
}
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>

const app = express()
const httpServer = createServer(app)
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
  cors: CLIENT_ORIGINS.length > 0 ? { origin: CLIENT_ORIGINS } : undefined,
})

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/client')
app.get('/health', (_req, res) => res.send('ok'))

if (IS_PROD && existsSync(clientDist)) {
  // Built files have a content hash in their name: browsers may keep them for good.
  app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(clientDist))
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')))
}

const rooms = new Map<string, Room>()
const tournaments = new Map<string, Tournament>()
const matchRooms = new Map<string, { tournament: Tournament; matchId: number }>()
const pendingRemovals = new Map<string, NodeJS.Timeout>()
const botCalls = new Map<string, number>()
const botKeys = new Map<string, BotLevel>()
const BOT_CALL_COOLDOWN_MS = 4000

const removalKey = (code: string, slot: Slot) => `${code}:${slot}`

const watchChannel = (code: string) => `W:${code}`

function broadcast(room: Room) {
  io.to([room.code, watchChannel(room.code)]).emit('room:state', room.toState())
}

function freeCode(): string {
  let code: string
  do code = randomCode()
  while (rooms.has(code) || tournaments.has(code))
  return code
}

function createRoom(): Room {
  const room = new Room(freeCode(), defaultHooks(broadcast))
  rooms.set(room.code, room)
  return room
}

const channel = (t: Tournament) => `T:${t.code}`

function socketsIn(name: string): GameSocket[] {
  const ids = io.sockets.adapter.rooms.get(name)
  if (!ids) return []
  return [...ids].map((id) => io.sockets.sockets.get(id)).filter((s): s is GameSocket => !!s)
}

function createTournament(): Tournament {
  const tournament: Tournament = new Tournament(freeCode(), {
    onChange: broadcastTournament,
    schedule: (fn, ms) => {
      const t = setTimeout(fn, ms)
      return () => clearTimeout(t)
    },
    now: () => Date.now(),
    openMatch: (t, matchId, [a, b]) => {
      const code = freeCode()
      const room = new Room(
        code,
        defaultHooks((r) => {
          broadcast(r)
          t.matchUpdate(matchId, r.toState())
        }),
        { tournament: true, map: t.map },
      )
      rooms.set(code, room)
      matchRooms.set(code, { tournament: t, matchId })
      room.addPlayer(t.nameOf(a), t.botLevelOf(a))
      room.addPlayer(t.nameOf(b), t.botLevelOf(b))
      if (!t.isConnected(a)) room.setDisconnected(0)
      if (!t.isConnected(b)) room.setDisconnected(1)
      return code
    },
    closeMatch: (code, immediate) => {
      if (immediate) disposeMatchRoom(code)
      else setTimeout(() => disposeMatchRoom(code), TOURNAMENT.roomCleanupMs)
    },
  })
  tournaments.set(tournament.code, tournament)
  return tournament
}

function disposeMatchRoom(code: string) {
  const room = rooms.get(code)
  if (!room) return
  room.dispose()
  rooms.delete(code)
  const entry = matchRooms.get(code)
  matchRooms.delete(code)
  for (const socket of socketsIn(watchChannel(code))) {
    socket.leave(watchChannel(code))
    if (socket.data.watch === code) socket.data.watch = undefined
  }
  entry?.tournament.clearWatchers(code)
  for (const socket of socketsIn(code)) {
    socket.leave(code)
    if (socket.data.code === code) {
      socket.data.code = undefined
      socket.data.slot = undefined
    }
  }
}

function broadcastTournament(t: Tournament) {
  if (!tournaments.has(t.code)) return
  io.to(channel(t)).emit('tournament:state', t.toState())
  for (const socket of socketsIn(channel(t))) syncMatch(socket, t)
}

function syncMatch(socket: GameSocket, t: Tournament) {
  const { playerId } = socket.data
  if (!playerId) return
  syncWatch(socket, t, playerId)
  const current = t.currentMatch(playerId)
  if (!current || (socket.data.code === current.roomCode && socket.data.slot === current.slot)) return
  const room = rooms.get(current.roomCode)
  if (!room) return
  if (socket.data.code) socket.leave(socket.data.code)
  socket.data.code = room.code
  socket.data.slot = current.slot
  socket.join(room.code)
  if (t.isConnected(playerId)) room.setConnected(current.slot, true)
  socket.emit('room:state', room.toState())
}

function syncWatch(socket: GameSocket, t: Tournament, playerId: string) {
  const wanted = t.watchedRoom(playerId) ?? undefined
  if (socket.data.watch === wanted) return
  if (socket.data.watch) socket.leave(watchChannel(socket.data.watch))
  socket.data.watch = wanted
  const room = wanted ? rooms.get(wanted) : undefined
  if (!room) {
    socket.data.watch = undefined
    return
  }
  socket.join(watchChannel(room.code))
  socket.emit('room:state', room.toState())
}

function detachTournament(socket: GameSocket) {
  socket.leave(`T:${socket.data.tcode}`)
  if (socket.data.code) socket.leave(socket.data.code)
  if (socket.data.watch) socket.leave(watchChannel(socket.data.watch))
  socket.data.tcode = undefined
  socket.data.playerId = undefined
  socket.data.code = undefined
  socket.data.slot = undefined
  socket.data.watch = undefined
}

function attachTournament(socket: GameSocket, t: Tournament, playerId: string) {
  const key = `${channel(t)}:${playerId}`
  const pending = pendingRemovals.get(key)
  if (pending) {
    clearTimeout(pending)
    pendingRemovals.delete(key)
  }
  socket.data.tcode = t.code
  socket.data.playerId = playerId
  socket.join(channel(t))
  t.setConnected(playerId, true)
  socket.emit('tournament:state', t.toState())
  syncMatch(socket, t)
}

function deleteTournamentIfEmpty(t: Tournament) {
  if (t.activeHumans > 0 || !tournaments.has(t.code)) return
  tournaments.delete(t.code)
  t.dispose()
  for (const [code, entry] of matchRooms) if (entry.tournament === t) disposeMatchRoom(code)
  for (const socket of socketsIn(channel(t))) {
    socket.data.tcode = undefined
    socket.data.playerId = undefined
    socket.disconnect(true)
  }
}

function tournamentOf(socket: GameSocket) {
  const { tcode, playerId } = socket.data
  const tournament = tcode ? tournaments.get(tcode) : undefined
  return tournament && playerId ? { tournament, playerId } : null
}

function deleteRoomIfEmpty(room: Room) {
  if (!room.isEmpty) return
  room.dispose()
  rooms.delete(room.code)
  botCalls.delete(room.code)
}

/** Duel rooms where someone is waiting for a classmate and no bot is on its way. */
function openRooms(except?: string): Room[] {
  const now = Date.now()
  return [...rooms.values()].filter(
    (room) =>
      room.code !== except &&
      !room.tournament &&
      !matchRooms.has(room.code) &&
      room.currentPhase === 'waiting' &&
      room.isEmptySeat &&
      !room.isEmpty &&
      room.hasConnectedPlayer &&
      now - (botCalls.get(room.code) ?? 0) >= BOT_CALL_COOLDOWN_MS,
  )
}

function randomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('')
}

function attach(socket: GameSocket, room: Room, slot: Slot) {
  const pending = pendingRemovals.get(removalKey(room.code, slot))
  if (pending) {
    clearTimeout(pending)
    pendingRemovals.delete(removalKey(room.code, slot))
  }
  socket.data.code = room.code
  socket.data.slot = slot
  socket.join(room.code)
  socket.emit('room:state', room.toState())
}

function leave(socket: GameSocket) {
  const ctx = tournamentOf(socket)
  if (ctx || socket.data.tcode) {
    detachTournament(socket)
    if (ctx) {
      ctx.tournament.leave(ctx.playerId)
      deleteTournamentIfEmpty(ctx.tournament)
    }
    return
  }
  const { code, slot } = socket.data
  socket.data.code = undefined
  socket.data.slot = undefined
  if (code === undefined || slot === undefined) return
  socket.leave(code)
  const room = rooms.get(code)
  if (!room) return
  room.removePlayer(slot)
  deleteRoomIfEmpty(room)
}

function fightContext(socket: GameSocket) {
  const { code, slot } = socket.data
  if (code === undefined || slot === undefined) return null
  const room = rooms.get(code)
  if (!room || room.currentPhase !== 'fight') return null
  return { room, slot }
}

function sanitizeHit(hit: HitEvent): HitEvent | null {
  const nums = [hit?.damage, hit?.dirX, hit?.dirY, hit?.power]
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  const kinds: HitKind[] = ['hit', 'strong', 'ult', 'pummel', 'throw', 'special', 'trap']
  return {
    damage: Math.min(Math.max(hit.damage, 0), 40),
    dirX: hit.dirX,
    dirY: hit.dirY,
    power: Math.min(Math.max(hit.power, 0), 1500),
    kind: kinds.includes(hit.kind) ? hit.kind : 'hit',
  }
}

const PROP_KINDS: PropKind[] = ['pebble', 'rock', 'trap']

function sanitizeSnapshot(s: FighterSnapshot): FighterSnapshot | null {
  if (!s || typeof s !== 'object' || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return null
  const props = Array.isArray(s.props)
    ? s.props
        .filter((p) => p && PROP_KINDS.includes(p.k) && [p.id, p.x, p.y, p.vx, p.vy].every(Number.isFinite))
        .slice(0, 12)
        .map((p) => ({ id: p.id, k: p.k, x: p.x, y: p.y, vx: p.vx, vy: p.vy }))
    : []
  return { ...s, charge: Number.isFinite(s.charge) ? s.charge : 0, props }
}

io.on('connection', (socket: GameSocket) => {
  socket.on('room:create', (payload, ack) => {
    if (typeof ack !== 'function') return
    leave(socket)
    if (payload?.mode === 'tournament') {
      const tournament = createTournament()
      const res = tournament.addPlayer(payload.name)
      if (!res.ok) return ack(res)
      attachTournament(socket, tournament, res.playerId)
      return ack({ ok: true, kind: 'tournament', code: tournament.code, playerId: res.playerId, token: res.token })
    }
    const room = createRoom()
    const res = room.addPlayer(payload?.name)
    if (!res.ok) return ack(res)
    attach(socket, room, res.slot)
    ack({ ok: true, kind: 'duel', code: room.code, slot: res.slot, token: res.token })
  })

  socket.on('room:join', ({ code, name, token, botKey }, ack) => {
    if (typeof ack !== 'function') return
    const wanted = String(code ?? '').trim().toUpperCase()
    const tournament = tournaments.get(wanted)
    if (tournament) {
      if (token) {
        const back = tournament.reconnect(token)
        if (back.ok) {
          attachTournament(socket, tournament, back.playerId)
          return ack({ ok: true, kind: 'tournament', code: tournament.code, playerId: back.playerId, token })
        }
      }
      if (!tournament.canAddPlayer) {
        return ack({ ok: false, error: tournament.currentPhase === 'lobby' ? 'Le tournoi est complet.' : 'Le tournoi a déjà commencé.' })
      }
      leave(socket)
      const res = tournament.addPlayer(name)
      if (!res.ok) return ack(res)
      attachTournament(socket, tournament, res.playerId)
      return ack({ ok: true, kind: 'tournament', code: tournament.code, playerId: res.playerId, token: res.token })
    }

    const room = rooms.get(wanted)
    if (!room || matchRooms.has(wanted)) return ack({ ok: false, error: 'Room introuvable.' })

    if (token) {
      const back = room.reconnect(token)
      if (back.ok) {
        attach(socket, room, back.slot)
        return ack({ ok: true, kind: 'duel', code: room.code, slot: back.slot, token })
      }
    }

    leave(socket)
    const botLevel = botKey ? (botKeys.get(String(botKey)) ?? null) : null
    if (botKey) botKeys.delete(String(botKey))
    const res = room.addPlayer(name, botLevel)
    if (!res.ok) return ack(res)
    attach(socket, room, res.slot)
    ack({ ok: true, kind: 'duel', code: room.code, slot: res.slot, token: res.token })
  })

  socket.on('room:join-random', (payload, ack) => {
    if (typeof ack !== 'function') return
    const open = openRooms(socket.data.code)
    if (open.length === 0) return ack({ ok: false, error: 'Aucune salle ouverte pour l’instant.' })
    const room = open[Math.floor(Math.random() * open.length)]
    leave(socket)
    const res = room.addPlayer(payload?.name)
    if (!res.ok) return ack(res)
    attach(socket, room, res.slot)
    ack({ ok: true, kind: 'duel', code: room.code, slot: res.slot, token: res.token })
  })

  socket.on('tournament:add-bot', (payload, ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx || !ctx.tournament.isHost(ctx.playerId)) return ack({ ok: false, error: "Seul l'organisateur peut inviter un bot." })
    const level = isBotLevel(payload?.level) ? payload.level : 'debutant'
    const name = ctx.tournament.botName()
    const res = ctx.tournament.addPlayer(name, level)
    if (!res.ok) return ack(res)
    startBot({ url: `http://localhost:${PORT}`, code: ctx.tournament.code, level, name, token: res.token })
    ack({ ok: true })
  })

  socket.on('tournament:kick', (payload, ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    const target = String(payload?.playerId ?? '')
    const res = ctx.tournament.kick(ctx.playerId, target)
    if (res.ok) {
      for (const s of socketsIn(channel(ctx.tournament))) {
        if (s.data.playerId !== target) continue
        detachTournament(s)
        s.emit('tournament:kicked')
      }
    }
    ack(res)
  })

  socket.on('tournament:map', (payload, ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    ack(ctx.tournament.setMap(ctx.playerId, payload?.map))
  })

  socket.on('room:map', (payload, ack) => {
    if (typeof ack !== 'function') return
    const room = socket.data.code ? rooms.get(socket.data.code) : undefined
    if (!room || socket.data.slot === undefined) return ack({ ok: false, error: 'Pas dans une salle.' })
    ack(room.setMap(socket.data.slot, payload?.map))
  })

  socket.on('tournament:capacity', (payload, ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    ack(ctx.tournament.setCapacity(ctx.playerId, Number(payload?.size)))
  })

  socket.on('tournament:watch', (payload, ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    const matchId = payload?.matchId === null ? null : Number(payload?.matchId)
    ack(ctx.tournament.watch(ctx.playerId, matchId))
  })

  socket.on('watch:emote', (payload) => {
    const ctx = tournamentOf(socket)
    const code = socket.data.watch
    if (!ctx || !code || !isEmote(payload?.emote) || ctx.tournament.botLevelOf(ctx.playerId) !== null) return
    const now = Date.now()
    if (now - (socket.data.emoteAt ?? 0) < EMOTE_COOLDOWN_MS) return
    socket.data.emoteAt = now
    io.to([code, watchChannel(code)]).emit('watch:emote', { emote: payload.emote, name: ctx.tournament.nameOf(ctx.playerId) })
  })

  socket.on('tournament:start', (ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    ack(ctx.tournament.start(ctx.playerId))
  })

  socket.on('tournament:reset', (ack) => {
    if (typeof ack !== 'function') return
    const ctx = tournamentOf(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas dans un tournoi.' })
    ack(ctx.tournament.reset(ctx.playerId))
  })

  socket.on('room:leave', () => leave(socket))

  socket.on('room:add-bot', (payload, ack) => {
    if (typeof ack !== 'function') return
    const room = socket.data.code ? rooms.get(socket.data.code) : undefined
    if (!room || room.tournament || room.currentPhase !== 'waiting' || !room.isEmptySeat) return ack({ ok: false, error: 'La room doit attendre un joueur.' })
    const lastCall = botCalls.get(room.code) ?? 0
    if (Date.now() - lastCall < BOT_CALL_COOLDOWN_MS) return ack({ ok: false, error: 'Un bot arrive déjà !' })
    botCalls.set(room.code, Date.now())
    const level = isBotLevel(payload?.level) ? payload.level : 'debutant'
    const botKey = randomUUID()
    botKeys.set(botKey, level)
    setTimeout(() => botKeys.delete(botKey), 20_000)
    startBot({ url: `http://localhost:${PORT}`, code: room.code, level, botKey, name: level === 'expert' ? 'Bot Expert' : 'Bot Débutant' })
    ack({ ok: true })
  })

  socket.on('rps:choose', ({ element }, ack) => {
    const room = socket.data.code ? rooms.get(socket.data.code) : undefined
    if (!room || socket.data.slot === undefined) return ack({ ok: false, error: 'Pas dans une room.' })
    if (!isElement(element)) return ack({ ok: false, error: 'Élément invalide.' })
    ack(room.choose(socket.data.slot, element))
  })

  socket.on('fight:ready', (ack) => {
    const room = socket.data.code ? rooms.get(socket.data.code) : undefined
    if (!room || socket.data.slot === undefined) return ack({ ok: false, error: 'Pas dans une room.' })
    ack(room.setFightReady(socket.data.slot))
  })

  socket.on('fight:snapshot', (snapshot) => {
    const ctx = fightContext(socket)
    const clean = sanitizeSnapshot(snapshot)
    if (!ctx || !clean) return
    ctx.room.noteDamage(ctx.slot, clean.damage)
    socket.to(ctx.room.code).volatile.emit('fight:snapshot', clean)
    io.to(watchChannel(ctx.room.code)).volatile.emit('watch:snapshot', { slot: ctx.slot, snapshot: clean })
  })

  socket.on('fight:hit', (hit) => {
    const ctx = fightContext(socket)
    const clean = sanitizeHit(hit)
    if (ctx && clean) socket.to(ctx.room.code).emit('fight:hit', clean)
  })

  socket.on('fight:grab', (event) => {
    const ctx = fightContext(socket)
    if (ctx && (event?.type === 'grab' || event?.type === 'release')) {
      socket.to(ctx.room.code).emit('fight:grab', { type: event.type })
    }
  })

  socket.on('fight:medkit', (payload, ack) => {
    const ctx = fightContext(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas de combat en cours.' })
    const res = ctx.room.claimMedkit(ctx.slot, Number(payload?.id))
    if (res.ok) io.to([ctx.room.code, watchChannel(ctx.room.code)]).emit('fight:healed', { slot: ctx.slot, amount: res.amount })
    ack(res.ok ? { ok: true } : res)
  })

  socket.on('fight:star', (payload, ack) => {
    const ctx = fightContext(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas de combat en cours.' })
    const res = ctx.room.claimStar(ctx.slot, Number(payload?.id))
    if (res.ok) io.to([ctx.room.code, watchChannel(ctx.room.code)]).emit('fight:starred', { slot: ctx.slot })
    ack(res)
  })

  socket.on('fight:ult', (ack) => {
    const ctx = fightContext(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas de combat en cours.' })
    const res = ctx.room.useUlt(ctx.slot)
    if (res.ok) socket.to([ctx.room.code, watchChannel(ctx.room.code)]).emit('fight:ult', { slot: ctx.slot })
    ack(res)
  })

  socket.on('fight:finale', () => {
    const ctx = fightContext(socket)
    if (!ctx || !ctx.room.finale(ctx.slot)) return
    socket.to(ctx.room.code).emit('fight:finale', { slot: ctx.slot })
    io.to(watchChannel(ctx.room.code)).emit('fight:finale', { slot: ctx.slot })
  })

  socket.on('fight:ko', () => {
    const ctx = fightContext(socket)
    if (ctx) ctx.room.reportKo(ctx.slot)
  })

  socket.on('match:rematch', () => {
    const { code, slot } = socket.data
    if (code === undefined || slot === undefined) return
    rooms.get(code)?.requestRematch(slot)
  })

  socket.on('disconnect', () => {
    const tctx = tournamentOf(socket)
    if (tctx) {
      const { tournament, playerId } = tctx
      tournament.setConnected(playerId, false)
      const { code, slot } = socket.data
      if (code !== undefined && slot !== undefined) rooms.get(code)?.setDisconnected(slot)
      const key = `${channel(tournament)}:${playerId}`
      pendingRemovals.set(
        key,
        setTimeout(() => {
          pendingRemovals.delete(key)
          if (tournament.isConnected(playerId)) return
          tournament.leave(playerId)
          deleteTournamentIfEmpty(tournament)
        }, RECONNECT_GRACE_MS),
      )
      return
    }
    const { code, slot } = socket.data
    if (code === undefined || slot === undefined) return
    const room = rooms.get(code)
    if (!room) return
    room.setDisconnected(slot)
    const key = removalKey(code, slot)
    pendingRemovals.set(
      key,
      setTimeout(() => {
        pendingRemovals.delete(key)
        if (room.isConnected(slot)) return
        room.removePlayer(slot)
        if (!room.isConnected(otherSlot(slot))) room.removePlayer(otherSlot(slot))
        deleteRoomIfEmpty(room)
      }, RECONNECT_GRACE_MS),
    )
  })
})

httpServer.listen(PORT, () => {
  console.log(`Serveur shifightme sur http://localhost:${PORT}`)
})
