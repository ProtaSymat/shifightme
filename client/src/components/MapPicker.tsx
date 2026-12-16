import { useEffect, useState } from 'react'
import { FLOATING, FLOATING_HEIGHT, STAGE, STAGE_TOP, WORLD } from '../../../shared/arena'
import { MAPS, type MapChoice, type MapId } from '../../../shared/rules'
import { MAP_LABEL, drawMapBackdrop } from '../art/backdrops'
import './MapPicker.css'
import { t } from '../i18n'

interface Props {
  value: MapChoice
  editable: boolean
  onChange: (map: MapChoice) => void
  compact?: boolean
}

const CROP = { x: 260, y: 120, width: 1680, height: 945 }
const THUMB = { width: 240, height: 135 }
const thumbs = new Map<MapId, string>()

function thumbnail(map: MapId): string {
  const cached = thumbs.get(map)
  if (cached) return cached
  const full = drawMapBackdrop(map, WORLD.width, WORLD.height, STAGE_TOP)
  const ctx = full.getContext('2d')!
  ctx.fillStyle = '#3a3a3a'
  const bar = (x: number, y: number, w: number, h: number) => {
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2)
    ctx.fill()
  }
  bar(STAGE.x, STAGE.y, STAGE.width, STAGE.height)
  for (const p of FLOATING) bar(p.x, p.y, p.width, FLOATING_HEIGHT * 1.6)
  const out = document.createElement('canvas')
  out.width = THUMB.width
  out.height = THUMB.height
  const o = out.getContext('2d')!
  o.imageSmoothingQuality = 'high'
  o.drawImage(full, CROP.x, CROP.y, CROP.width, CROP.height, 0, 0, THUMB.width, THUMB.height)
  const url = out.toDataURL('image/jpeg', 0.82)
  thumbs.set(map, url)
  return url
}

export function MapPicker({ value, editable, onChange, compact = false }: Props) {
  const [ready, setReady] = useState(() => MAPS.every((m) => thumbs.has(m)))

  useEffect(() => {
    if (ready) return
    let cancelled = false
    const queue = [...MAPS]
    const next = () => {
      if (cancelled) return
      const map = queue.shift()
      if (!map) return setReady(true)
      thumbnail(map)
      setTimeout(next, 0)
    }
    document.fonts.ready.then(() => setTimeout(next, 0))
    return () => {
      cancelled = true
    }
  }, [ready])

  return (
    <div className={`map-picker ${editable ? '' : 'locked'} ${compact ? 'compact' : ''}`}>
      <span className="map-picker-title">{editable ? t('map.pick') : t('map.byHost')}</span>
      <div className="map-options">
        {MAPS.map((map) => (
          <button
            key={map}
            className={`map-option ${value === map ? 'selected' : ''}`}
            disabled={!editable}
            onClick={() => onChange(map)}
            aria-pressed={value === map}
          >
            {ready ? <img src={thumbs.get(map)} alt="" /> : <span className="map-thumb-wait" />}
            <span className="map-name">{MAP_LABEL[map]}</span>
          </button>
        ))}
        <button
          className={`map-option map-random ${value === 'random' ? 'selected' : ''}`}
          disabled={!editable}
          onClick={() => onChange('random')}
          aria-pressed={value === 'random'}
          title={t('map.randomHelp')}
        >
          <span className="map-dice" aria-hidden>
            <Dice />
          </span>
          <span className="map-name">{t('map.random')}</span>
        </button>
      </div>
    </div>
  )
}

function Dice() {
  const dots: [number, number][] = [
    [14, 14],
    [34, 14],
    [24, 24],
    [14, 34],
    [34, 34],
  ]
  return (
    <svg viewBox="0 0 48 48" width="48" height="48">
      <rect x="3" y="3" width="42" height="42" rx="9" fill="#fff" stroke="#2b2b2b" strokeWidth="3" />
      {dots.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4.2" fill="#2b2b2b" />
      ))}
    </svg>
  )
}
