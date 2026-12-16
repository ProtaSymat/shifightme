import type { Element } from '../../shared/rules'
import { t } from './i18n'

export interface ElementInfo {
  readonly label: string
  readonly color: number
  readonly ult: string
  readonly ultHelp: string
  readonly special: string
  readonly specialHelp: string
}

function info(el: Element, color: number): ElementInfo {
  return {
    color,
    get label() {
      return t(`el.${el}`)
    },
    get ult() {
      return t(`ult.${el}`)
    },
    get ultHelp() {
      return t(`ultHelp.${el}`)
    },
    get special() {
      return t(`special.${el}`)
    },
    get specialHelp() {
      return t(`specialHelp.${el}`)
    },
  }
}

export const ELEMENT_INFO: Record<Element, ElementInfo> = {
  pierre: info('pierre', 0x8d8d8d),
  feuille: info('feuille', 0x42a5f5),
  ciseaux: info('ciseaux', 0xe53935),
}
