import * as Phaser from 'phaser'
import type { PropKind, PropState } from '../../../shared/protocol'
import { PEBBLE, ROCK, TRAP } from '../../../shared/specials'
import { makeCanvas } from '../art/sketch'
import { sfx } from '../audio/sfx'
import { SIDE_CSS } from './colors'
import { dust, ring } from './effects'

type Side = 'me' | 'them'
const RES = 3

function drawStone(radius: number, seed: number) {
  const m = 4
  const size = (radius + m) * 2
  const canvas = makeCanvas(size * RES, size * RES)
  const ctx = canvas.getContext('2d')!
  ctx.scale(RES, RES)
  ctx.translate(size / 2, size / 2)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  const n = 9
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const r = radius * (0.84 + 0.16 * Math.abs(Math.sin(a * 2.3 + seed)))
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r * 0.9
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  const g = ctx.createRadialGradient(-radius * 0.3, -radius * 0.35, radius * 0.1, 0, 0, radius)
  g.addColorStop(0, '#d0d0d0')
  g.addColorStop(1, '#808080')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = radius > 10 ? 2.6 : 1.8
  ctx.stroke()
  if (radius > 10) {
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-radius * 0.2, radius * 0.1)
    ctx.lineTo(radius * 0.15, radius * 0.35)
    ctx.moveTo(radius * 0.25, -radius * 0.45)
    ctx.lineTo(radius * 0.4, -radius * 0.15)
    ctx.stroke()
  }
  return canvas
}

function drawTrap(color: string, closed: boolean) {
  const w = TRAP.width + 12
  const h = TRAP.height + 16
  const canvas = makeCanvas(w * RES, h * RES)
  const ctx = canvas.getContext('2d')!
  ctx.scale(RES, RES)
  ctx.translate(w / 2, h / 2 + 3)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#2b2b2b'
  const spread = closed ? 0.12 : 0.55
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.rotate(side * spread)
    ctx.fillStyle = '#e3e9ec'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(side * (TRAP.width / 2 + 2), -2)
    ctx.lineTo(side * (TRAP.width / 2 - 2), 3)
    ctx.closePath()
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.restore()
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = color
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.ellipse(side * 7, 5, 6, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(side * 7, 5, 2.6, 1.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.arc(0, 0, 2, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

function textureKey(scene: Phaser.Scene, kind: PropKind, side: Side, closed = false) {
  const key = kind === 'trap' ? `prop-trap-${side}${closed ? '-shut' : ''}` : `prop-${kind}`
  if (!scene.textures.exists(key)) {
    const canvas =
      kind === 'trap' ? drawTrap(SIDE_CSS[side], closed) : drawStone(kind === 'rock' ? ROCK.radius : PEBBLE.radius, kind === 'rock' ? 1.7 : 0.4)
    scene.textures.addCanvas(key, canvas)
  }
  return key
}

function displaySize(kind: PropKind) {
  if (kind === 'trap') return { w: TRAP.width + 12, h: TRAP.height + 16 }
  const r = kind === 'rock' ? ROCK.radius : PEBBLE.radius
  return { w: (r + 4) * 2, h: (r + 4) * 2 }
}

interface PropSprite {
  image: Phaser.GameObjects.Image
  kind: PropKind
  seen: boolean
  x: number
  y: number
  spin: number
}

export class PropLayer {
  private readonly sprites = new Map<number, PropSprite>()

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly side: Side,
  ) {}

  render(props: readonly PropState[], now: number, armed?: (p: PropState) => boolean) {
    for (const s of this.sprites.values()) s.seen = false
    for (const p of props) {
      let s = this.sprites.get(p.id)
      if (!s) {
        const size = displaySize(p.k)
        const image = this.scene.add
          .image(p.x, p.y, textureKey(this.scene, p.k, this.side))
          .setDisplaySize(size.w, size.h)
          .setDepth(p.k === 'trap' ? 2.7 : 3.4)
        s = { image, kind: p.k, seen: true, x: p.x, y: p.y, spin: (Math.random() - 0.5) * 0.02 }
        this.sprites.set(p.id, s)
      }
      s.seen = true
      s.x = p.x
      s.y = p.y
      s.image.setPosition(p.x, p.y)
      if (p.k === 'trap') {
        const resting = p.vx === 0 && p.vy === 0
        const ready = armed ? armed(p) : resting
        s.image.setAlpha(ready ? 1 : 0.55 + Math.sin(now / 50) * 0.25)
        s.image.setRotation(resting ? 0 : now / 80)
      } else {
        s.image.setRotation(s.image.rotation + (p.vx > 0 ? 1 : -1) * (p.k === 'rock' ? 0.09 : 0.25) + s.spin)
      }
    }
    for (const [id, s] of this.sprites) {
      if (s.seen) continue
      this.sprites.delete(id)
      this.vanish(s)
    }
  }

  destroy() {
    for (const s of this.sprites.values()) s.image.destroy()
    this.sprites.clear()
  }

  private vanish(s: PropSprite) {
    const { scene } = this
    if (s.kind === 'trap') {
      const size = displaySize('trap')
      const shut = scene.add
        .image(s.x, s.y, textureKey(scene, 'trap', this.side, true))
        .setDisplaySize(size.w, size.h)
        .setDepth(3.5)
      s.image.destroy()
      ring(scene, s.x, s.y, 34, 0xffffff, 220, 4)
      scene.tweens.add({ targets: shut, alpha: 0, y: s.y - 14, duration: 520, delay: 160, onComplete: () => shut.destroy() })
      return
    }
    if (s.kind === 'rock') {
      dust(scene, s.x, s.y + 6, 5, 1.6)
      sfx.thud()
    } else {
      dust(scene, s.x, s.y + 2, 1, 0.6)
    }
    scene.tweens.add({ targets: s.image, alpha: 0, scale: s.image.scale * 0.5, duration: 160, onComplete: () => s.image.destroy() })
  }
}
