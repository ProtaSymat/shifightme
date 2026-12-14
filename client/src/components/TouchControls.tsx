import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { resetTouchInput, touchInput, type TouchButton } from '../game/touchInput'
import './TouchControls.css'

const TRAVEL = 42

export function TouchControls({ ultsLeft }: { ultsLeft: number }) {
  const zoneRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    resetTouchInput()
    document.body.classList.add('touch-fight')
    return () => {
      resetTouchInput()
      document.body.classList.remove('touch-fight')
    }
  }, [])

  const moveKnob = (dx: number, dy: number) => {
    knobRef.current!.style.transform = `translate(${dx}px, ${dy}px)`
  }

  const placeBase = (x: number | null, y: number | null) => {
    const base = baseRef.current!
    if (x === null || y === null) {
      base.style.left = ''
      base.style.top = ''
      base.classList.remove('active')
      return
    }
    const zone = zoneRef.current!.getBoundingClientRect()
    base.style.left = `${x - zone.left}px`
    base.style.top = `${y - zone.top}px`
    base.classList.add('active')
  }

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stick.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const ox = Math.max(TRAVEL + 18, e.clientX)
    const oy = Math.min(window.innerHeight - TRAVEL - 18, Math.max(TRAVEL + 18, e.clientY))
    stick.current = { id: e.pointerId, ox, oy }
    placeBase(ox, oy)
    onMove(e)
  }

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stick.current
    if (!s || s.id !== e.pointerId) return
    let dx = e.clientX - s.ox
    let dy = e.clientY - s.oy
    const len = Math.hypot(dx, dy)
    if (len > TRAVEL) {
      dx = (dx / len) * TRAVEL
      dy = (dy / len) * TRAVEL
    }
    touchInput.x = dx / TRAVEL
    touchInput.y = dy / TRAVEL
    moveKnob(dx, dy)
  }

  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return
    stick.current = null
    touchInput.x = 0
    touchInput.y = 0
    moveKnob(0, 0)
    placeBase(null, null)
  }

  return (
    <div className="touch-controls" onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={zoneRef}
        className="stick-zone"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div ref={baseRef} className="stick-base">
          <div ref={knobRef} className="stick-knob" />
        </div>
      </div>

      <div className="touch-buttons">
        <PadButton name="attack" label="Coup" className="btn-attack">
          <path d="M12 2l2.4 5.6L20 5l-2.2 5.8L23 13l-5.6 1.6L19 21l-5.4-3.2L12 23l-1.6-5.2L5 21l1.6-6.4L1 13l5.2-2.2L4 5l5.6 2.6z" />
        </PadButton>
        <PadButton name="jump" label="Saut" className="btn-jump">
          <path d="M12 4l8 8h-5v8H9v-8H4z" />
        </PadButton>
        <PadButton name="grab" label="Prise" className="btn-grab">
          <path d="M7 11V5.5a1.5 1.5 0 013 0V10h.5V3.5a1.5 1.5 0 013 0V10h.5V4.5a1.5 1.5 0 013 0V11h.5V7.5a1.5 1.5 0 013 0V15c0 4-3 7-7 7h-1c-3 0-4.6-1.4-6-3.6L3.3 13.6a1.6 1.6 0 012.6-1.8z" />
        </PadButton>
        <ShieldButton />
        <PadButton name="ult" label="Ult" className={`btn-ult ${ultsLeft > 0 ? '' : 'spent'}`}>
          <path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z" />
          {ultsLeft > 1 && <text x="12" y="15.5" className="ult-count">{ultsLeft}</text>}
        </PadButton>
      </div>
    </div>
  )
}

function press(e: ReactPointerEvent<HTMLElement>) {
  e.currentTarget.setPointerCapture(e.pointerId)
  e.currentTarget.classList.add('down')
}

function release(e: ReactPointerEvent<HTMLElement>) {
  e.currentTarget.classList.remove('down')
}

function PadButton({ name, label, className, children }: { name: TouchButton; label: string; className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`pad-btn ${className}`}
      aria-label={label}
      onPointerDown={(e) => {
        press(e)
        touchInput.pressed.add(name)
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
      <span>{label}</span>
    </button>
  )
}

function ShieldButton() {
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    release(e)
    touchInput.shield = false
  }
  return (
    <button
      type="button"
      className="pad-btn btn-shield"
      aria-label="Bouclier"
      onPointerDown={(e) => {
        press(e)
        touchInput.shield = true
      }}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 8.5a5 5 0 014-2" className="shine" />
      </svg>
      <span>Bouclier</span>
    </button>
  )
}
