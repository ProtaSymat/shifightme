import type { Element } from '../../../../../shared/rules'
import { ELEMENT_INFO } from '../../../elements'
import { FRAME_URLS } from './handArt'
import './rps.css'

export function HandIcon({ element, label, mirrored }: { element: Element; label?: boolean; mirrored?: boolean }) {
  return (
    <span className={`rps-hand-crop ${mirrored ? 'mirrored' : ''}`}>
      <img src={FRAME_URLS[element]} alt={label ? ELEMENT_INFO[element].label : ''} draggable={false} />
    </span>
  )
}
