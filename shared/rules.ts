export const ELEMENTS = ['pierre', 'feuille', 'ciseaux'] as const
export type Element = (typeof ELEMENTS)[number]

export type Slot = 0 | 1

export const RPS_WINS_TO_TAKE_BONUS = 2

export const FIGHT_STOCKS = 3

export const BASE_ULTS = 1
export const BONUS_ULTS = 1

export const REVEAL_DURATION_MS = 4300
export const FIGHT_COUNTDOWN_MS = 3600
export const GAME_END_DELAY_MS = 3600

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

export const TOURNAMENT = {
  minPlayers: 3,
  maxPlayers: 8,
  breakMs: 12000,
  rpsChoiceMs: 15000,
  readyMs: 20000,
  fightMs: 180000,
  humanFightMs: 360000,
  suddenDeathMs: 45000,
  roomCleanupMs: 30000,
}

export const SUDDEN_DEATH_DAMAGE = 300

export const MAPS = ['montagnes', 'controle', 'dessin', 'mer'] as const
export type MapId = (typeof MAPS)[number]
export type MapChoice = MapId | 'random'

export function isMapChoice(value: unknown): value is MapChoice {
  return value === 'random' || MAPS.includes(value as MapId)
}

export function resolveMap(choice: MapChoice, random: () => number = Math.random): MapId {
  return choice === 'random' ? MAPS[Math.floor(random() * MAPS.length)] : choice
}

export const EMOTES = ['😮', '👍', '👎', '❤️', '😂'] as const
export type Emote = (typeof EMOTES)[number]
export const EMOTE_COOLDOWN_MS = 350

export function isEmote(value: unknown): value is Emote {
  return EMOTES.includes(value as Emote)
}

export const PENCIL_CASE = [
  'Gomme',
  'Taille-crayon',
  'Règle',
  'Compas',
  'Équerre',
  'Rapporteur',
  'Trombone',
  'Surligneur',
  'Feutre',
  'Stylo plume',
  'Effaceur',
  'Bâton de colle',
  'Correcteur',
  'Crayon de bois',
  'Stylo 4 couleurs',
  'Punaise',
  'Cartouche',
  'Craie',
] as const

export type BotLevel = 'debutant' | 'expert'

export function isBotLevel(value: unknown): value is BotLevel {
  return value === 'debutant' || value === 'expert'
}
