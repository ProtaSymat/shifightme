export const WORLD = { width: 1280, height: 720 }

export const STAGE = { x: 640, y: 580, width: 760, height: 40 }
export const STAGE_TOP = STAGE.y - STAGE.height / 2
export const FLOATING_HEIGHT = 16
export const FLOATING = [
  { x: 420, y: 448, width: 200 },
  { x: 860, y: 448, width: 200 },
  { x: 640, y: 330, width: 180 },
]

export const BLAST_ZONE = { left: -320, right: WORLD.width + 320, top: -520, bottom: WORLD.height + 340 }

export const SPAWNS = [
  { x: 470, y: 500 },
  { x: 810, y: 500 },
] as const
export const RESPAWN_POINT = { x: 640, y: 160 }

export const RESPAWN_DELAY_MS = 1200
export const RESPAWN_INVINCIBILITY_MS = 2000

export function isOutOfBounds(x: number, y: number): boolean {
  return x < BLAST_ZONE.left || x > BLAST_ZONE.right || y < BLAST_ZONE.top || y > BLAST_ZONE.bottom
}
