export const IS_TOUCH =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches

export const IS_IPHONE = typeof navigator !== 'undefined' && /iPhone|iPod/.test(navigator.userAgent)

export const IS_STANDALONE =
  typeof window !== 'undefined' &&
  ((navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)

export const NEEDS_HOME_SCREEN = IS_IPHONE && !IS_STANDALONE

export function enterLandscape() {
  if (!IS_TOUCH) return
  const el = document.documentElement
  if (document.fullscreenElement || !el.requestFullscreen) return
  el.requestFullscreen({ navigationUI: 'hide' })
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => {})
}

export function leaveLandscape() {
  if (!IS_TOUCH) return
  ;(screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.()
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}

export const NARROW_PORTRAIT = '(max-width: 600px) and (orientation: portrait)'
