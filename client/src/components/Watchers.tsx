import './Watchers.css'
import { t } from '../i18n'

export function Watchers({ names, className = '' }: { names: string[]; className?: string }) {
  if (names.length === 0) return null
  const label = t('common.watchedBy', { names: names.join(', ') })
  return (
    <span className={`watchers ${className}`} title={label} aria-label={label}>
      <svg viewBox="0 0 24 14" width="18" height="11" aria-hidden>
        <path d="M1 7 C5 1, 19 1, 23 7 C19 13, 5 13, 1 7 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="12" cy="7" r="3" fill="currentColor" />
      </svg>
      {names.length}
    </span>
  )
}
