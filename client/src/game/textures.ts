import * as Phaser from 'phaser'
import { drawArenaBackdrop, drawPlatform, type PlatformDecor } from '../art/doodles'

export const BACKDROP_KEY = 'arena-backdrop'

export function createBaseTextures(scene: Phaser.Scene, width: number, height: number, horizon: number) {
  if (!scene.textures.exists(BACKDROP_KEY)) scene.textures.addCanvas(BACKDROP_KEY, drawArenaBackdrop(width, height, horizon))
  return BACKDROP_KEY
}

export function createPlatformTexture(scene: Phaser.Scene, key: string, decor: PlatformDecor, width: number, height: number) {
  if (scene.textures.exists(key)) scene.textures.remove(key)
  scene.textures.addCanvas(key, drawPlatform(decor, width, height))
  return key
}
