import { useEffect, useRef } from 'react'
import type { RoomState } from '../../../shared/protocol'
import type { Slot } from '../../../shared/rules'
import { socket } from '../net/socket'
import type * as Phaser from 'phaser'
import { IS_TOUCH } from '../device'
import { TouchControls } from '../components/TouchControls'
import { t } from '../i18n'

export const loadFightGame = () => import('../game/createFightGame')

const FONTS = ['44px Chewy', '20px "Patrick Hand"']

interface Props {
  initialState: RoomState
  mySlot: Slot
  ultsLeft: number
}

export function FightView({ initialState, mySlot, ultsLeft }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const initialRef = useRef(initialState)

  useEffect(() => {
    let game: Phaser.Game | null = null
    let cancelled = false
    Promise.all([loadFightGame(), ...FONTS.map((f) => document.fonts.load(f).catch(() => []))])
      .then(([{ createFightGame }]) => {
        if (cancelled) return
        game = createFightGame(containerRef.current!, { socket, mySlot, initialState: initialRef.current })
        if (import.meta.env.DEV) (window as unknown as { __fightGame?: Phaser.Game }).__fightGame = game
      })
    return () => {
      cancelled = true
      game?.destroy(true)
    }
  }, [mySlot])

  return (
    <>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {IS_TOUCH && (
        <>
          <TouchControls ultsLeft={ultsLeft} />
          <div className="rotate-hint">
            <div className="rotate-phone" />
            {t('fight.rotate')}
            <small>{t('fight.rotateHint')}</small>
          </div>
        </>
      )}
    </>
  )
}
