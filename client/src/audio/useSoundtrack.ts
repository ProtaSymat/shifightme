import { useEffect } from 'react'
import type { Phase } from '../../../shared/protocol'
import { music, type TrackName } from './music'
import { sfx } from './sfx'

const TRACK: Record<Phase | 'home', TrackName | null> = {
  home: 'lobby',
  waiting: 'lobby',
  rps: 'rps',
  'rps-reveal': 'rps',
  'fight-intro': 'rps',
  fight: 'fight',
  over: null,
}

export function useSoundtrack(phase: Phase | 'home') {
  useEffect(() => {
    music.play(TRACK[phase])
  }, [phase])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest('button, a, [role="button"]')
      if (el && !(el as HTMLButtonElement).disabled) sfx.click()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}
