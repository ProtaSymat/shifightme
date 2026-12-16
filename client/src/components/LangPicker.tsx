import { useEffect, useRef, useState } from 'react'
import { LANGS, setLang, t, useLang, type Lang } from '../i18n'
import './LangPicker.css'

function Flag({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <svg viewBox="15 0 30 30" aria-hidden>
        <rect x="0" y="0" width="60" height="30" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="2" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
      </svg>
    )
  }
  if (lang === 'fr') {
    return (
      <svg viewBox="0 0 30 30" aria-hidden>
        <rect x="0" width="10" height="30" fill="#0055a4" />
        <rect x="10" width="10" height="30" fill="#fff" />
        <rect x="20" width="10" height="30" fill="#ef4135" />
      </svg>
    )
  }
  if (lang === 'de') {
    return (
      <svg viewBox="0 0 30 30" aria-hidden>
        <rect y="0" width="30" height="10" fill="#000" />
        <rect y="10" width="30" height="10" fill="#dd0000" />
        <rect y="20" width="30" height="10" fill="#ffce00" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 30 30" aria-hidden>
      <rect y="0" width="30" height="30" fill="#aa151b" />
      <rect y="7.5" width="30" height="15" fill="#f1bf00" />
    </svg>
  )
}

const NAMES: Record<Lang, string> = { fr: 'Français', en: 'English', de: 'Deutsch', es: 'Español' }

export function LangPicker() {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div ref={ref} className={`lang-picker ${open ? 'open' : ''}`}>
      {open &&
        LANGS.filter((l) => l !== lang).map((l) => (
          <button
            key={l}
            className="lang-flag lang-option"
            onClick={() => {
              setLang(l)
              setOpen(false)
            }}
            aria-label={NAMES[l]}
            title={NAMES[l]}
          >
            <Flag lang={l} />
          </button>
        ))}
      <button className="lang-flag lang-current" onClick={() => setOpen(!open)} aria-label={t('common.language')} title={NAMES[lang]} aria-expanded={open}>
        <Flag lang={lang} />
      </button>
    </div>
  )
}
