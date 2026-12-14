export const IS_TOUCH =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches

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
