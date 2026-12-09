import * as Phaser from 'phaser'
import { WORLD } from '../../../shared/arena'
import { FightScene, type FightSceneOptions } from './FightScene'
import { GRAVITY } from '../../../shared/fighters'

export function createFightGame(parent: HTMLElement, options: FightSceneOptions): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    backgroundColor: '#e8e2d0',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: WORLD.width,
      height: WORLD.height,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: GRAVITY }, debug: false },
    },
    scene: new FightScene(options),
  })
}
