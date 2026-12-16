import * as Phaser from 'phaser'
import type { MapId } from '../../../shared/rules'
import { drawMapBackdrop } from '../art/backdrops'
import { drawPlatform, type PlatformDecor } from '../art/doodles'

export function createBaseTextures(scene: Phaser.Scene, width: number, height: number, horizon: number, map: MapId) {
  const key = `arena-backdrop-${map}`
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawMapBackdrop(map, width, height, horizon))
  return key
}

export function createPlatformTexture(scene: Phaser.Scene, key: string, decor: PlatformDecor, width: number, height: number) {
  if (scene.textures.exists(key)) scene.textures.remove(key)
  scene.textures.addCanvas(key, drawPlatform(decor, width, height))
  return key
}
