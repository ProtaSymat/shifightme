import { useCountdown } from './hooks'
import { t } from '../../i18n'

export function FightClock({ deadlineAt }: { deadlineAt: number | null }) {
  const left = useCountdown(deadlineAt)
  if (left === null) return null
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <div className={`fight-clock ${left <= 30 ? 'urgent' : ''}`} aria-label={t('common.timeLeft', { time: text })}>
      {text}
    </div>
  )
}
