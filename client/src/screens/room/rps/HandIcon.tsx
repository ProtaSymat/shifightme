import type { Element } from '../../../../../shared/rules'
import { ELEMENT_INFO } from '../../../elements'
import { frameUrl } from './handArt'
import './rps.css'

export function HandIcon({ element, label, mirrored }: { element: Element; label?: boolean; mirrored?: boolean }) {
  return (
    <span className={`rps-hand-crop ${mirrored ? 'mirrored' : ''}`}>
      <img src={frameUrl('humain', element)} alt={label ? ELEMENT_INFO[element].label : ''} draggable={false} />
    </span>
  )
}
