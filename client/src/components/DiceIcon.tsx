export function DiceIcon({ className = '', ink = '#2b2b2b', fill = '#ffffff', size = 30 }: { className?: string; ink?: string; fill?: string; size?: number }) {
  return (
    <svg className={className} aria-hidden width={size} height={size} viewBox="0 0 46 46">
      <rect x="4" y="4" width="38" height="38" rx="8" fill={fill} stroke={ink} strokeWidth="4" />
      <circle cx="14" cy="14" r="4" fill={ink} />
      <circle cx="23" cy="23" r="4" fill={ink} />
      <circle cx="32" cy="32" r="4" fill={ink} />
    </svg>
  )
}
