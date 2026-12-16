import { randomUUID } from 'node:crypto'
import type {
  BracketMatch,
  MatchLive,
  MatchStatus,
  RoomState,
  Stage,
  TournamentPhase,
  TournamentState,
} from '../shared/protocol'
import { PENCIL_CASE, TOURNAMENT, isMapChoice, type BotLevel, type MapChoice, type Slot } from '../shared/rules'
import { NAME_REFUSED, isNameAllowed } from './names'

interface Player {
  id: string
  name: string
  token: string
  connected: boolean
  bot: boolean
  botLevel: BotLevel | null
  out: boolean
  watching: number | null
}

interface Source {
  match: number
  take: 'winner' | 'loser'
}

interface Match {
  id: number
  stage: Stage
  players: [string | null, string | null]
  sources: [Source, Source] | null
  after: number | null
  status: MatchStatus
  winner: string | null
  bye: boolean
  forfeit: boolean
  timeUp: boolean
  roomCode: string | null
  startAt: number | null
  cancelStart: (() => void) | null
  live: MatchLive | null
}

export interface TournamentHooks {
  onChange: (t: Tournament) => void
  schedule: (fn: () => void, ms: number) => () => void
  now: () => number
  openMatch: (t: Tournament, matchId: number, players: [string, string]) => string
  closeMatch: (roomCode: string, immediate: boolean) => void
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

export class Tournament {
  readonly code: string
  private readonly hooks: TournamentHooks
  private players: Player[] = []
  private phase: TournamentPhase = 'lobby'
  private hostId = ''
  private capacity: number = TOURNAMENT.maxPlayers
  private mapChoice: MapChoice = 'random'
  private matches: Match[] = []

  constructor(code: string, hooks: TournamentHooks) {
    this.code = code
    this.hooks = hooks
  }

  get currentPhase(): TournamentPhase {
    return this.phase
  }

  get activeHumans(): number {
    return this.players.filter((p) => !p.bot && !p.out).length
  }

  get canAddPlayer(): boolean {
    return this.phase === 'lobby' && this.players.length < this.capacity
  }

  botName(): string {
    const taken = new Set(this.players.map((p) => p.name))
    const free = PENCIL_CASE.map((o) => `Bot ${o}`).filter((n) => !taken.has(n))
    return free[Math.floor(Math.random() * free.length)] ?? 'Bot'
  }

  isHost(id: string): boolean {
    return this.hostId === id
  }

  nameOf(id: string): string {
    return this.find(id)?.name ?? '?'
  }

  botLevelOf(id: string): BotLevel | null {
    return this.find(id)?.botLevel ?? null
  }

  isConnected(id: string): boolean {
    return this.find(id)?.connected ?? false
  }

  addPlayer(name: string, botLevel: BotLevel | null = null): Result<{ playerId: string; token: string }> {
    const bot = botLevel !== null
    if (this.phase !== 'lobby') return { ok: false, error: 'Le tournoi a déjà commencé.' }
    if (this.players.length >= this.capacity) return { ok: false, error: 'Le tournoi est complet.' }
    if (!bot && !isNameAllowed(String(name ?? ''))) return { ok: false, error: NAME_REFUSED }
    const player: Player = {
      id: randomUUID().slice(0, 8),
      name: uniqueName(bot ? String(name).slice(0, 24) : sanitizeName(name), this.players),
      token: randomUUID(),
      connected: true,
      bot,
      botLevel,
      out: false,
      watching: null,
    }
    this.players.push(player)
    if (!this.hostId && !bot) this.hostId = player.id
    this.changed()
    return { ok: true, playerId: player.id, token: player.token }
  }

  reconnect(token: string): Result<{ playerId: string }> {
    const player = this.players.find((p) => p.token === token)
    if (!player || player.out) return { ok: false, error: 'Session inconnue pour ce tournoi.' }
    player.connected = true
    this.changed()
    return { ok: true, playerId: player.id }
  }

  setConnected(id: string, connected: boolean): void {
    const player = this.find(id)
    if (!player || player.connected === connected) return
    player.connected = connected
    this.changed()
  }

  leave(id: string): void {
    const player = this.find(id)
    if (!player || player.out) return
    if (this.phase === 'lobby') {
      this.players = this.players.filter((p) => p !== player)
    } else {
      player.out = true
      player.connected = false
      if (this.phase === 'running') this.forfeitMatches(id)
    }
    if (this.hostId === id) this.hostId = this.players.find((p) => !p.bot && !p.out)?.id ?? ''
    this.changed()
  }

  kick(byId: string, id: string): Result {
    if (byId !== this.hostId) return { ok: false, error: "Seul l'organisateur peut retirer quelqu'un." }
    if (id === byId) return { ok: false, error: 'Utilise « Sortir » pour quitter.' }
    if (this.phase !== 'lobby' || !this.find(id)) return { ok: false, error: 'On ne peut retirer quelqu’un qu’avant le début.' }
    this.leave(id)
    return { ok: true }
  }

  setCapacity(byId: string, size: number): Result {
    if (byId !== this.hostId) return { ok: false, error: "Seul l'organisateur peut changer la taille." }
    if (this.phase !== 'lobby') return { ok: false, error: 'Le tournoi a déjà commencé.' }
    const min = Math.max(TOURNAMENT.minPlayers, this.players.length)
    if (!Number.isInteger(size) || size < min || size > TOURNAMENT.maxPlayers) {
      return { ok: false, error: `Taille possible : de ${min} à ${TOURNAMENT.maxPlayers}.` }
    }
    this.capacity = size
    this.changed()
    return { ok: true }
  }

  setMap(byId: string, map: MapChoice): Result {
    if (byId !== this.hostId) return { ok: false, error: "Seul l'organisateur choisit le décor." }
    if (!isMapChoice(map)) return { ok: false, error: 'Décor inconnu.' }
    this.mapChoice = map
    this.changed()
    return { ok: true }
  }

  get map(): MapChoice {
    return this.mapChoice
  }

  watch(id: string, matchId: number | null): Result {
    const player = this.find(id)
    if (!player || player.out) return { ok: false, error: 'Joueur inconnu.' }
    if (matchId !== null) {
      const match = this.matches[matchId]
      if (!match || match.status !== 'playing') return { ok: false, error: 'Ce match n’est pas en cours.' }
      if (this.currentMatch(id)) return { ok: false, error: 'Tu as un match à jouer !' }
      if (match.players.includes(id)) return { ok: false, error: 'C’est ton match.' }
    }
    if (player.watching === matchId) return { ok: true }
    player.watching = matchId
    this.changed()
    return { ok: true }
  }

  clearWatchers(roomCode: string): void {
    const match = this.matches.find((m) => m.roomCode === roomCode)
    if (!match) return
    let changed = false
    for (const p of this.players) {
      if (p.watching !== match.id) continue
      p.watching = null
      changed = true
    }
    if (changed) this.changed()
  }

  watchedRoom(id: string): string | null {
    const watching = this.find(id)?.watching
    return watching === null || watching === undefined ? null : (this.matches[watching]?.roomCode ?? null)
  }

  start(byId: string): Result {
    if (byId !== this.hostId) return { ok: false, error: "Seul l'organisateur peut lancer le tournoi." }
    if (this.phase !== 'lobby') return { ok: false, error: 'Le tournoi a déjà commencé.' }
    if (this.players.length < TOURNAMENT.minPlayers) {
      return { ok: false, error: `Il faut au moins ${TOURNAMENT.minPlayers} joueurs.` }
    }
    this.matches = buildBracket(shuffle(this.players.map((p) => p.id)))
    this.phase = 'running'
    this.advance()
    this.changed()
    return { ok: true }
  }

  reset(byId: string): Result {
    if (byId !== this.hostId) return { ok: false, error: "Seul l'organisateur peut relancer." }
    if (this.phase !== 'done') return { ok: false, error: "Le tournoi n'est pas fini." }
    this.dispose()
    this.matches = []
    this.players = this.players.filter((p) => !p.out)
    for (const p of this.players) p.watching = null
    this.capacity = Math.max(this.capacity, this.players.length, TOURNAMENT.minPlayers)
    this.phase = 'lobby'
    this.changed()
    return { ok: true }
  }

  currentMatch(id: string): { roomCode: string; slot: Slot } | null {
    for (const m of this.matches) {
      if (m.status !== 'playing' || !m.roomCode) continue
      const slot = m.players.indexOf(id)
      if (slot !== -1) return { roomCode: m.roomCode, slot: slot as Slot }
    }
    return null
  }

  matchUpdate(matchId: number, room: RoomState): void {
    const match = this.matches[matchId]
    if (!match || match.status !== 'playing') return
    const wins: [number, number] = [0, 0]
    for (const p of room.players) wins[p.slot] = p.rpsWins
    match.live = { phase: room.phase, rpsWins: wins, stocks: room.fight ? [...room.fight.stocks] : null }
    if (room.winner !== null) {
      match.timeUp = room.timeUp
      this.finish(match, match.players[room.winner])
      if (match.roomCode) this.hooks.closeMatch(match.roomCode, false)
      this.advance()
    }
    this.changed()
  }

  toState(): TournamentState {
    const now = this.hooks.now()
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      capacity: this.capacity,
      mapChoice: this.mapChoice,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        bot: p.bot,
        botLevel: p.botLevel,
        out: p.out,
        watching: p.watching,
      })),
      matches: this.matches.map(
        (m): BracketMatch => ({
          id: m.id,
          stage: m.stage,
          players: [...m.players],
          status: m.status,
          winner: m.winner,
          bye: m.bye,
          forfeit: m.forfeit,
          timeUp: m.timeUp,
          roomCode: m.roomCode,
          msToStart: m.startAt === null ? null : Math.max(0, m.startAt - now),
          live: m.live ? { ...m.live, rpsWins: [...m.live.rpsWins], stocks: m.live.stocks ? [...m.live.stocks] : null } : null,
        }),
      ),
      podium: this.podium(),
    }
  }

  dispose(): void {
    for (const m of this.matches) {
      m.cancelStart?.()
      m.cancelStart = null
      if (m.status === 'playing' && m.roomCode) this.hooks.closeMatch(m.roomCode, true)
    }
  }

  private podium(): string[] {
    if (this.phase !== 'done') return []
    const final = this.matches.find((m) => m.stage === 'finale')
    const small = this.matches.find((m) => m.stage === 'petite-finale')
    const runnerUp = final ? loserOf(final) : null
    return [final?.winner ?? null, runnerUp, small?.winner ?? null].filter((id): id is string => id !== null)
  }

  private forfeitMatches(id: string): void {
    for (const m of this.matches) {
      const slot = m.players.indexOf(id)
      if (slot === -1 || m.status === 'done' || m.status === 'waiting') continue
      m.cancelStart?.()
      m.cancelStart = null
      if (m.status === 'playing' && m.roomCode) this.hooks.closeMatch(m.roomCode, true)
      m.forfeit = true
      this.finish(m, m.players[1 - slot])
    }
    this.advance()
  }

  private advance(): void {
    let progressed = true
    while (progressed) {
      progressed = false
      for (const m of this.matches) {
        if (m.status !== 'waiting') continue
        if (m.sources) {
          const feeders = m.sources.map((s) => this.matches[s.match])
          const sources = m.sources
          m.players = [0, 1].map((i) => (feeders[i].status === 'done' ? pick(feeders[i], sources[i]) : null)) as [string | null, string | null]
          if (feeders.some((f) => f.status !== 'done')) continue
        }
        if (m.after !== null && this.matches[m.after].status !== 'done') continue
        const present = m.players.filter((id): id is string => id !== null && !this.find(id)?.out)
        if (present.length === 2) {
          this.scheduleStart(m)
        } else {
          m.bye = m.players.some((id) => id === null)
          m.forfeit = m.players.some((id) => id !== null && this.find(id)?.out)
          this.finish(m, present[0] ?? null)
          progressed = true
        }
      }
    }
    if (this.phase === 'running' && this.matches.every((m) => m.status === 'done')) this.phase = 'done'
  }

  private scheduleStart(m: Match): void {
    m.status = 'ready'
    m.startAt = this.hooks.now() + TOURNAMENT.breakMs
    m.cancelStart = this.hooks.schedule(() => {
      m.cancelStart = null
      m.startAt = null
      this.launch(m)
    }, TOURNAMENT.breakMs)
  }

  private launch(m: Match): void {
    if (m.status !== 'ready') return
    const [a, b] = m.players
    for (const p of this.players) if (p.id === a || p.id === b) p.watching = null
    m.status = 'playing'
    m.roomCode = this.hooks.openMatch(this, m.id, [a!, b!])
    this.changed()
  }

  private finish(m: Match, winner: string | null): void {
    m.status = 'done'
    m.winner = winner
    m.startAt = null
  }

  private find(id: string): Player | undefined {
    return this.players.find((p) => p.id === id)
  }

  private changed(): void {
    this.hooks.onChange(this)
  }
}

function loserOf(m: Match): string | null {
  if (m.winner === null) return null
  return m.players.find((id) => id !== null && id !== m.winner) ?? null
}

function pick(m: Match, source: Source): string | null {
  return source.take === 'winner' ? m.winner : loserOf(m)
}

function newMatch(id: number, stage: Stage, players: [string | null, string | null], sources: [Source, Source] | null, after: number | null = null): Match {
  return {
    id,
    stage,
    players,
    sources,
    after,
    status: 'waiting',
    winner: null,
    bye: false,
    forfeit: false,
    timeUp: false,
    roomCode: null,
    startAt: null,
    cancelStart: null,
    live: null,
  }
}

export function buildBracket(ids: string[]): Match[] {
  const size = ids.length <= 4 ? 4 : 8
  const order = [...Array(size / 2).keys()].map((i) => i * 2).concat([...Array(size / 2).keys()].map((i) => i * 2 + 1))
  const seeds: (string | null)[] = Array(size).fill(null)
  ids.forEach((id, i) => (seeds[order[i]] = id))

  const matches: Match[] = []
  const firstStage: Stage = size === 8 ? 'quart' : 'demi'
  for (let i = 0; i < size / 2; i++) matches.push(newMatch(matches.length, firstStage, [seeds[i * 2], seeds[i * 2 + 1]], null))
  if (size === 8) {
    for (let i = 0; i < 2; i++) {
      matches.push(
        newMatch(matches.length, 'demi', [null, null], [
          { match: i * 2, take: 'winner' },
          { match: i * 2 + 1, take: 'winner' },
        ]),
      )
    }
  }
  const semis = matches.filter((m) => m.stage === 'demi').map((m) => m.id)
  const small = newMatch(matches.length, 'petite-finale', [null, null], [
    { match: semis[0], take: 'loser' },
    { match: semis[1], take: 'loser' },
  ])
  matches.push(small)
  matches.push(
    newMatch(
      matches.length,
      'finale',
      [null, null],
      [
        { match: semis[0], take: 'winner' },
        { match: semis[1], take: 'winner' },
      ],
      small.id,
    ),
  )
  return matches
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function sanitizeName(name: string): string {
  const clean = String(name ?? '').trim().slice(0, 16)
  return clean || 'Anonyme'
}

function uniqueName(name: string, players: Player[]): string {
  const taken = new Set(players.map((p) => p.name))
  if (!taken.has(name)) return name
  for (let i = 2; ; i++) {
    const candidate = `${name.slice(0, 13)} ${i}`
    if (!taken.has(candidate)) return candidate
  }
}
