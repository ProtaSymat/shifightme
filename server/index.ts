import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server, type Socket } from 'socket.io'
import type { ClientToServerEvents, FighterSnapshot, HitEvent, HitKind, PropKind, ServerToClientEvents } from '../shared/protocol'
import { isBotLevel, isElement, otherSlot, type Slot } from '../shared/rules'
import { startBot } from './bot'
import { Room, defaultHooks } from './room'

const PORT = Number(process.env.PORT ?? 3101)
const IS_PROD = process.env.NODE_ENV === 'production'
const RECONNECT_GRACE_MS = 30_000

interface SocketData {
  code?: string
  slot?: Slot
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
  app.use(express.static(clientDist))
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')))
}

const rooms = new Map<string, Room>()
const pendingRemovals = new Map<string, NodeJS.Timeout>()
const botCalls = new Map<string, number>()
const BOT_CALL_COOLDOWN_MS = 4000

const removalKey = (code: string, slot: Slot) => `${code}:${slot}`

function broadcast(room: Room) {
  io.to(room.code).emit('room:state', room.toState())
}

function createRoom(): Room {
  let code: string
  do code = randomCode()
  while (rooms.has(code))
  const room = new Room(code, defaultHooks(broadcast))
  rooms.set(code, room)
  return room
}

function deleteRoomIfEmpty(room: Room) {
  if (!room.isEmpty) return
  room.dispose()
  rooms.delete(room.code)
  botCalls.delete(room.code)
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
  const kinds: HitKind[] = ['hit', 'ult', 'pummel', 'throw', 'special', 'trap']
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
  socket.on('room:create', ({ name }, ack) => {
    leave(socket)
    const room = createRoom()
    const res = room.addPlayer(name)
    if (!res.ok) return ack(res)
    attach(socket, room, res.slot)
    ack({ ok: true, code: room.code, slot: res.slot, token: res.token })
  })

  socket.on('room:join', ({ code, name, token }, ack) => {
    const room = rooms.get(String(code ?? '').trim().toUpperCase())
    if (!room) return ack({ ok: false, error: 'Room introuvable.' })

    if (token) {
      const back = room.reconnect(token)
      if (back.ok) {
        attach(socket, room, back.slot)
        return ack({ ok: true, code: room.code, slot: back.slot, token })
      }
    }

    leave(socket)
    const res = room.addPlayer(name)
    if (!res.ok) return ack(res)
    attach(socket, room, res.slot)
    ack({ ok: true, code: room.code, slot: res.slot, token: res.token })
  })

  socket.on('room:leave', () => leave(socket))

  socket.on('room:add-bot', (payload, ack) => {
    if (typeof ack !== 'function') return
    const room = socket.data.code ? rooms.get(socket.data.code) : undefined
    if (!room || room.currentPhase !== 'waiting' || !room.isEmptySeat) return ack({ ok: false, error: 'La room doit attendre un joueur.' })
    const lastCall = botCalls.get(room.code) ?? 0
    if (Date.now() - lastCall < BOT_CALL_COOLDOWN_MS) return ack({ ok: false, error: 'Un bot arrive déjà !' })
    botCalls.set(room.code, Date.now())
    const level = isBotLevel(payload?.level) ? payload.level : 'debutant'
    startBot({ url: `http://localhost:${PORT}`, code: room.code, level, name: level === 'expert' ? 'Bot Expert' : 'Bot Débutant' })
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
    if (ctx && clean) socket.to(ctx.room.code).volatile.emit('fight:snapshot', clean)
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
    if (res.ok) io.to(ctx.room.code).emit('fight:healed', { slot: ctx.slot, amount: res.amount })
    ack(res.ok ? { ok: true } : res)
  })

  socket.on('fight:star', (payload, ack) => {
    const ctx = fightContext(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas de combat en cours.' })
    const res = ctx.room.claimStar(ctx.slot, Number(payload?.id))
    if (res.ok) io.to(ctx.room.code).emit('fight:starred', { slot: ctx.slot })
    ack(res)
  })

  socket.on('fight:ult', (ack) => {
    const ctx = fightContext(socket)
    if (!ctx) return ack({ ok: false, error: 'Pas de combat en cours.' })
    const res = ctx.room.useUlt(ctx.slot)
    if (res.ok) socket.to(ctx.room.code).emit('fight:ult', { slot: ctx.slot })
    ack(res)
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
