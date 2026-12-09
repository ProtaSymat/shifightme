import type { Element } from '../../shared/rules'

export const ELEMENT_INFO: Record<Element, { label: string; color: number; ult: string; ultHelp: string }> = {
  pierre: {
    label: 'Pierre',
    color: 0x8d8d8d,
    ult: 'Séisme',
    ultHelp: "plonge vers le sol et libère une onde de choc autour de toi",
  },
  feuille: {
    label: 'Feuille',
    color: 0x42a5f5,
    ult: 'Tornade',
    ultHelp: 'lance une bourrasque qui traverse l’arène devant toi',
  },
  ciseaux: {
    label: 'Ciseaux',
    color: 0xe53935,
    ult: 'Coupe-vent',
    ultHelp: 'fonce en ligne droite et tranche tout sur ton passage',
  },
}
