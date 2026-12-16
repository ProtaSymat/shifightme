import type { BotLevel, Element, Emote, MapChoice, MapId, Slot } from './rules'

export type Phase =
  | 'waiting'
  | 'rps'
  | 'rps-reveal'
  | 'fight-intro'
  | 'fight'
  | 'over'

export interface PublicPlayer {
  slot: Slot
  name: string
  bot: BotLevel | null
  connected: boolean
  rpsWins: number
  hasChosen: boolean
  fightReady: boolean
  wantsRematch: boolean
}

export interface RoundResult {
  round: number
  choices: [Element, Element]
  winner: Slot | null
}

export interface FightState {
  elements: [Element, Element]
  stocks: [number, number]
  ultsLeft: [number, number]
  bonusSlot: Slot
  decorSeed: number
  map: MapId
  suddenDeath: boolean
  medkit: Medkit | null
  star: Medkit | null
}

export interface Medkit {
  id: number
  x: number
  y: number
}

export interface RoomState {
  code: string
  phase: Phase
  players: PublicPlayer[]
  round: number
  lastRound: RoundResult | null
  history: RoundResult[]
  fight: FightState | null
  winner: Slot | null
  timeUp: boolean
  msLeft: number | null
  tournament: boolean
  mapChoice: MapChoice
}

export type TournamentPhase = 'lobby' | 'running' | 'done'
export type Stage = 'quart' | 'demi' | 'petite-finale' | 'finale'
export type MatchStatus = 'waiting' | 'ready' | 'playing' | 'done'

export interface TournamentPlayer {
  id: string
  name: string
  connected: boolean
  bot: boolean
  botLevel?: BotLevel | null
  out: boolean
  watching: number | null
}

export interface MatchLive {
  phase: Phase
  rpsWins: [number, number]
  stocks: [number, number] | null
}

export interface BracketMatch {
  id: number
  stage: Stage
  players: [string | null, string | null]
  status: MatchStatus
  winner: string | null
  bye: boolean
  forfeit: boolean
  timeUp: boolean
  roomCode: string | null
  msToStart: number | null
  live: MatchLive | null
}

export interface TournamentState {
  code: string
  phase: TournamentPhase
  hostId: string
  capacity: number
  players: TournamentPlayer[]
  matches: BracketMatch[]
  podium: string[]
  mapChoice: MapChoice
}

export type FighterAction =
  | 'idle'
  | 'attack'
  | 'attackUp'
  | 'attackDown'
  | 'ult'
  | 'hitstun'
  | 'invincible'
  | 'dead'
  | 'shield'
  | 'dizzy'
  | 'grab'
  | 'hold'
  | 'pummel'
  | 'throw'
  | 'grabbed'
  | 'special'
  | 'plane'
  | 'trapped'
  | 'crouch'
  | 'dodge'
  | 'ledge'
  | 'climb'
  | 'charge'
  | 'strong'
  | 'strongUp'
  | 'strongDown'

export type PropKind = 'pebble' | 'rock' | 'trap'

export interface PropState {
  id: number
  k: PropKind
  x: number
  y: number
  vx: number
  vy: number
}

export interface FighterSnapshot {
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  damage: number
  action: FighterAction
  grounded: boolean
  shield: number
  grip: number
  charge: number
  props: PropState[]
}

export type HitKind = 'hit' | 'strong' | 'ult' | 'pummel' | 'throw' | 'special' | 'trap'

export interface HitEvent {
  damage: number
  dirX: number
  dirY: number
  power: number
  kind: HitKind
}

export interface GrabEvent {
  type: 'grab' | 'release'
}

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void

export type JoinedRoom =
  | { kind: 'duel'; code: string; slot: Slot; token: string }
  | { kind: 'tournament'; code: string; playerId: string; token: string }

export type RoomMode = 'duel' | 'tournament'

export interface ClientToServerEvents {
  'room:create': (payload: { name: string; mode?: RoomMode }, ack: Ack<JoinedRoom>) => void
  'room:join': (payload: { code: string; name: string; token?: string; botKey?: string }, ack: Ack<JoinedRoom>) => void
  'room:join-random': (payload: { name: string }, ack: Ack<JoinedRoom>) => void
  'room:leave': () => void
  'room:add-bot': (payload: { level: BotLevel }, ack: Ack) => void
  'rps:choose': (payload: { element: Element }, ack: Ack) => void
  'fight:ready': (ack: Ack) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:grab': (event: GrabEvent) => void
  'fight:ult': (ack: Ack) => void
  'fight:ko': () => void
  'fight:finale': () => void
  'fight:medkit': (payload: { id: number }, ack: Ack) => void
  'fight:star': (payload: { id: number }, ack: Ack) => void
  'match:rematch': () => void
  'tournament:add-bot': (payload: { level: BotLevel }, ack: Ack) => void
  'tournament:start': (ack: Ack) => void
  'tournament:kick': (payload: { playerId: string }, ack: Ack) => void
  'tournament:capacity': (payload: { size: number }, ack: Ack) => void
  'tournament:watch': (payload: { matchId: number | null }, ack: Ack) => void
  'watch:emote': (payload: { emote: Emote }) => void
  'room:map': (payload: { map: MapChoice }, ack: Ack) => void
  'tournament:map': (payload: { map: MapChoice }, ack: Ack) => void
  'tournament:reset': (ack: Ack) => void
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void
  'tournament:state': (state: TournamentState) => void
  'tournament:kicked': () => void
  'watch:snapshot': (payload: { slot: Slot; snapshot: FighterSnapshot }) => void
  'watch:emote': (payload: { emote: Emote; name: string }) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:grab': (event: GrabEvent) => void
  'fight:ult': (payload: { slot: Slot }) => void
  'fight:healed': (payload: { slot: Slot; amount: number }) => void
  'fight:starred': (payload: { slot: Slot }) => void
  'fight:finale': (payload: { slot: Slot }) => void
}
