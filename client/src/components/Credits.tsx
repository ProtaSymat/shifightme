import { useEffect, useRef, useState } from 'react'
import './Credits.css'
import { t } from '../i18n'

const SITE = 'mathysgirault.fr'

/** Round "?" button at the bottom of the corner stack; shows the credit link beside it. */
export function Credits() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className={`credits ${open ? 'open' : ''}`}>
      <button className="credits-btn" onClick={() => setOpen((o) => !o)} aria-label={t('common.credits')} aria-expanded={open} title={t('common.credits')}>
        ?
      </button>
      <span className="credits-tip" role="note">
        {t('common.creditBy')}{' '}
        <a href={`https://${SITE}`} target="_blank" rel="noopener noreferrer">
          {SITE}
        </a>
      </span>
    </div>
  )
}
