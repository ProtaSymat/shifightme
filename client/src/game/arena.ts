import * as Phaser from 'phaser'
import { FLOATING, FLOATING_HEIGHT, STAGE } from '../../../shared/arena'
import { PLATFORM_MARGIN, rollPlatformDecor } from '../art/doodles'
import { Boil, createPlatformTextures } from './textures'

export interface Arena {
  solids: Phaser.GameObjects.Rectangle[]
  oneWays: Phaser.GameObjects.Rectangle[]
}

export function buildArena(scene: Phaser.Scene, decorSeed: number, boil: Boil): Arena {
  const specs = [{ ...STAGE, solid: true }, ...FLOATING.map((p) => ({ ...p, height: FLOATING_HEIGHT, solid: false }))]
  const decors = rollPlatformDecor(decorSeed, specs.length)
  const solids: Phaser.GameObjects.Rectangle[] = []
  const oneWays: Phaser.GameObjects.Rectangle[] = []

  specs.forEach((p, i) => {
    const rect = scene.add.rectangle(p.x, p.y, p.width, p.height).setVisible(false)
    scene.physics.add.existing(rect, true)
    if (p.solid) solids.push(rect)
    else {
      const body = rect.body as Phaser.Physics.Arcade.StaticBody
      body.checkCollision.down = false
      body.checkCollision.left = false
      body.checkCollision.right = false
      oneWays.push(rect)
    }

    const prefix = createPlatformTextures(scene, `platform-${i}`, decors[i], p.width, p.height)
    const image = scene.add.image(p.x, p.y, `${prefix}-0`).setDepth(1)
    image.setDisplaySize(p.width + PLATFORM_MARGIN * 2, p.height + PLATFORM_MARGIN * 2)
    boil.add(image, prefix)
  })

  return { solids, oneWays }
}
