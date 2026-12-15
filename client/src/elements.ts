import type { Element } from '../../shared/rules'

export const ELEMENT_INFO: Record<Element, { label: string; color: number; ult: string; ultHelp: string; special: string; specialHelp: string }> = {
  pierre: {
    label: 'Pierre',
    color: 0x8d8d8d,
    ult: 'Séisme',
    ultHelp: "plonge vers le sol et libère une onde de choc autour de toi",
    special: 'Lance-cailloux',
    specialHelp: 'Appuie pour jeter des petits cailloux, maintiens pour lancer un gros rocher en cloche',
  },
  feuille: {
    label: 'Feuille',
    color: 0x42a5f5,
    ult: 'Tornade',
    ultHelp: 'lance une bourrasque qui traverse l’arène devant toi',
    special: 'Avion en papier',
    specialHelp: 'Plie-toi en avion pour planer un peu : la pointe blesse (↑ ↓ pour piloter)',
  },
  ciseaux: {
    label: 'Ciseaux',
    color: 0xe53935,
    ult: 'Coupe-vent',
    ultHelp: 'fonce en ligne droite et tranche tout sur ton passage',
    special: 'Piège à ciseaux',
    specialHelp: 'Pose un piège au sol (2 max) qui bloque et pince l’adversaire',
  },
}
