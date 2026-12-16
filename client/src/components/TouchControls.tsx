import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { resetTouchInput, touchInput, type TouchButton } from '../game/touchInput'
import './TouchControls.css'
import { t } from '../i18n'

const TRAVEL = 40

export function TouchControls({ ultsLeft }: { ultsLeft: number }) {
  const zoneRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    resetTouchInput()
    document.body.classList.add('touch-fight')
    const zone = zoneRef.current!
    const base = baseRef.current!
    const knob = knobRef.current!
    let stick: { id: number | string; ox: number; oy: number } | null = null

    const show = (fx: number, fy: number) => {
      const s = stick!
      const rect = zone.getBoundingClientRect()
      const margin = TRAVEL + 12
      const bx = Math.min(rect.width - margin, Math.max(margin, s.ox - rect.left))
      const by = Math.min(rect.height - margin, Math.max(margin, s.oy - rect.top))
      base.style.left = `${bx}px`
      base.style.top = `${by}px`
      base.classList.add('active')
      knob.style.transform = `translate(${fx - s.ox}px, ${fy - s.oy}px)`
    }

    const move = (id: number | string, x: number, y: number) => {
      if (!stick || stick.id !== id) return
      let dx = x - stick.ox
      let dy = y - stick.oy
      const len = Math.hypot(dx, dy)
      if (len > TRAVEL) {
        stick.ox += (dx / len) * (len - TRAVEL)
        stick.oy += (dy / len) * (len - TRAVEL)
        dx = x - stick.ox
        dy = y - stick.oy
      }
      touchInput.x = dx / TRAVEL
      touchInput.y = dy / TRAVEL
      show(x, y)
    }

    const start = (id: number | string, x: number, y: number) => {
      stick = { id, ox: x, oy: y }
      touchInput.x = 0
      touchInput.y = 0
      show(x, y)
    }

    const end = (id?: number | string) => {
      if (!stick || (id !== undefined && stick.id !== id)) return
      stick = null
      touchInput.x = 0
      touchInput.y = 0
      knob.style.transform = ''
      base.style.left = ''
      base.style.top = ''
      base.classList.remove('active')
    }

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault()
      const t = e.changedTouches[0]
      if (t) start(t.identifier, t.clientX, t.clientY)
    }
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault()
      for (const t of Array.from(e.changedTouches)) move(t.identifier, t.clientX, t.clientY)
    }
    const onTouchEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) end(t.identifier)
      if (e.touches.length === 0) end()
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      zone.setPointerCapture(e.pointerId)
      start('mouse', e.clientX, e.clientY)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') move('mouse', e.clientX, e.clientY)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') end('mouse')
    }
    const onHidden = () => end()

    zone.addEventListener('touchstart', onTouchStart, { passive: false })
    zone.addEventListener('touchmove', onTouchMove, { passive: false })
    zone.addEventListener('touchend', onTouchEnd)
    zone.addEventListener('touchcancel', onTouchEnd)
    zone.addEventListener('pointerdown', onPointerDown)
    zone.addEventListener('pointermove', onPointerMove)
    zone.addEventListener('pointerup', onPointerUp)
    zone.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('blur', onHidden)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      zone.removeEventListener('touchstart', onTouchStart)
      zone.removeEventListener('touchmove', onTouchMove)
      zone.removeEventListener('touchend', onTouchEnd)
      zone.removeEventListener('touchcancel', onTouchEnd)
      zone.removeEventListener('pointerdown', onPointerDown)
      zone.removeEventListener('pointermove', onPointerMove)
      zone.removeEventListener('pointerup', onPointerUp)
      zone.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('blur', onHidden)
      document.removeEventListener('visibilitychange', onHidden)
      resetTouchInput()
      document.body.classList.remove('touch-fight')
    }
  }, [])

  return (
    <div className="touch-controls" onContextMenu={(e) => e.preventDefault()}>
      <div ref={zoneRef} className="stick-zone">
        <div ref={baseRef} className="stick-base">
          <div ref={knobRef} className="stick-knob" />
        </div>
      </div>

      <div className="touch-buttons">
        <PadButton name="attack" label={t('touch.attack')} className="btn-attack">
          <path d="M12 2l2.4 5.6L20 5l-2.2 5.8L23 13l-5.6 1.6L19 21l-5.4-3.2L12 23l-1.6-5.2L5 21l1.6-6.4L1 13l5.2-2.2L4 5l5.6 2.6z" />
        </PadButton>
        <PadButton name="jump" label={t('touch.jump')} className="btn-jump">
          <path d="M12 4l8 8h-5v8H9v-8H4z" />
        </PadButton>
        <PadButton name="grab" label={t('touch.grab')} className="btn-grab">
          <path d="M7 11V5.5a1.5 1.5 0 013 0V10h.5V3.5a1.5 1.5 0 013 0V10h.5V4.5a1.5 1.5 0 013 0V11h.5V7.5a1.5 1.5 0 013 0V15c0 4-3 7-7 7h-1c-3 0-4.6-1.4-6-3.6L3.3 13.6a1.6 1.6 0 012.6-1.8z" />
        </PadButton>
        <ShieldButton />
        <SpecialButton />
        <PadButton name="ult" label={t('touch.ult')} className={`btn-ult ${ultsLeft > 0 ? '' : 'spent'}`}>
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
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    release(e)
    if (name === 'attack') touchInput.attack = false
  }
  return (
    <button
      type="button"
      className={`pad-btn ${className}`}
      aria-label={label}
      onPointerDown={(e) => {
        press(e)
        touchInput.pressed.add(name)
        if (name === 'attack') touchInput.attack = true
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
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
      aria-label={t('touch.shield')}
      onPointerDown={(e) => {
        press(e)
        touchInput.shield = true
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 8.5a5 5 0 014-2" className="shine" />
      </svg>
      <span>{t('touch.shield')}</span>
    </button>
  )
}

function SpecialButton() {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let frame = 0
    let last = -1
    const tick = () => {
      const g = Math.round(touchInput.specialGauge * 100) / 100
      if (g !== last && ref.current) {
        last = g
        ref.current.style.setProperty('--cd', String(g))
        ref.current.classList.toggle('cooling', g < 1)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    release(e)
    touchInput.special = false
  }
  return (
    <button
      ref={ref}
      type="button"
      className="pad-btn btn-special"
      aria-label={t('touch.special')}
      onPointerDown={(e) => {
        press(e)
        touchInput.special = true
        touchInput.pressed.add('special')
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M13 2L4 14h6l-1 8 9-12h-6z" />
      </svg>
      <span>{t('touch.special')}</span>
    </button>
  )
}
