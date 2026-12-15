import * as Phaser from 'phaser'
import type { Medkit } from '../../../shared/protocol'
import { MEDKIT, STAR } from '../../../shared/rules'
import { makeCanvas } from '../art/sketch'
import { dust, INK } from './effects'

export type PickupKind = 'medkit' | 'star'
const RES = 3
const SIZE = { medkit: MEDKIT, star: STAR }
const GLOW = { medkit: 0x43a047, star: 0xffb300 }
const DROP_MS = 1300

function drawStar() {
  const { width: w, height: h } = STAR
  const m = 6
  const canvas = makeCanvas((w + m * 2) * RES, (h + m * 2 + 8) * RES)
  const ctx = canvas.getContext('2d')!
  ctx.scale(RES, RES)
  ctx.translate(m + w / 2, m + 8 + h / 2)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 === 0 ? w / 2 : w / 4.6
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  const g = ctx.createRadialGradient(-4, -6, 2, 0, 0, w / 2)
  g.addColorStop(0, '#fff59d')
  g.addColorStop(1, '#ffb300')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = 2.6
  ctx.stroke()
  ctx.fillStyle = '#2b2b2b'
  ctx.font = 'bold 10px Chewy, cursive'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('ULT', 0, 2)
  return canvas
}

function drawKit() {
  const { width: w, height: h } = MEDKIT
  const m = 6
  const canvas = makeCanvas((w + m * 2) * RES, (h + m * 2 + 8) * RES)
  const ctx = canvas.getContext('2d')!
  ctx.scale(RES, RES)
  ctx.translate(m, m + 8)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.4
  ctx.strokeStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.moveTo(w * 0.32, 2)
  ctx.lineTo(w * 0.32, -6)
  ctx.quadraticCurveTo(w * 0.5, -10, w * 0.68, -6)
  ctx.lineTo(w * 0.68, 2)
  ctx.stroke()
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#ff6b5e')
  g.addColorStop(1, '#c62828')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(4, 3, w - 8, 3)
  ctx.fillStyle = '#ffffff'
  const c = w * 0.16
  ctx.beginPath()
  ctx.roundRect(w / 2 - c / 2, h / 2 - c * 1.5, c, c * 3, 2)
  ctx.roundRect(w / 2 - c * 1.5, h / 2 - c / 2, c * 3, c, 2)
  ctx.fill()
  ctx.lineWidth = 1.2
  ctx.stroke()
  return canvas
}

export class MedkitView {
  readonly id: number
  readonly kind: PickupKind
  readonly x: number
  readonly y: number
  taken = false
  private readonly image: Phaser.GameObjects.Image
  private readonly chute: Phaser.GameObjects.Graphics
  private readonly glow: Phaser.GameObjects.Graphics
  private readonly landAt: number

  constructor(
    private readonly scene: Phaser.Scene,
    kit: Medkit,
    kind: PickupKind = 'medkit',
  ) {
    this.id = kit.id
    this.kind = kind
    this.x = kit.x
    this.y = kit.y
    const key = `pickup-${kind}`
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, kind === 'star' ? drawStar() : drawKit())
    const { width: w, height: h } = SIZE[kind]
    this.glow = scene.add.graphics({ x: kit.x, y: kit.y }).setDepth(2.5).setAlpha(0)
    this.glow.fillStyle(kind === 'star' ? 0xfff8e1 : 0xffffff, 0.5).fillCircle(0, 0, w)
    this.glow.lineStyle(3, GLOW[kind], 0.8).strokeCircle(0, 0, w)
    this.image = scene.add
      .image(kit.x, kit.y - 700, key)
      .setDisplaySize(w + 12, h + 20)
      .setDepth(2.6)
    this.chute = scene.add.graphics().setDepth(2.6)
    this.landAt = scene.time.now + DROP_MS
  }

  get ready() {
    return !this.taken && this.scene.time.now >= this.landAt
  }

  get bounds() {
    const { width: w, height: h } = SIZE[this.kind]
    return new Phaser.Geom.Rectangle(this.x - w / 2, this.y - h / 2, w, h)
  }

  update(now: number) {
    const t = 1 - (this.landAt - now) / DROP_MS
    const g = this.chute
    g.clear()
    if (t < 1) {
      const fall = Phaser.Math.Easing.Sine.InOut(Math.max(0, t))
      const sway = Math.sin(now / 260) * 18 * (1 - t)
      const x = this.x + sway
      const y = this.y - 700 * (1 - fall)
      this.image.setPosition(x, y).setRotation(Math.sin(now / 260 + 1) * 0.15 * (1 - t))
      const cy = y - 62
      g.fillStyle(0xffffff, 1).lineStyle(2.5, INK, 1)
      g.beginPath()
      g.arc(x, cy, 40, Math.PI, 0)
      g.closePath()
      g.fillPath()
      g.strokePath()
      g.fillStyle(this.kind === 'star' ? 0xffb300 : 0xe53935, 1)
      g.beginPath()
      g.arc(x, cy, 40, Math.PI * 1.33, Math.PI * 1.66)
      g.lineTo(x, cy)
      g.closePath()
      g.fillPath()
      g.lineStyle(1.5, INK, 0.9)
      for (const dx of [-38, -14, 14, 38]) g.lineBetween(x + dx, cy, x + dx * 0.25, y - 14)
      return
    }
    if (this.glow.alpha === 0 && !this.taken) {
      this.image.setPosition(this.x, this.y).setRotation(0)
      dust(this.scene, this.x, this.y + SIZE[this.kind].height / 2, 4)
      this.scene.tweens.add({ targets: this.glow, alpha: 0.5, duration: 300 })
    }
    if (!this.taken) {
      this.image.y = this.y - Math.abs(Math.sin(now / 380)) * 4
      if (this.kind === 'star') this.image.setRotation(Math.sin(now / 420) * 0.18)
      this.glow.setScale(1 + Math.sin(now / 300) * 0.08)
    }
  }

  remove(taken: boolean) {
    this.taken = true
    this.chute.destroy()
    this.scene.tweens.add({
      targets: [this.image, this.glow],
      alpha: 0,
      scale: taken ? 2 : 0.4,
      y: taken ? this.y - 40 : this.y,
      duration: taken ? 300 : 500,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.image.destroy()
        this.glow.destroy()
      },
    })
  }
}
