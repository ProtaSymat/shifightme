import { describe, expect, it } from 'vitest'
import { STAGE, STAGE_TOP } from '../shared/arena'
import { FIGHTER_STATS, STRONG, StaleMoves, hitstunMs, influence, ledgeEdge, ledgeHang, ledgeInReach, predictKo, strongBox, strongLaunch, strongSpec } from '../shared/fighters'
import { ELEMENTS } from '../shared/rules'

describe('équilibrage', () => {
  it('tous les persos ont la même zone de coups et la même portée', () => {
    const shapes = ELEMENTS.map((e) => {
      const s = FIGHTER_STATS[e]
      return [s.width, s.height, s.attack.range, s.weight, s.runSpeed, s.airJumps]
    })
    for (const shape of shapes) expect(shape).toEqual(shapes[0])
  })

  it('le coup fort chargé frappe plus fort que le coup simple', () => {
    for (const e of ELEMENTS) {
      const base = FIGHTER_STATS[e].attack
      expect(strongSpec(e, 0).damage).toBeGreaterThan(base.damage * 1.5)
      expect(strongSpec(e, 1).damage).toBeGreaterThan(strongSpec(e, 0).damage)
      expect(strongSpec(e, 1).power).toBeGreaterThan(base.power * 1.9)
    }
  })
})

describe('coup fort', () => {
  it('existe vers le côté, le haut et le bas avec la bonne direction', () => {
    expect(strongSpec('pierre', 1, 'up').dirY).toBeLessThan(-0.9)
    expect(strongSpec('pierre', 1, 'side').dirX).toBe(1)
    expect(Math.abs(strongSpec('pierre', 1, 'down').dirY)).toBeLessThan(0.5)
    const up = strongBox('pierre', 0, 0, 1, 'up')
    const down = strongBox('pierre', 0, 0, 1, 'down')
    expect(up.y + up.height).toBeLessThan(FIGHTER_STATS.pierre.height / 2)
    expect(down.x).toBeLessThan(0)
    expect(down.x + down.width).toBeGreaterThan(0)
  })

  it('éjecte d’office au-delà de 150 %', () => {
    expect(strongLaunch(800, STRONG.ejectAt - 1)).toBe(800)
    expect(strongLaunch(800, STRONG.ejectAt)).toBe(STRONG.ejectSpeed)
    for (const dir of ['side', 'up', 'down'] as const) {
      const s = strongSpec('pierre', 0, dir)
      const len = Math.hypot(s.dirX, s.dirY)
      expect(predictKo('pierre', STAGE.x, STAGE_TOP - 40, (s.dirX / len) * STRONG.ejectSpeed, (s.dirY / len) * STRONG.ejectSpeed, hitstunMs(STRONG.ejectSpeed))).toBe(true)
    }
  })
})

describe('usure des coups', () => {
  it('répéter le même coup réduit ses dégâts, varier les coups non', () => {
    const stale = new StaleMoves()
    expect(stale.use('side')).toBe(1)
    expect(stale.use('side')).toBeCloseTo(0.91)
    expect(stale.use('up')).toBe(1)
    for (let i = 0; i < 6; i++) stale.use('side')
    expect(stale.factor('side')).toBeGreaterThanOrEqual(0.5)
    expect(stale.factor('side')).toBeLessThan(0.6)
    for (let i = 0; i < 8; i++) stale.use('down')
    expect(stale.factor('side')).toBe(1)
  })
})

describe('influence de trajectoire', () => {
  it('dévie un peu la trajectoire sans changer la vitesse', () => {
    const out = influence(1000, 0, 0, -1)
    expect(Math.hypot(out.vx, out.vy)).toBeCloseTo(1000)
    expect(out.vy).toBeLessThan(0)
    expect(Math.atan2(-out.vy, out.vx)).toBeCloseTo(0.3)
    expect(influence(1000, 0, 1, 0)).toEqual({ vx: 1000, vy: 0 })
    expect(influence(1000, 0, 0, 0)).toEqual({ vx: 1000, vy: 0 })
  })
})

describe('rebord', () => {
  it('attrape le bord en tombant à côté, pas en montant vite ni loin', () => {
    const h = FIGHTER_STATS.pierre.height
    const left = ledgeEdge(-1)
    expect(ledgeInReach('pierre', left - 30, STAGE_TOP + h / 2 - 10, 200)).toBe(-1)
    expect(ledgeInReach('pierre', ledgeEdge(1) + 30, STAGE_TOP + h / 2 - 10, 200)).toBe(1)
    expect(ledgeInReach('pierre', left - 30, STAGE_TOP + h / 2 - 10, -500)).toBeNull()
    expect(ledgeInReach('pierre', left - 200, STAGE_TOP + h / 2, 200)).toBeNull()
    expect(ledgeInReach('pierre', STAGE.x, STAGE_TOP - h / 2, 200)).toBeNull()
    const hang = ledgeHang('pierre', -1)
    expect(hang.x).toBeLessThan(left)
  })
})

describe('prédiction du KO', () => {
  it('un gros coup vers le haut à 300 % sort de l’écran, un petit coup non', () => {
    expect(predictKo('feuille', STAGE.x, STAGE_TOP - 40, 300, -2600, 900)).toBe(true)
    expect(predictKo('pierre', STAGE.x, STAGE_TOP - 40, 200, -300, 200)).toBe(false)
  })
})
