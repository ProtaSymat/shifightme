import type { ReactNode } from 'react'
import type { BotLevel } from '../../../shared/rules'
import { Fit } from './Fit'
import { t } from '../i18n'
import './Classroom.css'

export function Classroom({ children }: { children: ReactNode }) {
  return (
    <div className="classroom">
      <div className="classroom-floor" aria-hidden />
      <Fit>{children}</Fit>
    </div>
  )
}

export function Chalkboard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="chalkboard">{children}</div>
      <div className="chalk-ledge" />
    </div>
  )
}

export type SeatKind = 'me' | 'host' | 'player' | 'bot-easy' | 'bot-hard' | 'free'

/** Chair colours for the other pupils, so each desk is easy to tell apart. */
export const CHAIR_COLORS = ['#ec4f8f', '#58b947', '#f28c28', '#8e5ad1', '#1fb5be', '#f7c948', '#d62828']
const ME_CHAIR = '#4f7ac7'

export function seatKindFor(p: { bot: BotLevel | boolean | null; isMe: boolean; isHost?: boolean } | null): SeatKind {
  if (!p) return 'free'
  if (p.bot) return p.bot === 'expert' ? 'bot-hard' : 'bot-easy'
  if (p.isMe) return p.isHost ? 'host' : 'me'
  return p.isHost ? 'host' : 'player'
}

function chairFill(kind: SeatKind, color: string | undefined) {
  if (kind === 'bot-easy') return '#9aa3ad'
  if (kind === 'bot-hard') return '#5c636b'
  return color ?? ME_CHAIR
}

/** The desk drawing: a chair behind a school desk, seen from the front. */
export function DeskArt({ kind, color, className = '' }: { kind: SeatKind; color?: string; className?: string }) {
  if (kind === 'free') {
    return (
      <svg className={`desk-art ${className}`} viewBox="0 0 260 170" aria-hidden>
        <path d="M88 8 h84 v52 h-84z" fill="none" stroke="#7a4a24" strokeWidth="4" strokeDasharray="8 6" />
        <text x="130" y="48" textAnchor="middle" fontFamily="Chewy, cursive" fontSize="38" fill="#7a4a24">
          ?
        </text>
        <path d="M18 62 L242 62 L226 92 L34 92 Z" fill="#dcb98a" stroke="#2b2b2b" strokeWidth="4" strokeLinejoin="round" />
        <path d="M34 92 h192 v14 h-192z" fill="#c49a6c" stroke="#2b2b2b" strokeWidth="4" />
        <path d="M46 106 v58 M214 106 v58" stroke="#8a8a8a" strokeWidth="8" strokeLinecap="round" />
      </svg>
    )
  }
  const bot = kind === 'bot-easy' || kind === 'bot-hard'
  return (
    <svg className={`desk-art ${className}`} viewBox="0 0 260 170" aria-hidden>
      <path d="M88 8 C88 8 116 16 131 16 C144 16 172 8 172 8 L172 60 L88 60 Z" fill={chairFill(kind, color)} stroke="#2b2b2b" strokeWidth="4" />
      {kind === 'bot-hard' && <circle cx="130" cy="34" r="7" fill="#cc1a45" stroke="#2b2b2b" strokeWidth="3" />}
      <path d="M18 62 L242 62 L226 92 L34 92 Z" fill="#c88f55" stroke="#2b2b2b" strokeWidth="4" strokeLinejoin="round" />
      {!bot && <path d="M84 70 l52 -4 4 16 -52 4z" fill="#fdfbf4" stroke="#2b2b2b" strokeWidth="3" />}
      {!bot && <path d="M150 76 h54 l10 4 -10 4 h-54z" fill="#f7c948" stroke="#2b2b2b" strokeWidth="3" />}
      <path d="M34 92 h192 v14 h-192z" fill="#a86d3c" stroke="#2b2b2b" strokeWidth="4" />
      <path d="M46 106 v58 M214 106 v58" stroke="#5c5c5c" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function seatChip(kind: SeatKind): string {
  switch (kind) {
    case 'host':
      return t('seat.host')
    case 'bot-easy':
      return t('seat.botEasy')
    case 'bot-hard':
      return t('seat.botHard')
    case 'free':
      return t('seat.free')
    default:
      return t('seat.joined')
  }
}

interface DeskProps {
  kind: SeatKind
  name: string
  color?: string
  className?: string
  children?: ReactNode
}

/** A pupil's seat: status chip on top, desk drawing, name plate on the desk. */
export function SchoolDesk({ kind, name, color, className = '', children }: DeskProps) {
  return (
    <div className={`school-desk seat-${kind} ${className}`}>
      <span className="seat-chip">{seatChip(kind)}</span>
      <div className="seat-desk">
        <DeskArt kind={kind} color={color} />
        <span className="seat-name">{name}</span>
      </div>
      {children}
    </div>
  )
}

export function BotIcon({ level, size = 48 }: { level: BotLevel; size?: number }) {
  if (level === 'expert') {
    return (
      <svg aria-hidden width={size} height={size} viewBox="0 0 48 48" className="bot-icon">
        <path d="M24 4 v8" stroke="#f3f3ea" strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="5" r="3.5" fill="#cc1a45" stroke="#f3f3ea" strokeWidth="2" />
        <rect x="7" y="12" width="34" height="28" rx="7" fill="#9aa3ad" stroke="#f3f3ea" strokeWidth="3" />
        <path d="M13 20 l9 4 M35 20 l-9 4" stroke="#1b1530" strokeWidth="3" strokeLinecap="round" />
        <circle cx="18" cy="27" r="3.5" fill="#cc1a45" />
        <circle cx="30" cy="27" r="3.5" fill="#cc1a45" />
        <path d="M17 34 h14" stroke="#1b1530" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 48 48" className="bot-icon">
      <path d="M24 4 v8" stroke="#2b2b2b" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="5" r="3" fill="#9aa3ad" stroke="#2b2b2b" strokeWidth="2" />
      <rect x="7" y="12" width="34" height="28" rx="7" fill="#c9cfd6" stroke="#2b2b2b" strokeWidth="3" />
      <circle cx="18" cy="25" r="4" fill="#2b2b2b" />
      <circle cx="30" cy="25" r="4" fill="#2b2b2b" />
      <path d="M18 33 q6 4 12 0" fill="none" stroke="#2b2b2b" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** "Play against a bot" card: light for beginner, dark for expert. */
export function BotCard({ level, title, short, hint, onClick, compact = false }: { level: BotLevel; title: string; short?: string; hint?: string; onClick: () => void; compact?: boolean }) {
  return (
    <button type="button" className={`bot-card bot-card-${level} ${compact ? 'compact' : ''}`} onClick={onClick}>
      <BotIcon level={level} size={compact ? 30 : 48} />
      <span className="bot-card-text">
        <span className="bot-card-title">
          <span className={short ? 'bot-card-long' : ''}>{title}</span>
          {short && <span className="bot-card-short">{short}</span>}
        </span>
        {hint && <span className="bot-card-hint">{hint}</span>}
      </span>
    </button>
  )
}
