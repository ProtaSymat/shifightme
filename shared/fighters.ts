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
    width: 64,
    height: 64,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1300,
    jumpSpeed: 720,
    airJumps: 1,
    gravityOffset: 150,
    weight: 1.22,
    attack: { damage: 11, power: 280, range: 60, durationMs: 160, cooldownMs: 480 },
  },
  feuille: {
    width: 56,
    height: 60,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1700,
    jumpSpeed: 640,
    airJumps: 2,
    gravityOffset: -500,
    weight: 0.85,
    attack: { damage: 7, power: 240, range: 72, durationMs: 140, cooldownMs: 380 },
  },
  ciseaux: {
    width: 48,
    height: 64,
    runSpeed: 270,
    groundAccel: 2600,
    airAccel: 1500,
    jumpSpeed: 740,
    airJumps: 1,
    gravityOffset: 0,
    weight: 1,
    attack: { damage: 8, power: 250, range: 64, durationMs: 120, cooldownMs: 300 },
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
