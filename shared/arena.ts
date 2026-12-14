export const WORLD = { width: 2200, height: 1240 }

export const STAGE = { x: 1100, y: 860, width: 1240, height: 44 }
export const STAGE_TOP = STAGE.y - STAGE.height / 2
export const FLOATING_HEIGHT = 16
export const FLOATING = [
  { x: 720, y: STAGE_TOP - 118, width: 300 },
  { x: 1480, y: STAGE_TOP - 118, width: 300 },
  { x: 1100, y: STAGE_TOP - 240, width: 260 },
]

export const BLAST_ZONE = { left: -240, right: WORLD.width + 240, top: -200, bottom: WORLD.height + 220 }

export const SPAWNS = [
  { x: STAGE.x - 280, y: STAGE_TOP - 40 },
  { x: STAGE.x + 280, y: STAGE_TOP - 40 },
] as const
export const RESPAWN_POINT = { x: STAGE.x, y: STAGE_TOP - 420 }

export const RESPAWN_DELAY_MS = 1400
export const RESPAWN_INVINCIBILITY_MS = 2000

export function isOutOfBounds(x: number, y: number): boolean {
  return x < BLAST_ZONE.left || x > BLAST_ZONE.right || y < BLAST_ZONE.top || y > BLAST_ZONE.bottom
}

export function medkitSpot(random: () => number, height: number) {
  const surfaces = [
    { x: STAGE.x, width: STAGE.width - 120, top: STAGE_TOP },
    { x: STAGE.x, width: STAGE.width - 120, top: STAGE_TOP },
    ...FLOATING.map((p) => ({ x: p.x, width: p.width - 40, top: p.y - FLOATING_HEIGHT / 2 })),
  ]
  const s = surfaces[Math.floor(random() * surfaces.length)]
  return { x: Math.round(s.x + (random() - 0.5) * s.width), y: Math.round(s.top - height / 2) }
}
