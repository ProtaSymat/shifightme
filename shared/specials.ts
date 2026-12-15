import { FLOATING, FLOATING_HEIGHT, STAGE, STAGE_TOP, WORLD } from './arena'
import type { Box } from './fighters'
import type { PropKind, PropState } from './protocol'

export const PEBBLE = {
  damage: 3,
  power: 150,
  vx: 820,
  vy: -230,
  gravity: 1500,
  radius: 8,
  lifeMs: 1100,
  cooldownMs: 420,
  maxInFlight: 3,
}

export const ROCK = {
  damage: 13,
  power: 320,
  vx: 560,
  vy: -540,
  gravity: 1500,
  radius: 26,
  lifeMs: 2200,
  cooldownMs: 1500,
}

export const STONE_THROW = {
  tapMs: 200,
  chargeMs: 650,
  castMs: 200,
  chargeMoveFactor: 0.35,
}

export const PLANE = {
  durationMs: 950,
  speed: 470,
  fall: 70,
  climb: -80,
  dive: 480,
  steer: 1300,
  liftOff: 280,
  damage: 7,
  power: 270,
  cooldownMs: 2400,
  tipRange: 30,
}

export const TRAP = {
  max: 2,
  cooldownMs: 1300,
  castMs: 220,
  armMs: 450,
  lifeMs: 14000,
  width: 40,
  height: 14,
  gravity: 1800,
  damage: 8,
  holdMs: 850,
  immuneMs: 1600,
}

export interface LiveProp extends PropState {
  bornAt: number
  landedAt: number | null
  hasHit: boolean
}

export type PropStep = 'alive' | 'landed' | 'gone'

const SURFACES = [
  { left: STAGE.x - STAGE.width / 2, right: STAGE.x + STAGE.width / 2, top: STAGE_TOP, solid: true },
  ...FLOATING.map((p) => ({ left: p.x - p.width / 2, right: p.x + p.width / 2, top: p.y - FLOATING_HEIGHT / 2, solid: false })),
]

export function propRadius(kind: PropKind) {
  if (kind === 'pebble') return PEBBLE.radius
  if (kind === 'rock') return ROCK.radius
  return TRAP.height / 2
}

export function stepProp(p: PropState, dt: number): PropStep {
  if (p.vx === 0 && p.vy === 0 && p.k === 'trap') return 'alive'
  const r = propRadius(p.k)
  const prevBottom = p.y + r
  const gravity = p.k === 'pebble' ? PEBBLE.gravity : p.k === 'rock' ? ROCK.gravity : TRAP.gravity
  p.vy += gravity * dt
  p.x += p.vx * dt
  p.y += p.vy * dt
  if (p.y > WORLD.height + 200 || p.x < -300 || p.x > WORLD.width + 300) return 'gone'

  for (const s of SURFACES) {
    const inside = p.x + r * 0.5 > s.left && p.x - r * 0.5 < s.right
    if (!inside || p.vy < 0) continue
    if (prevBottom <= s.top + 1 && p.y + r >= s.top) {
      if (p.k !== 'trap') return 'gone'
      p.y = s.top - r
      p.vx = 0
      p.vy = 0
      return 'landed'
    }
  }
  const solid = SURFACES[0]
  if (p.x > solid.left && p.x < solid.right && p.y > solid.top && p.y - r < STAGE.y + STAGE.height / 2) return 'gone'
  return 'alive'
}

export function propBox(p: PropState): Box {
  if (p.k === 'trap') return { x: p.x - TRAP.width / 2, y: p.y - TRAP.height / 2, width: TRAP.width, height: TRAP.height }
  const r = propRadius(p.k)
  return { x: p.x - r, y: p.y - r, width: r * 2, height: r * 2 }
}

export function trapArmed(p: LiveProp, now: number) {
  return p.k === 'trap' && p.landedAt !== null && now - p.landedAt >= TRAP.armMs
}

export function trapCatches(p: PropState, target: Box) {
  const box = propBox(p)
  const feet = { x: target.x + 4, y: target.y + target.height - 10, width: target.width - 8, height: 14 }
  return overlaps(box, feet)
}

export function planeTip(x: number, y: number, facing: 1 | -1, width: number, height: number): Box {
  const left = facing === 1 ? x + width / 2 - 10 : x - width / 2 + 10 - PLANE.tipRange
  return { x: left, y: y - height * 0.3, width: PLANE.tipRange, height: height * 0.6 }
}

export function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

export function toPropState(p: LiveProp): PropState {
  return { id: p.id, k: p.k, x: Math.round(p.x), y: Math.round(p.y), vx: Math.round(p.vx), vy: Math.round(p.vy) }
}
