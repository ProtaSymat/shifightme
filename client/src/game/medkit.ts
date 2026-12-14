import * as Phaser from 'phaser'
import type { Medkit } from '../../../shared/protocol'
import { MEDKIT } from '../../../shared/rules'
import { makeCanvas } from '../art/sketch'
import { dust, INK } from './effects'

const KEY = 'medkit'
const RES = 3
const DROP_MS = 1300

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
  ) {
    this.id = kit.id
    this.x = kit.x
    this.y = kit.y
    if (!scene.textures.exists(KEY)) scene.textures.addCanvas(KEY, drawKit())
    const { width: w, height: h } = MEDKIT
    this.glow = scene.add.graphics({ x: kit.x, y: kit.y }).setDepth(2.5).setAlpha(0)
    this.glow.fillStyle(0xffffff, 0.5).fillCircle(0, 0, w)
    this.glow.lineStyle(3, 0x43a047, 0.8).strokeCircle(0, 0, w)
    this.image = scene.add
      .image(kit.x, kit.y - 700, KEY)
      .setDisplaySize(w + 12, h + 20)
      .setDepth(2.6)
    this.chute = scene.add.graphics().setDepth(2.6)
    this.landAt = scene.time.now + DROP_MS
  }

  get ready() {
    return !this.taken && this.scene.time.now >= this.landAt
  }

  get bounds() {
    const { width: w, height: h } = MEDKIT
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
      g.fillStyle(0xe53935, 1)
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
      dust(this.scene, this.x, this.y + MEDKIT.height / 2, 4)
      this.scene.tweens.add({ targets: this.glow, alpha: 0.5, duration: 300 })
    }
    if (!this.taken) {
      this.image.y = this.y - Math.abs(Math.sin(now / 380)) * 4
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
