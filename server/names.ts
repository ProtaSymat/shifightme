import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LOOKALIKE: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '3': 'e',
  '€': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  $: 's',
  '7': 't',
  '+': 't',
  '8': 'b',
  '9': 'g',
  '6': 'g',
  '2': 'z',
  y: 'i',
  а: 'a',
  е: 'e',
  о: 'o',
  і: 'i',
  с: 'c',
  р: 'p',
  х: 'x',
  к: 'k',
  н: 'h',
  т: 't',
  в: 'b',
  м: 'm',
}

function letters(text: string): string {
  return [...text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()]
    .map((c) => LOOKALIKE[c] ?? c)
    .join('')
    .replace(/[^a-z]/g, '')
}

export function nameForms(text: string): string[] {
  const raw = letters(text)
  return [raw, raw.replace(/(.)\1+/g, '$1')]
}

const LIST_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'banned-names.txt')

function loadBanned(): string[] {
  const fromFile = existsSync(LIST_FILE) ? readFileSync(LIST_FILE, 'utf8').split(/\r?\n/) : []
  const fromEnv = (process.env.BANNED_NAMES ?? '').split(',')
  const words = new Set<string>()
  for (const line of [...fromFile, ...fromEnv]) for (const form of nameForms(line.trim())) if (form.length >= 3) words.add(form)
  return [...words]
}

const BANNED = loadBanned()

export function isNameAllowed(name: string, banned: readonly string[] = BANNED): boolean {
  const forms = nameForms(name)
  if (forms.some((f) => f.startsWith('bot'))) return false
  return !forms.some((f) => banned.some((word) => f.includes(word)))
}

export const NAME_REFUSED = 'Ce pseudo n’est pas autorisé.'
