import type { Element } from '../../shared/rules'

export const ELEMENT_INFO: Record<Element, { label: string; color: number; ult: string; ultHelp: string; special: string; specialHelp: string }> = {
  pierre: {
    label: 'Pierre',
    color: 0x8d8d8d,
    ult: 'Séisme',
    ultHelp: 'onde de choc autour de toi',
    special: 'Cailloux',
    specialHelp: 'maintiens : gros rocher',
  },
  feuille: {
    label: 'Feuille',
    color: 0x42a5f5,
    ult: 'Tornade',
    ultHelp: 'bourrasque droit devant',
    special: 'Avion en papier',
    specialHelp: 'plane, la pointe blesse',
  },
  ciseaux: {
    label: 'Ciseaux',
    color: 0xe53935,
    ult: 'Coupe-vent',
    ultHelp: 'ruée qui tranche tout',
    special: 'Piège',
    specialHelp: 'pince au sol, 2 max',
  },
}
