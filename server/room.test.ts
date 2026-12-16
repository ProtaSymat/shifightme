import { describe, expect, it } from 'vitest'
import { BASE_ULTS, BONUS_ULTS, FIGHT_COUNTDOWN_MS, FIGHT_STOCKS, MEDKIT, STAR, TOURNAMENT, MAPS, resolveRps, type BotLevel, type MapChoice } from '../shared/rules'
import { Room, type RoomHooks } from './room'

function setup() {
  const timers: Array<() => void> = []
  let time = 10_000
  const hooks: RoomHooks = {
    onChange: () => {},
    schedule: (fn) => {
      timers.push(fn)
      return () => {
        const i = timers.indexOf(fn)
        if (i !== -1) timers.splice(i, 1)
      }
    },
    now: () => time,
  }
  const room = new Room('TEST', hooks)
  const flush = () => timers.splice(0).forEach((fn) => fn())
  const advance = (ms: number) => (time += ms)
  return { room, flush, advance }
}

function startedRoom() {
  const ctx = setup()
  ctx.room.addPlayer('Alice')
  ctx.room.addPlayer('Bob')
  return ctx
}

describe('resolveRps', () => {
  it('applique les règles du chifoumi', () => {
    expect(resolveRps('pierre', 'ciseaux')).toBe(0)
    expect(resolveRps('ciseaux', 'feuille')).toBe(0)
    expect(resolveRps('feuille', 'pierre')).toBe(0)
    expect(resolveRps('ciseaux', 'pierre')).toBe(1)
    expect(resolveRps('feuille', 'feuille')).toBeNull()
  })
})

describe('Room', () => {
  it('attend le deuxième joueur puis lance le chifoumi', () => {
    const { room } = setup()
    room.addPlayer('Alice')
    expect(room.toState().phase).toBe('waiting')
    room.addPlayer('Bob')
    expect(room.toState().phase).toBe('rps')
    expect(room.addPlayer('Charlie').ok).toBe(false)
  })

  it('laisse l’organisateur choisir le décor, tiré au sort au début du combat si dé', () => {
    const { room, flush } = startedRoom()
    expect(room.toState().mapChoice).toBe('montagnes')
    expect(room.setMap(1, 'mer').ok).toBe(false)
    expect(room.setMap(0, 'nimporte' as MapChoice).ok).toBe(false)
    expect(room.setMap(0, 'random').ok).toBe(true)
    for (let i = 0; i < 2; i++) {
      room.choose(0, 'feuille')
      room.choose(1, 'pierre')
      flush()
    }
    expect(MAPS).toContain(room.toState().fight?.map)

    const other = startedRoom()
    other.room.setMap(0, 'dessin')
    for (let i = 0; i < 2; i++) {
      other.room.choose(0, 'feuille')
      other.room.choose(1, 'pierre')
      other.flush()
    }
    expect(other.room.toState().fight?.map).toBe('dessin')
  })

  it("ne révèle pas le choix de l'adversaire avant la fin de la manche", () => {
    const { room } = startedRoom()
    room.choose(0, 'pierre')
    const json = JSON.stringify(room.toState())
    expect(json).not.toContain('pierre')
    expect(room.toState().players[0].hasChosen).toBe(true)
  })

  it('refuse un deuxième choix dans la même manche', () => {
    const { room } = startedRoom()
    expect(room.choose(0, 'pierre').ok).toBe(true)
    expect(room.choose(0, 'feuille').ok).toBe(false)
  })

  it("une égalité ne compte pas et la manche suivante démarre", () => {
    const { room, flush } = startedRoom()
    room.choose(0, 'pierre')
    room.choose(1, 'pierre')
    expect(room.toState().phase).toBe('rps-reveal')
    expect(room.toState().lastRound?.winner).toBeNull()
    flush()
    const state = room.toState()
    expect(state.phase).toBe('rps')
    expect(state.round).toBe(2)
    expect(state.players.map((p) => p.rpsWins)).toEqual([0, 0])
  })

  it("donne l'ult bonus au gagnant et les éléments de la dernière manche", () => {
    const { room, flush } = startedRoom()
    room.choose(0, 'pierre')
    room.choose(1, 'ciseaux')
    flush()
    room.choose(0, 'ciseaux')
    room.choose(1, 'feuille')
    flush()

    let state = room.toState()
    expect(state.phase).toBe('fight-intro')
    expect(state.fight).toEqual({
      elements: ['ciseaux', 'feuille'],
      stocks: [FIGHT_STOCKS, FIGHT_STOCKS],
      ultsLeft: [BASE_ULTS + BONUS_ULTS, BASE_ULTS],
      bonusSlot: 0,
      decorSeed: expect.any(Number),
      map: 'montagnes',
      suddenDeath: false,
      medkit: null,
      star: null,
    })
    flush()
    expect(room.toState().phase).toBe('fight-intro')
    room.setFightReady(0)
    flush()
    expect(room.toState().phase).toBe('fight-intro')
    expect(room.toState().players.map((p) => p.fightReady)).toEqual([true, false])
    room.setFightReady(1)
    flush()
    state = room.toState()
    expect(state.phase).toBe('fight')
  })

  it('compte les ults et les KO jusqu’à la fin du match', () => {
    const { room, flush, advance } = startedRoom()
    for (let i = 0; i < 2; i++) {
      room.choose(0, 'feuille')
      room.choose(1, 'pierre')
      flush()
    }
    room.setFightReady(0)
    room.setFightReady(1)
    flush()

    expect(room.useUlt(1).ok).toBe(true)
    expect(room.useUlt(1).ok).toBe(false)

    room.reportKo(1)
    room.reportKo(1)
    expect(room.toState().fight?.stocks[1]).toBe(FIGHT_STOCKS - 1)

    for (let i = 1; i < FIGHT_STOCKS; i++) {
      advance(2000)
      room.reportKo(1)
    }
    expect(room.toState().phase).toBe('fight')
    expect(room.toState().winner).toBe(0)
    flush()
    const state = room.toState()
    expect(state.phase).toBe('over')
    expect(state.winner).toBe(0)
  })

  it('fait apparaître des trousses de secours qu’un seul joueur peut ramasser', () => {
    const { room, flush } = startedRoom()
    for (let i = 0; i < 2; i++) {
      room.choose(0, 'feuille')
      room.choose(1, 'pierre')
      flush()
    }
    room.setFightReady(0)
    room.setFightReady(1)
    flush()
    expect(room.toState().fight?.medkit).toBeNull()
    flush()
    const kit = room.toState().fight?.medkit
    expect(kit).toMatchObject({ id: expect.any(Number), x: expect.any(Number), y: expect.any(Number) })
    expect(room.claimMedkit(1, kit!.id + 1).ok).toBe(false)
    expect(room.claimMedkit(0, kit!.id)).toEqual({ ok: true, amount: MEDKIT.heal })
    expect(room.claimMedkit(1, kit!.id).ok).toBe(false)
    expect(room.toState().fight?.medkit).toBeNull()
  })

  it('fait apparaître une étoile qui recharge une ult, sans dépasser le maximum', () => {
    const { room, flush } = startedRoom()
    for (let i = 0; i < 2; i++) {
      room.choose(0, 'feuille')
      room.choose(1, 'pierre')
      flush()
    }
    room.setFightReady(0)
    room.setFightReady(1)
    flush()
    expect(room.toState().fight?.star).toBeNull()
    flush()
    let star = room.toState().fight!.star!
    expect(star).toMatchObject({ id: expect.any(Number), x: expect.any(Number), y: expect.any(Number) })
    const before = room.toState().fight!.ultsLeft[1]
    expect(room.claimStar(1, star.id)).toEqual({ ok: true })
    expect(room.toState().fight!.ultsLeft[1]).toBe(before + 1)
    expect(room.claimStar(0, star.id).ok).toBe(false)
    expect(room.toState().fight?.star).toBeNull()

    while (room.toState().fight!.ultsLeft[1] < STAR.maxUlts) {
      flush()
      star = room.toState().fight!.star!
      if (star) room.claimStar(1, star.id)
    }
    flush()
    star = room.toState().fight!.star!
    expect(room.claimStar(1, star.id).ok).toBe(false)
    expect(room.toState().fight!.ultsLeft[1]).toBe(STAR.maxUlts)
    expect(room.toState().fight?.star?.id).toBe(star.id)
  })

  it('relance un match quand les deux joueurs veulent une revanche', () => {
    const { room, flush, advance } = startedRoom()
    for (let i = 0; i < 2; i++) {
      room.choose(0, 'feuille')
      room.choose(1, 'pierre')
      flush()
    }
    room.setFightReady(0)
    room.setFightReady(1)
    flush()
    for (let i = 0; i < FIGHT_STOCKS; i++) {
      advance(2000)
      room.reportKo(0)
    }
    flush()
    room.requestRematch(0)
    expect(room.toState().phase).toBe('over')
    room.requestRematch(1)
    const state = room.toState()
    expect(state.phase).toBe('rps')
    expect(state.round).toBe(1)
    expect(state.fight).toBeNull()
  })

  it("revient en salle d'attente si un joueur part", () => {
    const { room } = startedRoom()
    room.choose(0, 'pierre')
    room.removePlayer(1)
    const state = room.toState()
    expect(state.phase).toBe('waiting')
    expect(state.players).toHaveLength(1)
    expect(state.players[0].hasChosen).toBe(false)
  })
})

describe('Room en tournoi', () => {
  function tournamentRoom(bots: [BotLevel | null, BotLevel | null] = [null, null]) {
    const timers: Array<{ fn: () => void; ms: number }> = []
    let time = 10_000
    const hooks: RoomHooks = {
      onChange: () => {},
      schedule: (fn, ms) => {
        const entry = { fn, ms }
        timers.push(entry)
        return () => {
          const i = timers.indexOf(entry)
          if (i !== -1) timers.splice(i, 1)
        }
      },
      now: () => time,
    }
    const room = new Room('TOUR', hooks, { tournament: true })
    room.addPlayer('Alice', bots[0])
    room.addPlayer('Bob', bots[1])
    const flush = () => timers.splice(0).forEach((t) => t.fn())
    const pending = () => timers.map((t) => t.ms)
    return { room, flush, pending, advance: (ms: number) => (time += ms) }
  }

  function toFight(ctx: ReturnType<typeof tournamentRoom>) {
    for (let i = 0; i < 2; i++) {
      ctx.room.choose(0, 'feuille')
      ctx.room.choose(1, 'pierre')
      ctx.flush()
    }
    ctx.room.setFightReady(0)
    ctx.room.setFightReady(1)
    ctx.flush()
  }

  it('choisit au hasard pour un joueur absent au chifoumi', () => {
    const ctx = tournamentRoom()
    expect(ctx.room.toState().msLeft).toBe(TOURNAMENT.rpsChoiceMs)
    ctx.room.choose(0, 'pierre')
    ctx.flush()
    expect(ctx.room.toState().phase).toBe('rps-reveal')
    expect(ctx.room.toState().lastRound?.choices[0]).toBe('pierre')
  })

  it('lance le combat même si un joueur ne se déclare pas prêt', () => {
    const ctx = tournamentRoom()
    for (let i = 0; i < 2; i++) {
      ctx.room.choose(0, 'feuille')
      ctx.room.choose(1, 'pierre')
      ctx.flush()
    }
    expect(ctx.room.toState().phase).toBe('fight-intro')
    ctx.room.setFightReady(0)
    expect(ctx.pending()).toEqual([TOURNAMENT.readyMs])
    ctx.flush()
    expect(ctx.pending()).toEqual([FIGHT_COUNTDOWN_MS])
    ctx.flush()
    expect(ctx.room.toState().phase).toBe('fight')
  })

  it('au temps, à égalité de vies, mort subite à 300 % puis le moins de dégâts', () => {
    const ctx = tournamentRoom()
    toFight(ctx)
    expect(ctx.room.toState().msLeft).toBe(TOURNAMENT.humanFightMs)
    ctx.room.noteDamage(0, 80)
    ctx.room.noteDamage(1, 20)
    ctx.flush()
    let state = ctx.room.toState()
    expect(state.winner).toBeNull()
    expect(state.fight?.suddenDeath).toBe(true)
    expect(state.fight?.stocks).toEqual([1, 1])
    expect(state.msLeft).toBe(TOURNAMENT.suddenDeathMs)

    ctx.advance(1000)
    expect(ctx.room.finale(0)).toBe(true)
    expect(ctx.room.finale(0)).toBe(false)
    ctx.advance(2000)
    ctx.room.reportKo(0)
    expect(ctx.room.toState().winner).toBe(1)

    const slow = tournamentRoom()
    toFight(slow)
    slow.flush()
    slow.room.noteDamage(0, 310)
    slow.room.noteDamage(1, 340)
    slow.flush()
    state = slow.room.toState()
    expect(state.winner).toBe(0)
    expect(state.timeUp).toBe(true)

    const other = tournamentRoom()
    toFight(other)
    other.room.noteDamage(0, 80)
    other.room.reportKo(1)
    other.flush()
    state = other.room.toState()
    expect(state.winner).toBe(0)
  })

  it('deux humains ont 6 minutes, dès qu’un bot joue le combat dure 3 minutes', () => {
    const humans = tournamentRoom()
    toFight(humans)
    expect(humans.room.toState().msLeft).toBe(6 * 60_000)

    const bots = tournamentRoom(['expert', 'debutant'])
    toFight(bots)
    expect(bots.room.toState().msLeft).toBe(3 * 60_000)

    const mixed = tournamentRoom([null, 'expert'])
    toFight(mixed)
    expect(mixed.room.toState().msLeft).toBe(3 * 60_000)
  })

  it('pas de revanche en tournoi', () => {
    const ctx = tournamentRoom()
    toFight(ctx)
    for (let i = 0; i < FIGHT_STOCKS; i++) {
      ctx.advance(2000)
      ctx.room.reportKo(0)
    }
    ctx.flush()
    ctx.room.requestRematch(0)
    ctx.room.requestRematch(1)
    expect(ctx.room.toState().phase).toBe('over')
  })
})
