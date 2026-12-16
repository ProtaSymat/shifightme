import * as Phaser from 'phaser'
import { STAGE, STAGE_TOP, WORLD } from '../../../shared/arena'
import { FINALE_SLOWMO } from '../../../shared/fighters'
import { VIEW } from './view'

export const SLOWMO_MS = FINALE_SLOWMO.ms
export const SLOWMO_SCALE = FINALE_SLOWMO.scale

const ZOOM_MIN = 0.74
const ZOOM_MAX = 1.3
const FRAME_PAD = { x: 300, top: 260, bottom: 200 }
const HUD_SPACE = 110

export function frameCamera(cam: Phaser.Cameras.Scene2D.Camera, points: { x: number; y: number }[], zoomKick: number, dtMs: number) {
  const pts = points.length > 0 ? points : [{ x: STAGE.x, y: STAGE_TOP - 100 }]
  const clamped = pts.map((p) => ({
    x: Phaser.Math.Clamp(p.x, 0, WORLD.width),
    y: Phaser.Math.Clamp(p.y, 0, WORLD.height),
  }))
  let minX = Math.min(...clamped.map((p) => p.x)) - FRAME_PAD.x
  let maxX = Math.max(...clamped.map((p) => p.x)) + FRAME_PAD.x
  const minY = Math.min(...clamped.map((p) => p.y)) - FRAME_PAD.top
  const maxY = Math.max(...clamped.map((p) => p.y), STAGE_TOP - 40) + FRAME_PAD.bottom
  minX = Math.min(minX, STAGE.x - 200)
  maxX = Math.max(maxX, STAGE.x + 200)
  const zoomTarget = Phaser.Math.Clamp(
    Math.min(VIEW.width / (maxX - minX), (VIEW.height - HUD_SPACE) / (maxY - minY)),
    ZOOM_MIN,
    ZOOM_MAX,
  )
  const kz = 1 - Math.exp(-dtMs / 260)
  const zoom = cam.zoom + (zoomTarget * (1 + zoomKick) - cam.zoom) * kz
  cam.setZoom(zoom)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2 + HUD_SPACE / 2 / zoom
  const kc = 1 - Math.exp(-dtMs / 170)
  const mid = cam.midPoint
  cam.centerOn(mid.x + (cx - mid.x) * kc, mid.y + (cy - mid.y) * kc)
}
