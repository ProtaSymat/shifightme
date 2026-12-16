import { BLAST_ZONE, STAGE, STAGE_TOP, isOutOfBounds } from './arena'
import type { Element } from './rules'

export const GRAVITY = 1600

export interface FighterStats {
  width: number
  height: number
  runSpeed: number
  groundAccel: number
  airAccel: number
  jumpSpeed: number
  airJumps: number
  gravityOffset: number
  weight: number
  attack: { damage: number; power: number; range: number; durationMs: number; cooldownMs: number }
}

export const FIGHTER_STATS: Record<Element, FighterStats> = {
  pierre: {
    width: 56,
    height: 62,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1300,
    jumpSpeed: 720,
    airJumps: 1,
    gravityOffset: 150,
    weight: 1,
    attack: { damage: 9, power: 270, range: 66, durationMs: 160, cooldownMs: 640 },
  },
  feuille: {
    width: 56,
    height: 62,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1700,
    jumpSpeed: 640,
    airJumps: 1,
    gravityOffset: -500,
    weight: 1,
    attack: { damage: 6, power: 230, range: 66, durationMs: 140, cooldownMs: 520 },
  },
  ciseaux: {
    width: 56,
    height: 62,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1500,
    jumpSpeed: 740,
    airJumps: 1,
    gravityOffset: 0,
    weight: 1,
    attack: { damage: 6, power: 240, range: 66, durationMs: 120, cooldownMs: 450 },
  },
}

export const ULTS = {
  pierre: { slamSpeed: 1400, radius: 250, shockMs: 320, damage: 19, power: 690 },
  feuille: { radius: 52, speed: 760, lifeMs: 1000, castMs: 250, damage: 15, power: 615 },
  ciseaux: { speed: 1450, durationMs: 230, damage: 19, power: 640 },
} as const

export function knockbackSpeed(power: number, damageAfterHit: number, weight: number): number {
  return (power * (0.6 + damageAfterHit / 34)) / weight
}

export function hitstopMs(damage: number): number {
  return Math.min(200, 55 + damage * 4.5)
}

export const ATTACK_LUNGE = 190

export const CROUCH = {
  knockback: 0.62,
  hitstun: 0.7,
  brake: 2600,
} as const

export const SHIELD = {
  max: 50,
  drainPerSec: 9,
  regenPerSec: 7,
  hitMultiplier: 1.4,
  minToRaise: 8,
  breakStunMs: 2400,
  breakLaunch: 640,
} as const

export const AIR_DODGE = {
  durationMs: 340,
  intangibleFromMs: 20,
  intangibleToMs: 290,
  speed: 640,
  falloff: 1.6,
  endLagMs: 170,
  landingMs: 60,
} as const

export const GRAB = {
  range: 36,
  startupMs: 60,
  activeMs: 130,
  whiffLagMs: 320,
  pummelDamage: 2,
  pummelCooldownMs: 320,
  maxHoldMs: 2800,
  mashMs: 75,
  immuneMs: 700,
  throwLagMs: 260,
} as const

export function grabHoldMs(damage: number): number {
  return Math.min(2400, 950 + damage * 9)
}

export type ThrowDir = 'forward' | 'back' | 'up' | 'down'
export const THROWS: Record<ThrowDir, { damage: number; power: number; dirX: number; dirY: number }> = {
  forward: { damage: 7, power: 290, dirX: 1, dirY: -0.55 },
  back: { damage: 8, power: 310, dirX: -1, dirY: -0.6 },
  up: { damage: 7, power: 300, dirX: 0.1, dirY: -1 },
  down: { damage: 6, power: 200, dirX: 0.4, dirY: -0.45 },
}

export function hitstunMs(speed: number): number {
  return Math.min(120 + speed * 0.35, 900)
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export type AttackDir = 'side' | 'up' | 'down' | 'downAir'

export interface MoveSpec {
  damage: number
  power: number
  dirX: number
  dirY: number
  durationMs: number
}

export function moveSpec(element: Element, dir: AttackDir): MoveSpec {
  const a = FIGHTER_STATS[element].attack
  switch (dir) {
    case 'up':
      return { damage: a.damage + 1, power: a.power * 1.08, dirX: 0.18, dirY: -1, durationMs: a.durationMs + 30 }
    case 'down':
      return { damage: Math.max(5, a.damage - 2), power: a.power * 0.85, dirX: 0.75, dirY: -0.35, durationMs: a.durationMs + 20 }
    case 'downAir':
      return { damage: a.damage + 2, power: a.power * 0.95, dirX: 0.12, dirY: 1, durationMs: a.durationMs + 40 }
    default:
      return { damage: a.damage, power: a.power, dirX: 1, dirY: -0.55, durationMs: a.durationMs }
  }
}

export function attackBox(element: Element, x: number, y: number, facing: 1 | -1, dir: AttackDir = 'side'): Box {
  const { width, height, attack } = FIGHTER_STATS[element]
  const r = attack.range
  switch (dir) {
    case 'up': {
      const h = r * 0.8 + height * 0.3
      return { x: x - width / 2 - 8 + facing * 6, y: y - height / 2 - r * 0.8, width: width + 16, height: h }
    }
    case 'down':
      return { x: x - width / 2 - r * 0.55, y: y + height / 2 - 24, width: width + r * 1.1, height: 28 }
    case 'downAir':
      return { x: x - width * 0.45, y: y + height * 0.2, width: width * 0.9, height: height * 0.3 + r * 0.6 }
    default: {
      const h = height * 0.8
      const left = facing === 1 ? x + width / 2 - 8 : x - width / 2 + 8 - r
      return { x: left, y: y - h / 2, width: r, height: h }
    }
  }
}

export function hurtBox(element: Element, x: number, y: number): Box {
  const { width, height } = FIGHTER_STATS[element]
  return { x: x - width / 2, y: y - height / 2, width, height }
}

export function grabBox(element: Element, x: number, y: number, facing: 1 | -1): Box {
  const { width, height } = FIGHTER_STATS[element]
  const h = height * 0.7
  const left = facing === 1 ? x + width / 2 - 6 : x - width / 2 + 6 - GRAB.range
  return { x: left, y: y - h / 2, width: GRAB.range, height: h }
}

export function heldPosition(holder: Element, held: Element, x: number, y: number, facing: 1 | -1, grip = 0) {
  const a = FIGHTER_STATS[holder]
  const b = FIGHTER_STATS[held]
  const dx = a.width / 2 + b.width / 2 - 2
  const dy = (a.height - b.height) / 2 - 12
  const c = Math.cos(grip)
  const s = Math.sin(grip)
  const floor = y + a.height / 2 - b.height / 2
  return { x: x + facing * (dx * c - dy * s), y: Math.min(floor, y + dx * s + dy * c) }
}

export const THROW_WINDUP_MS: Record<ThrowDir, number> = { forward: 300, back: 340, up: 280, down: 320 }

export function throwGrip(dir: ThrowDir, u: number): number {
  const t = Math.min(1, Math.max(0, u))
  const ease = (k: number) => 1 - Math.pow(1 - k, 3)
  switch (dir) {
    case 'forward':
      return t < 0.55 ? -2.1 * ease(t / 0.55) : -2.1 + 2.1 * ease((t - 0.55) / 0.45)
    case 'back':
      return -Math.PI * ease(t)
    case 'up':
      return (-Math.PI / 2) * ease(t)
    case 'down':
      return t < 0.6 ? (-Math.PI / 2) * ease(t / 0.6) : -Math.PI / 2 + (Math.PI / 2 + 0.45) * ease((t - 0.6) / 0.4)
  }
}

export const STRONG = {
  holdMs: 170,
  maxChargeMs: 900,
  startupMs: 120,
  activeMs: 120,
  endLagMs: 380,
  rangeFactor: 1.4,
  lunge: 150,
  ejectAt: 150,
  ejectSpeed: 2600,
} as const

export type StrongDir = 'side' | 'up' | 'down'

export function strongSpec(element: Element, charge: number, dir: StrongDir = 'side'): MoveSpec {
  const a = FIGHTER_STATS[element].attack
  const c = Math.min(1, Math.max(0, charge))
  const damage = Math.round(a.damage * (1.8 + 0.7 * c) * (dir === 'down' ? 0.9 : 1))
  const power = a.power * (1.55 + 0.45 * c) * (dir === 'down' ? 0.92 : 1)
  const durationMs = STRONG.startupMs + STRONG.activeMs
  if (dir === 'up') return { damage, power, dirX: 0.15, dirY: -1, durationMs }
  if (dir === 'down') return { damage, power, dirX: 0.9, dirY: -0.38, durationMs }
  return { damage, power, dirX: 1, dirY: -0.62, durationMs }
}

export function strongBox(element: Element, x: number, y: number, facing: 1 | -1, dir: StrongDir = 'side'): Box {
  const { width, height, attack } = FIGHTER_STATS[element]
  const r = attack.range * STRONG.rangeFactor
  if (dir === 'up') {
    const w = width + r * 0.7
    return { x: x - w / 2 + facing * 6, y: y - height / 2 - r * 0.95, width: w, height: r * 0.95 + height * 0.35 }
  }
  if (dir === 'down') {
    const w = width + r * 1.6
    return { x: x - w / 2, y: y + height / 2 - 30, width: w, height: 32 }
  }
  const h = height * 0.9
  const left = facing === 1 ? x + width / 2 - 10 : x - width / 2 + 10 - r
  return { x: left, y: y - h / 2, width: r, height: h }
}

export function strongLaunch(speed: number, damageBefore: number): number {
  return damageBefore >= STRONG.ejectAt ? Math.max(speed, STRONG.ejectSpeed) : speed
}

export type MoveId = AttackDir | 'strong' | 'strongUp' | 'strongDown' | 'pebble' | 'rock' | 'plane' | 'trap'

export const STALE = { size: 8, step: 0.09, min: 0.5 } as const

export class StaleMoves {
  private recent: MoveId[] = []

  factor(move: MoveId): number {
    const uses = this.recent.filter((m) => m === move).length
    return Math.max(STALE.min, 1 - uses * STALE.step)
  }

  use(move: MoveId): number {
    const f = this.factor(move)
    this.recent.unshift(move)
    if (this.recent.length > STALE.size) this.recent.pop()
    return f
  }

  reset() {
    this.recent = []
  }
}

export function staleDamage(damage: number, factor: number): number {
  return Math.max(1, Math.round(damage * factor))
}

export function stalePower(power: number, factor: number): number {
  return power * (0.55 + 0.45 * factor)
}

export const DI = { maxAngle: 0.3 } as const

export function influence(vx: number, vy: number, ix: number, iy: number): { vx: number; vy: number } {
  const speed = Math.hypot(vx, vy)
  const len = Math.hypot(ix, iy)
  if (speed < 1 || len === 0) return { vx, vy }
  const lx = vx / speed
  const ly = vy / speed
  const cross = lx * (iy / len) - ly * (ix / len)
  const a = DI.maxAngle * cross
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { vx: (lx * c - ly * s) * speed, vy: (lx * s + ly * c) * speed }
}

export const LEDGE = {
  reach: 34,
  above: 44,
  below: 64,
  hangOffset: 16,
  maxHangMs: 1800,
  inputDelayMs: 120,
  climbMs: 280,
  regrabMs: 900,
  jumpFactor: 1.05,
} as const

export type LedgeSide = -1 | 1

export function ledgeEdge(side: LedgeSide): number {
  return STAGE.x + (side * STAGE.width) / 2
}

export function ledgeHang(element: Element, side: LedgeSide): { x: number; y: number } {
  const { width, height } = FIGHTER_STATS[element]
  return { x: ledgeEdge(side) + side * (width / 2 + 2), y: STAGE_TOP + height / 2 - LEDGE.hangOffset }
}

export function ledgeStand(element: Element, side: LedgeSide): { x: number; y: number } {
  const { width, height } = FIGHTER_STATS[element]
  return { x: ledgeEdge(side) - side * (width / 2 + 10), y: STAGE_TOP - height / 2 }
}

export function ledgeClimb(element: Element, side: LedgeSide, u: number): { x: number; y: number } {
  const from = ledgeHang(element, side)
  const to = ledgeStand(element, side)
  const k = Math.min(1, Math.max(0, u))
  const rise = Math.min(1, k / 0.6)
  const slide = Math.max(0, (k - 0.35) / 0.65)
  const ease = (t: number) => 1 - Math.pow(1 - t, 2)
  return { x: from.x + (to.x - from.x) * ease(slide), y: from.y + (to.y - 6 - from.y) * ease(rise) + 6 * ease(slide) }
}

export function ledgeInReach(element: Element, x: number, y: number, vy: number): LedgeSide | null {
  if (vy < -160) return null
  const { width, height } = FIGHTER_STATS[element]
  const top = y - height / 2
  if (top < STAGE_TOP - LEDGE.above || top > STAGE_TOP + LEDGE.below) return null
  for (const side of [-1, 1] as const) {
    const edge = ledgeEdge(side)
    const out = (x - edge) * side
    if (out >= -width * 0.25 && out <= width / 2 + LEDGE.reach) return side
  }
  return null
}

export function predictKo(element: Element, x: number, y: number, vx: number, vy: number, stunMs: number): boolean {
  const { height, gravityOffset } = FIGHTER_STATS[element]
  const left = STAGE.x - STAGE.width / 2
  const right = STAGE.x + STAGE.width / 2
  const step = 1 / 60
  const steps = Math.ceil((stunMs + 250) / (step * 1000))
  for (let i = 0; i < steps; i++) {
    vy += (GRAVITY + gravityOffset) * step
    vx *= Math.pow(0.5, (step * 1000) / 700)
    const prevBottom = y + height / 2
    x += vx * step
    y += vy * step
    if (isOutOfBounds(x, y)) return true
    if (vy > 0 && x > left && x < right && prevBottom <= STAGE_TOP && y + height / 2 >= STAGE_TOP) return false
  }
  return y < BLAST_ZONE.top + 120 || x < BLAST_ZONE.left + 160 || x > BLAST_ZONE.right - 160
}

export const FINALE_SLOWMO = { ms: 1100, scale: 0.25 } as const
