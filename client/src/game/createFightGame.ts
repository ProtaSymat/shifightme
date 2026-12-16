import * as Phaser from 'phaser'
import { FightScene, type FightSceneOptions } from './FightScene'
import { GRAVITY } from '../../../shared/fighters'
import { HudScene } from './HudScene'
import { WatchScene, type WatchSceneOptions } from './WatchScene'
import { VIEW } from './view'
import { IS_TOUCH } from '../device'

export function createFightGame(parent: HTMLElement, options: FightSceneOptions): Phaser.Game {
  return boot(parent, new FightScene(options), new HudScene())
}

export function createWatchGame(parent: HTMLElement, options: WatchSceneOptions): Phaser.Game {
  return boot(parent, new WatchScene(options), new HudScene(true))
}

function boot(parent: HTMLElement, scene: Phaser.Scene, hud: HudScene): Phaser.Game {
  if (IS_TOUCH) {
    const ratio = (w: number, h: number) => Math.max(w, h) / Math.max(1, Math.min(w, h))
    const landscapeNow = window.innerWidth > window.innerHeight ? ratio(window.innerWidth, window.innerHeight) : 0
    const aspect = Math.max(ratio(screen.width, screen.height), landscapeNow)
    VIEW.width = Math.round(Math.min(1720, Math.max(1280, 720 * aspect)))
    VIEW.height = Math.round(Math.min(960, Math.max(720, 1280 / aspect)))
  }
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    backgroundColor: '#e8e2d0',
    audio: { noAudio: true },
    render: { antialias: true, powerPreference: 'high-performance', transparent: false },
    fps: { smoothStep: true },
    disableContextMenu: true,
    input: { mouse: !IS_TOUCH, touch: false, gamepad: false },
    banner: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: VIEW.width,
      height: VIEW.height,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: GRAVITY }, debug: false },
    },
    scene: [scene, hud],
  })
}
