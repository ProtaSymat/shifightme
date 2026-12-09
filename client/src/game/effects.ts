import * as Phaser from 'phaser'

const INK = 0x2b2b2b

export function flashRect(scene: Phaser.Scene, rect: Phaser.Geom.Rectangle, durationMs = 140) {
  const g = scene.add.graphics().setDepth(5)
  for (let i = 0; i < 3; i++) {
    const y = rect.y + (rect.height * (i + 1)) / 4
    g.lineStyle(4 - i, INK, 1)
    g.beginPath()
    g.moveTo(rect.x + 4, y + Phaser.Math.Between(-3, 3))
    g.lineTo(rect.centerX, y + Phaser.Math.Between(-5, 5))
    g.lineTo(rect.right - 2, y + Phaser.Math.Between(-3, 3))
    g.strokePath()
  }
  scene.tweens.add({ targets: g, alpha: 0, duration: durationMs, ease: 'Stepped', easeParams: [3], onComplete: () => g.destroy() })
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
    duration: 380,
    ease: 'Stepped',
    easeParams: [5],
    onComplete: () => g.destroy(),
  })
}

export function popText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#ffffff') {
  const label = scene.add
    .text(x, y, text, { fontFamily: 'Chewy, cursive', fontSize: '34px', color, stroke: '#2b2b2b', strokeThickness: 6 })
    .setOrigin(0.5)
    .setDepth(10)
  scene.tweens.add({
    targets: label,
    y: y - 60,
    alpha: 0,
    duration: 900,
    ease: 'Stepped',
    easeParams: [7],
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
    this.gfx.rotation = -this.dir * Math.floor(now / 80) * 0.9
    return true
  }

  destroy() {
    this.gfx.destroy()
  }
}
