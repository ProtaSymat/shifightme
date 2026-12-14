import type { Element } from '../../../../../shared/rules'
import ciseaux1Url from '../../../assets/hands/ciseaux-1.png'
import ciseauxUrl from '../../../assets/hands/ciseaux.png'
import feuille1Url from '../../../assets/hands/feuille-1.png'
import feuilleUrl from '../../../assets/hands/feuille.png'
import fistMidUrl from '../../../assets/hands/fist-mid.png'
import fistUpUrl from '../../../assets/hands/fist-up.png'
import fistUrl from '../../../assets/hands/fist.png'
import pierreUrl from '../../../assets/hands/pierre.png'

export const FRAME_URLS = {
  fist: fistUrl,
  fistUp: fistUpUrl,
  fistMid: fistMidUrl,
  pierre: pierreUrl,
  'feuille-1': feuille1Url,
  feuille: feuilleUrl,
  'ciseaux-1': ciseaux1Url,
  ciseaux: ciseauxUrl,
} as const

export type FrameName = keyof typeof FRAME_URLS

export const ANCHOR = { x: 570, y: 252 }
export const FIST_H = 212
export const FIST_REACH = 104
export const ARM_ANGLE = (150 * Math.PI) / 180
export const ELBOW = 400

export const REVEAL_FRAMES: Record<Element, [FrameName, FrameName]> = {
  pierre: ['fistMid', 'pierre'],
  feuille: ['feuille-1', 'feuille'],
  ciseaux: ['ciseaux-1', 'ciseaux'],
}

let cache: Record<FrameName, HTMLImageElement> | null = null

export function loadFrames() {
  if (!cache) {
    cache = Object.fromEntries(
      Object.entries(FRAME_URLS).map(([name, url]) => {
        const img = new Image()
        img.src = url
        return [name, img]
      }),
    ) as Record<FrameName, HTMLImageElement>
  }
  return cache
}
