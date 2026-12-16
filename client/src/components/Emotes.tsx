import { useEffect, useRef, useState } from 'react'
import { EMOTES, EMOTE_COOLDOWN_MS, type Emote } from '../../../shared/rules'
import { socket } from '../net/socket'
import './Emotes.css'

interface Bit {
  id: number
  emote: Emote
  dx: number
  dy: number
  spin: number
  delay: number
  size: number
}

const BITS_PER_EMOTE = 7
const LIFE_MS = 1700
const MAX_BITS = 70

export function EmoteBurst() {
  const [bits, setBits] = useState<Bit[]>([])
  const next = useRef(0)

  useEffect(() => {
    const onEmote = ({ emote }: { emote: Emote }) => {
      const fresh = Array.from({ length: BITS_PER_EMOTE }, (_, i) => {
        const angle = (Math.PI / 2) * (i / (BITS_PER_EMOTE - 1)) * 0.9 + 0.08 + (Math.random() - 0.5) * 0.25
        const dist = 50 + Math.random() * 70
        return {
          id: next.current++,
          emote,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          spin: (Math.random() - 0.5) * 140,
          delay: Math.random() * 90,
          size: 0.75 + Math.random() * 0.5,
        }
      })
      setBits((old) => [...old, ...fresh].slice(-MAX_BITS))
      const ids = new Set(fresh.map((b) => b.id))
      setTimeout(() => setBits((old) => old.filter((b) => !ids.has(b.id))), LIFE_MS + 150)
    }
    socket.on('watch:emote', onEmote)
    return () => {
      socket.off('watch:emote', onEmote)
    }
  }, [])

  return (
    <div className="emote-burst" aria-hidden>
      {bits.map((b) => (
        <span
          key={b.id}
          style={{
            ['--dx' as string]: `${b.dx}px`,
            ['--dy' as string]: `${b.dy}px`,
            ['--spin' as string]: `${b.spin}deg`,
            ['--size' as string]: b.size,
            animationDelay: `${b.delay}ms`,
          }}
        >
          {b.emote}
        </span>
      ))}
    </div>
  )
}

export function EmotePicker() {
  const [open, setOpen] = useState(false)
  const last = useRef(0)

  const send = (emote: Emote) => {
    const now = performance.now()
    if (now - last.current < EMOTE_COOLDOWN_MS) return
    last.current = now
    socket.emit('watch:emote', { emote })
  }

  return (
    <div className={`emote-picker ${open ? 'open' : ''}`}>
      {open &&
        EMOTES.map((emote) => (
          <button key={emote} className="emote-btn" onClick={() => send(emote)} aria-label={`Envoyer ${emote}`}>
            {emote}
          </button>
        ))}
      <button className="emote-toggle" onClick={() => setOpen((v) => !v)} aria-label="Réactions" aria-expanded={open}>
        {open ? '✕' : '😮'}
      </button>
    </div>
  )
}
