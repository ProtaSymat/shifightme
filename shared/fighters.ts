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
    weight: 1.3,
    attack: { damage: 11, power: 280, range: 60, durationMs: 160, cooldownMs: 480 },
  },
  feuille: {
    width: 56,
    height: 60,
    runSpeed: 300,
    groundAccel: 2400,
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
    runSpeed: 360,
    groundAccel: 3200,
    airAccel: 1500,
    jumpSpeed: 740,
    airJumps: 1,
    gravityOffset: 0,
    weight: 1,
    attack: { damage: 8, power: 250, range: 64, durationMs: 120, cooldownMs: 300 },
  },
}

export const ULTS = {
  pierre: { slamSpeed: 1300, radius: 230, shockMs: 300, damage: 18, power: 640 },
  feuille: { radius: 46, speed: 720, lifeMs: 1000, castMs: 250, damage: 14, power: 620 },
  ciseaux: { speed: 1350, durationMs: 230, damage: 20, power: 680 },
} as const

export function knockbackSpeed(power: number, damageAfterHit: number, weight: number): number {
  return (power * (0.6 + damageAfterHit / 55)) / weight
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

export function attackBox(element: Element, x: number, y: number, facing: 1 | -1): Box {
  const { width, height, attack } = FIGHTER_STATS[element]
  const h = height * 0.8
  const left = facing === 1 ? x + width / 2 - 8 : x - width / 2 + 8 - attack.range
  return { x: left, y: y - h / 2, width: attack.range, height: h }
}

export function hurtBox(element: Element, x: number, y: number): Box {
  const { width, height } = FIGHTER_STATS[element]
  return { x: x - width / 2, y: y - height / 2, width, height }
}
