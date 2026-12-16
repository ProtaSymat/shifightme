import { describe, expect, it } from 'vitest'
import { isNameAllowed } from './names'

const LIST = ['interdit']

describe('pseudos', () => {
  it('refuse Bot seul ou suivi de quelque chose, même déguisé', () => {
    for (const name of ['Bot', 'bot', 'BOT', 'Bot Expert', 'Botte', 'B0t', 'b.o.t', 'B o t 2', 'Bött']) expect(isNameAllowed(name, LIST)).toBe(false)
  })

  it('accepte les pseudos ordinaires', () => {
    for (const name of ['Mathys', 'Robot', 'Alice', 'Léa', 'Abbott', '']) expect(isNameAllowed(name, LIST)).toBe(true)
  })

  it('repère un mot interdit malgré les déguisements', () => {
    for (const name of ['interdit', 'INTERDIT', 'xXinterditXx', 'int3rd1t', 'in.ter.dit', 'iinnterrdiit', 'întérdît', 'In ter dit 99']) {
      expect(isNameAllowed(name, LIST)).toBe(false)
    }
  })
})
