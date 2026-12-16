import { useSyncExternalStore } from 'react'
import { fr, type Dict, type Key } from './fr'
import { en } from './en'
import { de } from './de'
import { es } from './es'

export type Lang = 'fr' | 'en' | 'de' | 'es'
export const LANGS: Lang[] = ['fr', 'en', 'de', 'es']
export type { Key }

const DICTS: Record<Lang, Dict> = { fr, en, de, es }
const STORE_KEY = 'shifightme:lang'

function detect(): Lang {
  const saved = localStorage.getItem(STORE_KEY)
  if (saved && LANGS.includes(saved as Lang)) return saved as Lang
  const nav = navigator.language.slice(0, 2)
  return LANGS.includes(nav as Lang) ? (nav as Lang) : 'fr'
}

let current: Lang = detect()
document.documentElement.lang = current
const listeners = new Set<() => void>()

export function getLang(): Lang {
  return current
}

export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  localStorage.setItem(STORE_KEY, lang)
  document.documentElement.lang = lang
  listeners.forEach((fn) => fn())
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => current,
  )
}

export function t(key: Key, params?: Record<string, string | number>): string {
  let text: string = DICTS[current][key] ?? fr[key]
  if (params) for (const [k, v] of Object.entries(params)) text = text.split(`{${k}}`).join(String(v))
  return text
}

export function labelMap<K extends string>(ids: readonly K[], key: (id: K) => Key): Record<K, string> {
  const out = {} as Record<K, string>
  for (const id of ids) Object.defineProperty(out, id, { get: () => t(key(id)), enumerable: true })
  return out
}

const SERVER_TEXT: Record<string, Key> = {
  "Ce n'est pas le moment de choisir.": 'err.notNowChoose',
  "Ce n'est pas le moment.": 'err.notNow',
  "Le tournoi n'est pas fini.": 'err.notOver',
  "Plus d'ult disponible.": 'err.noUlt',
  "Seul l'organisateur choisit le décor.": 'err.hostMap',
  'Seul l’organisateur choisit le décor.': 'err.hostMap',
  "Seul l'organisateur peut changer la taille.": 'err.hostSize',
  "Seul l'organisateur peut inviter un bot.": 'err.hostBot',
  "Seul l'organisateur peut lancer le tournoi.": 'err.hostStart',
  "Seul l'organisateur peut relancer.": 'err.hostReset',
  "Seul l'organisateur peut retirer quelqu'un.": 'err.hostKick',
  'Ce match n’est pas en cours.': 'err.matchNotPlaying',
  'C’est ton match.': 'err.ownMatch',
  'Décor inconnu.': 'err.badMap',
  'Joueur inconnu.': 'err.badPlayer',
  'La room doit attendre un joueur.': 'err.roomBusy',
  'La room est pleine.': 'err.roomFull',
  'Le décor est choisi par l’organisateur du tournoi.': 'err.tMap',
  'Le tournoi a déjà commencé.': 'err.tStarted',
  'Le tournoi est complet.': 'err.tFull',
  'On ne peut retirer quelqu’un qu’avant le début.': 'err.kickLate',
  'Pas dans un tournoi.': 'err.noTournament',
  'Pas dans une room.': 'err.noRoom',
  'Pas dans une salle.': 'err.noRoom',
  'Pas de combat en cours.': 'err.noFight',
  'Room introuvable.': 'err.roomNotFound',
  'Session inconnue pour ce tournoi.': 'err.sessionT',
  'Session inconnue pour cette room.': 'err.sessionRoom',
  'Trop tard !': 'err.tooLate',
  'Tu as déjà choisi pour cette manche.': 'err.alreadyChose',
  'Tu as un match à jouer !': 'err.youPlay',
  'Ult déjà au maximum.': 'err.ultMax',
  'Un bot arrive déjà !': 'err.botComing',
  'Utilise « Sortir » pour quitter.': 'err.useLeave',
  'Élément invalide.': 'err.badElement',
  'Ce pseudo n’est pas autorisé.': 'err.badName',
  'Aucune salle ouverte pour l’instant.': 'err.noOpenRoom',
}

export function tServer(text: string): string {
  const key = SERVER_TEXT[text]
  if (key) return t(key)
  const min = /^Il faut au moins (\d+) joueurs\.$/.exec(text)
  if (min) return t('err.minPlayers', { n: min[1] })
  const size = /^Taille possible : de (\d+) à (\d+)\.$/.exec(text)
  if (size) return t('err.size', { min: size[1], max: size[2] })
  return text
}
