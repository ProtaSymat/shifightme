import { useEffect, useRef } from 'react'
import type { RoomState } from '../../../shared/protocol'
import type { Slot } from '../../../shared/rules'
import { createFightGame } from '../game/createFightGame'
import { socket } from '../net/socket'
import type * as Phaser from 'phaser'

const FONTS = ['44px Chewy', '20px "Patrick Hand"']

interface Props {
  initialState: RoomState
  mySlot: Slot
}

export function FightView({ initialState, mySlot }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const initialRef = useRef(initialState)

  useEffect(() => {
    let game: Phaser.Game | null = null
    let cancelled = false
    Promise.all(FONTS.map((f) => document.fonts.load(f)))
      .catch(() => {})
      .then(() => {
        if (cancelled) return
        game = createFightGame(containerRef.current!, { socket, mySlot, initialState: initialRef.current })
      })
    return () => {
      cancelled = true
      game?.destroy(true)
    }
  }, [mySlot])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
