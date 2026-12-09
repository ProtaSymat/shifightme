export const ELEMENTS = ['pierre', 'feuille', 'ciseaux'] as const
export type Element = (typeof ELEMENTS)[number]

export type Slot = 0 | 1

export const RPS_WINS_TO_TAKE_BONUS = 2

export const FIGHT_STOCKS = 3

export const BASE_ULTS = 1
export const BONUS_ULTS = 1

export const REVEAL_DURATION_MS = 3800
export const FIGHT_INTRO_DURATION_MS = 3500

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
