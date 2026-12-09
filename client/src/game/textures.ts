import * as Phaser from 'phaser'
import { FIGHTER_STATS } from '../../../shared/fighters'
import { ELEMENTS, type Element } from '../../../shared/rules'
import {
  BOIL_FRAMES,
  BOIL_INTERVAL_MS,
  drawFighter,
  drawPlatform,
  drawSeyesPage,
  type PlatformDecor,
} from '../art/doodles'

export const FIGHTER_TEXTURE_SCALE = 2

export const fighterKey = (element: Element, frame: number) => `fighter-${element}-${frame}`
export const PAPER_KEY = 'paper'

export function createBaseTextures(scene: Phaser.Scene, width: number, height: number) {
  const add = (key: string, canvas: HTMLCanvasElement) => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas)
  }
  add(PAPER_KEY, drawSeyesPage(width, height))
  for (const element of ELEMENTS) {
    const { width: w, height: h } = FIGHTER_STATS[element]
    for (let f = 0; f < BOIL_FRAMES; f++) add(fighterKey(element, f), drawFighter(element, w, h, f, FIGHTER_TEXTURE_SCALE))
  }
}

export function createPlatformTextures(scene: Phaser.Scene, id: string, decor: PlatformDecor, width: number, height: number) {
  for (let f = 0; f < BOIL_FRAMES; f++) {
    const key = `${id}-${f}`
    if (scene.textures.exists(key)) scene.textures.remove(key)
    scene.textures.addCanvas(key, drawPlatform(decor, width, height, f))
  }
  return id
}

export function boilFrame(time: number) {
  return Math.floor(time / BOIL_INTERVAL_MS) % BOIL_FRAMES
}

export class Boil {
  private readonly items: Array<{ image: Phaser.GameObjects.Image; prefix: string }> = []
  private frame = -1

  add(image: Phaser.GameObjects.Image, prefix: string) {
    this.items.push({ image, prefix })
    image.setTexture(`${prefix}-0`)
  }

  update(time: number) {
    const frame = boilFrame(time)
    if (frame === this.frame) return
    this.frame = frame
    for (const { image, prefix } of this.items) image.setTexture(`${prefix}-${frame}`)
  }
}
