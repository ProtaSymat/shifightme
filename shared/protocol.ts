import type { Element, Slot } from './rules'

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

export interface FighterSnapshot {
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  damage: number
  action: 'idle' | 'attack' | 'ult' | 'hitstun' | 'invincible' | 'dead'
}

export interface HitEvent {
  damage: number
  dirX: number
  dirY: number
  power: number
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
  'room:add-bot': (ack: Ack) => void
  'rps:choose': (payload: { element: Element }, ack: Ack) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:ult': (ack: Ack) => void
  'fight:ko': () => void
  'match:rematch': () => void
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void
  'fight:snapshot': (snapshot: FighterSnapshot) => void
  'fight:hit': (hit: HitEvent) => void
  'fight:ult': (payload: { slot: Slot }) => void
}
