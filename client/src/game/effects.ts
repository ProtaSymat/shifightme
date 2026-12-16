import * as Phaser from 'phaser'
import { quality } from './quality'

const scaled = (n: number) => (quality.level === 2 ? n : quality.level === 1 ? Math.ceil(n * 0.6) : Math.ceil(n * 0.35))

export const INK = 0x2b2b2b

export function hitSpark(scene: Phaser.Scene, x: number, y: number, strength: number, color: number, angle = 0) {
  const s = Phaser.Math.Clamp(strength, 0, 1)
  const size = 34 + s * 70
  const g = scene.add.graphics({ x, y }).setDepth(8)
  const spikes = 8 + Math.round(s * 4)
  const star = (r: number, inner: number, fill: number) => {
    g.fillStyle(fill, 1)
    g.beginPath()
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + angle
      const rr = i % 2 ? inner : r * (0.75 + ((i * 37) % 10) / 40)
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.closePath()
    g.fillPath()
  }
  star(size, size * 0.32, INK)
  star(size * 0.86, size * 0.26, 0xffe066)
  star(size * 0.55, size * 0.16, 0xffffff)
  g.setScale(0.3)
  g.setRotation(Phaser.Math.FloatBetween(-0.3, 0.3))
  scene.tweens.add({ targets: g, scale: 1, duration: 70, ease: 'Quad.easeOut' })
  scene.tweens.add({
    targets: g,
    alpha: 0,
    scale: 1.25,
    delay: 90 + s * 60,
    duration: 160,
    ease: 'Quad.easeIn',
    onComplete: () => g.destroy(),
  })

  ring(scene, x, y, size * 1.5, color, 260 + s * 140, 6 + s * 6)
  const count = scaled(6 + Math.round(s * 8))
  for (let i = 0; i < count; i++) {
    const a = angle + Phaser.Math.FloatBetween(-1.2, 1.2) + (i % 2 ? Math.PI : 0) * (s < 0.4 ? 1 : 0.15)
    shard(scene, x, y, a, 120 + s * 260, i % 3 === 0 ? color : 0xffffff)
  }
}

export function shieldSpark(scene: Phaser.Scene, x: number, y: number, color: number) {
  ring(scene, x, y, 70, color, 220, 5)
  ring(scene, x, y, 44, 0xffffff, 180, 4)
  for (let i = 0; i < 6; i++) shard(scene, x, y, (i / 6) * Math.PI * 2, 140, 0xffffff)
}

export function shieldShatter(scene: Phaser.Scene, x: number, y: number, radius: number, color: number) {
  ring(scene, x, y, radius * 2.2, 0xffffff, 380, 8)
  for (let i = 0, n = scaled(16); i < n; i++) {
    const a = (i / 16) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.2, 0.2)
    const g = scene.add.graphics({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius }).setDepth(8)
    const r = Phaser.Math.Between(7, 14)
    g.fillStyle(i % 3 ? color : 0xffffff, 0.85)
    g.lineStyle(2, INK, 0.8)
    g.beginPath()
    g.moveTo(0, -r)
    g.lineTo(r * 0.8, r * 0.5)
    g.lineTo(-r * 0.6, r * 0.7)
    g.closePath()
    g.fillPath()
    g.strokePath()
    const speed = Phaser.Math.Between(180, 340)
    scene.tweens.add({
      targets: g,
      x: g.x + Math.cos(a) * speed,
      y: g.y + Math.sin(a) * speed * 0.6 + 160,
      rotation: Phaser.Math.FloatBetween(-6, 6),
      alpha: 0,
      duration: 750,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    })
  }
}

export function ring(scene: Phaser.Scene, x: number, y: number, radius: number, color: number, durationMs: number, width = 6) {
  const g = scene.add.graphics({ x, y }).setDepth(7)
  g.lineStyle(width + 4, INK, 0.7)
  g.strokeCircle(0, 0, radius)
  g.lineStyle(width, color, 1)
  g.strokeCircle(0, 0, radius)
  g.setScale(0.2)
  scene.tweens.add({
    targets: g,
    scale: 1,
    alpha: 0,
    duration: durationMs,
    ease: 'Cubic.easeOut',
    onComplete: () => g.destroy(),
  })
}

function shard(scene: Phaser.Scene, x: number, y: number, angle: number, distance: number, color: number) {
  const g = scene.add.graphics({ x, y }).setDepth(8)
  const len = Phaser.Math.Between(10, 20)
  g.lineStyle(5, INK, 1)
  g.lineBetween(-len / 2, 0, len / 2, 0)
  g.lineStyle(3, color, 1)
  g.lineBetween(-len / 2, 0, len / 2, 0)
  g.setRotation(angle)
  const d = distance * Phaser.Math.FloatBetween(0.6, 1)
  scene.tweens.add({
    targets: g,
    x: x + Math.cos(angle) * d,
    y: y + Math.sin(angle) * d,
    scaleX: 0.2,
    alpha: 0,
    duration: Phaser.Math.Between(220, 360),
    ease: 'Cubic.easeOut',
    onComplete: () => g.destroy(),
  })
}

export function dust(scene: Phaser.Scene, x: number, y: number, count = 3, spread = 1) {
  count = scaled(count)
  for (let i = 0; i < count; i++) {
    const side = count === 1 ? 0 : i % 2 ? 1 : -1
    const g = scene.add.graphics({ x: x + side * 6, y }).setDepth(2)
    const r = Phaser.Math.Between(5, 9)
    g.fillStyle(0xffffff, 0.95)
    g.lineStyle(2, INK, 0.7)
    g.fillCircle(0, 0, r)
    g.strokeCircle(0, 0, r)
    scene.tweens.add({
      targets: g,
      x: g.x + side * Phaser.Math.Between(14, 30) * spread,
      y: y - Phaser.Math.Between(4, 14),
      scale: 1.6,
      alpha: 0,
      duration: Phaser.Math.Between(300, 420),
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    })
  }
}

export function speedStreak(scene: Phaser.Scene, x: number, y: number, vx: number, vy: number) {
  const speed = Math.hypot(vx, vy) || 1
  const nx = vx / speed
  const ny = vy / speed
  const g = scene.add.graphics().setDepth(2)
  const offset = Phaser.Math.Between(-22, 22)
  const len = 40 + Math.min(speed, 2000) * 0.05
  const sx = x - ny * offset
  const sy = y + nx * offset
  g.lineStyle(3, INK, 0.5)
  g.lineBetween(sx - nx * 30, sy - ny * 30, sx - nx * (30 + len), sy - ny * (30 + len))
  scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() })
}

export function shockwave(scene: Phaser.Scene, x: number, y: number, radius: number, color: number) {
  const g = scene.add.graphics({ x, y }).setDepth(5)
  g.lineStyle(10, INK, 0.9)
  g.strokeCircle(0, 0, radius)
  g.lineStyle(6, color, 1)
  g.strokeCircle(0, 0, radius)
  g.lineStyle(3, color, 0.6)
  g.strokeCircle(2, -2, radius * 0.8)
  g.setScale(0.15)
  scene.tweens.add({
    targets: g,
    scale: 1,
    alpha: 0,
    duration: 420,
    ease: 'Cubic.easeOut',
    onComplete: () => g.destroy(),
  })
  dust(scene, x - 30, y + 20, 4, 2.5)
  dust(scene, x + 30, y + 20, 4, 2.5)
}

export function popText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#ffffff') {
  const label = scene.add
    .text(x, y, text, { fontFamily: 'Chewy, cursive', fontSize: '38px', color, stroke: '#2b2b2b', strokeThickness: 7 })
    .setOrigin(0.5)
    .setDepth(10)
    .setScale(0.4)
  scene.tweens.add({ targets: label, scale: 1, duration: 220, ease: 'Back.easeOut' })
  scene.tweens.add({
    targets: label,
    y: y - 70,
    alpha: 0,
    delay: 450,
    duration: 550,
    ease: 'Quad.easeIn',
    onComplete: () => label.destroy(),
  })
}

export class Gust {
  private readonly gfx: Phaser.GameObjects.Graphics
  hasHit = false
  private readonly dieAt: number

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly dir: 1 | -1,
    readonly radius: number,
    private readonly speed: number,
    lifeMs: number,
    color: number,
  ) {
    this.gfx = scene.add.graphics({ x, y }).setDepth(4)
    for (const [width, c] of [
      [7, INK],
      [4, color],
    ] as const) {
      this.gfx.lineStyle(width, c, 1)
      this.gfx.beginPath()
      for (let t = 0; t <= 1; t += 0.03) {
        const a = t * Math.PI * 5
        const r = radius * t
        const px = Math.cos(a) * r
        const py = Math.sin(a) * r
        if (t === 0) this.gfx.moveTo(px, py)
        else this.gfx.lineTo(px, py)
      }
      this.gfx.strokePath()
    }
    this.dieAt = scene.time.now + lifeMs
  }

  get circle(): Phaser.Geom.Circle {
    return new Phaser.Geom.Circle(this.gfx.x, this.gfx.y, this.radius)
  }

  update(now: number, dtMs: number): boolean {
    if (now >= this.dieAt) {
      this.gfx.destroy()
      return false
    }
    this.gfx.x += this.dir * this.speed * (dtMs / 1000)
    this.gfx.rotation -= this.dir * (dtMs / 1000) * 11
    return true
  }

  destroy() {
    this.gfx.destroy()
  }
}

export function healBurst(scene: Phaser.Scene, x: number, y: number) {
  ring(scene, x, y, 60, 0x43a047, 420, 5)
  for (let i = 0; i < 8; i++) {
    const g = scene.add.graphics({ x: x + Phaser.Math.Between(-30, 30), y: y + Phaser.Math.Between(-10, 20) }).setDepth(9)
    g.fillStyle(INK, 1).fillRect(-7, -2.5, 14, 5).fillRect(-2.5, -7, 5, 14)
    g.fillStyle(0x66bb6a, 1).fillRect(-5.5, -1.2, 11, 2.4).fillRect(-1.2, -5.5, 2.4, 11)
    g.setScale(0.4)
    scene.tweens.add({
      targets: g,
      y: g.y - Phaser.Math.Between(50, 90),
      scale: 1.1,
      alpha: 0,
      delay: i * 40,
      duration: 700,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    })
  }
}

export function grabFlash(scene: Phaser.Scene, x: number, y: number) {
  ring(scene, x, y, 46, 0xffffff, 220, 5)
  for (let i = 0; i < 4; i++) shard(scene, x, y, -Math.PI / 2 + (i - 1.5) * 0.5, 70, 0xffffff)
}

export function strongImpact(scene: Phaser.Scene, x: number, y: number, color: number, angle: number) {
  const g = scene.add.graphics({ x, y }).setDepth(9)
  const burst = (r: number, inner: number, fill: number, spikes: number, twist: number) => {
    g.fillStyle(fill, 1)
    g.beginPath()
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + twist
      const rr = i % 2 ? inner : r * (0.7 + ((i * 53) % 11) / 30)
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.closePath()
    g.fillPath()
  }
  burst(100, 36, INK, 11, angle)
  burst(86, 30, 0xff3d2e, 11, angle + 0.12)
  burst(64, 22, 0xffd23f, 11, angle + 0.25)
  burst(36, 13, 0xffffff, 9, angle)
  g.setScale(0.15)
  scene.tweens.add({ targets: g, scale: 1, duration: 90, ease: 'Back.easeOut' })
  scene.tweens.add({ targets: g, alpha: 0, scale: 1.2, delay: 150, duration: 200, ease: 'Quad.easeIn', onComplete: () => g.destroy() })

  const cone = scene.add.graphics({ x, y }).setDepth(8).setRotation(angle)
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.09
    const len = Phaser.Math.Between(130, 230)
    const spread = Phaser.Math.Between(5, 11)
    cone.fillStyle(i % 2 ? 0xffffff : color, 0.75)
    cone.fillTriangle(0, -spread, Math.cos(a) * len, Math.sin(a) * len, 0, spread)
  }
  cone.setScale(0.2, 1)
  scene.tweens.add({ targets: cone, scaleX: 1, duration: 110, ease: 'Cubic.easeOut' })
  scene.tweens.add({ targets: cone, alpha: 0, delay: 160, duration: 260, onComplete: () => cone.destroy() })

  ring(scene, x, y, 90, 0xffffff, 320, 8)
  ring(scene, x, y, 140, color, 440, 6)
  const count = scaled(9)
  for (let i = 0; i < count; i++) shard(scene, x, y, angle + Phaser.Math.FloatBetween(-0.9, 0.9), 220, i % 3 === 0 ? 0xff3d2e : 0xffd23f)
}
