import { Fragment } from 'react'
import { t, type Key } from '.'

export function Rich({ k, params }: { k: Key; params?: Record<string, string | number> }) {
  const parts = t(k, params).split(/<b>(.*?)<\/b>/)
  return <>{parts.map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>))}</>
}
