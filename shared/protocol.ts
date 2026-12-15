import type { BotLevel, Element, Slot } from './rules'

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

export type HitKind = 'hit' | 'ult' | 'pummel' | 'throw' | 'special' | 'trap'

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

export interface JoinedRoom {
  code: string
  slot: Slot
  token: string
}

export interface ClientToServerEvents {
  'room:create': (payload: { name: string }, ack: Ack<JoinedRoom>) => void
  'room:join': (payload: { code: string; name: string; token?: string }, ack: Ack<JoinedRoom>) => void
  'room:leave': () => void
  'room:add-bot': (payload: { level: BotLevel }, ack: Ack) => void
  'rps:choose': (payload: { element: Element }, ack: Ack) => void
  'fight:ready': (ack: Ack) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:grab': (event: GrabEvent) => void
  'fight:ult': (ack: Ack) => void
  'fight:ko': () => void
  'fight:medkit': (payload: { id: number }, ack: Ack) => void
  'fight:star': (payload: { id: number }, ack: Ack) => void
  'match:rematch': () => void
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:grab': (event: GrabEvent) => void
  'fight:ult': (payload: { slot: Slot }) => void
  'fight:healed': (payload: { slot: Slot; amount: number }) => void
  'fight:starred': (payload: { slot: Slot }) => void
}
