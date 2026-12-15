export const ELEMENTS = ['pierre', 'feuille', 'ciseaux'] as const
export type Element = (typeof ELEMENTS)[number]

export type Slot = 0 | 1

export const RPS_WINS_TO_TAKE_BONUS = 2

export const FIGHT_STOCKS = 3

export const BASE_ULTS = 1
export const BONUS_ULTS = 1

export const REVEAL_DURATION_MS = 4300
export const FIGHT_COUNTDOWN_MS = 3600
export const GAME_END_DELAY_MS = 2600

const BEATS: Record<Element, Element> = {
  pierre: 'ciseaux',
  feuille: 'pierre',
  ciseaux: 'feuille',
}

export function isElement(value: unknown): value is Element {
  return typeof value === 'string' && (ELEMENTS as readonly string[]).includes(value)
}

export function resolveRps(a: Element, b: Element): Slot | null {
  if (a === b) return null
  return BEATS[a] === b ? 0 : 1
}

export function otherSlot(slot: Slot): Slot {
  return slot === 0 ? 1 : 0
}

export const MEDKIT = {
  heal: 15,
  firstDelayMs: [9000, 14000] as const,
  nextDelayMs: [13000, 21000] as const,
  lifeMs: 15000,
  width: 44,
  height: 36,
}

export const STAR = {
  firstDelayMs: [24000, 32000] as const,
  nextDelayMs: [34000, 48000] as const,
  lifeMs: 12000,
  width: 42,
  height: 42,
  maxUlts: 3,
}

export type BotLevel = 'debutant' | 'expert'

export function isBotLevel(value: unknown): value is BotLevel {
  return value === 'debutant' || value === 'expert'
}
