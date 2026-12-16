import type { BotLevel, Element } from '../../../../../shared/rules'

/**
 * Arm frames, one set per look: the human arm in a white shirt, and the two
 * robot arms (light steel with a blue light, dark steel with a red light).
 * They are built from the photo frames in assets/hands by tools/hands.
 */
const urls = import.meta.glob<string>('../../../assets/hands/{humain,debutant,expert}/*.webp', { eager: true, import: 'default' })

export const FRAME_NAMES = ['fist', 'fistUp', 'fistMid', 'pierre', 'feuille-1', 'feuille', 'ciseaux-1', 'ciseaux'] as const
export type FrameName = (typeof FRAME_NAMES)[number]
export type HandLook = 'humain' | BotLevel

const FILE: Record<FrameName, string> = {
  fist: 'fist',
  fistUp: 'fist-up',
  fistMid: 'fist-mid',
  pierre: 'pierre',
  'feuille-1': 'feuille-1',
  feuille: 'feuille',
  'ciseaux-1': 'ciseaux-1',
  ciseaux: 'ciseaux',
}

export function frameUrl(look: HandLook, name: FrameName): string {
  return urls[`../../../assets/hands/${look}/${FILE[name]}.webp`]
}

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

export type Frames = Record<FrameName, HTMLImageElement>
const cache = new Map<HandLook, Frames>()

export function loadFrames(look: HandLook = 'humain'): Frames {
  let frames = cache.get(look)
  if (!frames) {
    frames = Object.fromEntries(
      FRAME_NAMES.map((name) => {
        const img = new Image()
        img.src = frameUrl(look, name)
        return [name, img]
      }),
    ) as Frames
    cache.set(look, frames)
  }
  return frames
}

/** The robot's wrist light, in image pixels: a square tilted with the wrist. */
export const LED = {
  x: 309.4,
  y: 367.5,
  tilt: -0.52,
  size: 36,
  off: { debutant: '#7c8794', expert: '#353442' } as Record<BotLevel, string>,
  ink: { debutant: '#2b2b2b', expert: '#0d0a14' } as Record<BotLevel, string>,
}
