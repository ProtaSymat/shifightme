import * as Phaser from 'phaser'
import { FIGHTER_STATS, attackBox, hurtBox, type Box } from '../../../shared/fighters'
import type { Element } from '../../../shared/rules'
import { FIGHTER_MARGIN } from '../art/doodles'
import { boilFrame, fighterKey } from './textures'

export class FighterView {
  readonly rect: Phaser.GameObjects.Rectangle
  private readonly sprite: Phaser.GameObjects.Image
  private readonly tag: Phaser.GameObjects.Text
  private flashUntil = 0
  private readonly baseScaleX: number
  private readonly baseScaleY: number

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly element: Element,
    name: string,
    x: number,
    y: number,
    isLocal: boolean,
  ) {
    const { width, height } = FIGHTER_STATS[element]
    this.rect = scene.add.rectangle(x, y, width, height).setVisible(false)
    this.sprite = scene.add
      .image(x, y, fighterKey(element, 0))
      .setDisplaySize(width + FIGHTER_MARGIN * 2, height + FIGHTER_MARGIN * 2)
      .setDepth(3)
    this.baseScaleX = this.sprite.scaleX
    this.baseScaleY = this.sprite.scaleY
    this.tag = scene.add
      .text(x, y, name, {
        fontFamily: '"Patrick Hand", cursive',
        fontSize: '18px',
        color: isLocal ? '#1f3f9a' : '#2b2b2b',
        backgroundColor: isLocal ? '#fff59d' : '#ffffff',
        padding: { x: 6, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(4)
  }

  get width() {
    return FIGHTER_STATS[this.element].width
  }

  place(x: number, y: number, facing: 1 | -1, visible: boolean, blinking: boolean) {
    const now = this.scene.time.now
    if (!this.rect.body) this.rect.setPosition(x, y)

    const alpha = blinking ? (Math.floor(now / 100) % 2 ? 0.3 : 0.9) : 1
    this.sprite
      .setPosition(x, y)
      .setTexture(fighterKey(this.element, boilFrame(now)))
      .setFlipX(facing < 0)
      .setVisible(visible)
      .setAlpha(alpha)
    this.tag
      .setPosition(x, y - FIGHTER_STATS[this.element].height / 2 - 10)
      .setVisible(visible)
      .setAlpha(alpha)

    const squash = now < this.flashUntil
    this.sprite.setScale(this.baseScaleX * (squash ? 1.2 : 1), this.baseScaleY * (squash ? 0.8 : 1))
  }

  flash(durationMs = 140) {
    this.flashUntil = this.scene.time.now + durationMs
  }

  ghost() {
    const ghost = this.scene.add
      .image(this.sprite.x, this.sprite.y, this.sprite.texture.key)
      .setDisplaySize(this.sprite.displayWidth, this.sprite.displayHeight)
      .setFlipX(this.sprite.flipX)
      .setAlpha(0.35)
      .setDepth(2)
    this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() })
  }

  destroy() {
    for (const obj of [this.rect, this.sprite, this.tag]) obj.destroy()
  }
}

const toRect = (b: Box) => new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)

export const attackHitbox = (element: Element, x: number, y: number, facing: 1 | -1) =>
  toRect(attackBox(element, x, y, facing))

export const hurtbox = (element: Element, x: number, y: number) => toRect(hurtBox(element, x, y))
