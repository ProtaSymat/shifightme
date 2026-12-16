import { describe, expect, it } from 'vitest'
import type { RoomState } from '../shared/protocol'
import { PENCIL_CASE, TOURNAMENT, type Slot } from '../shared/rules'
import { Tournament, buildBracket, type TournamentHooks } from './tournament'

function setup() {
  const timers: Array<() => void> = []
  const opened: { matchId: number; players: [string, string]; code: string }[] = []
  const closed: { code: string; immediate: boolean }[] = []
  const hooks: TournamentHooks = {
    onChange: () => {},
    schedule: (fn) => {
      timers.push(fn)
      return () => {
        const i = timers.indexOf(fn)
        if (i !== -1) timers.splice(i, 1)
      }
    },
    now: () => 0,
    openMatch: (_t, matchId, players) => {
      const code = `M${matchId}`
      opened.push({ matchId, players, code })
      return code
    },
    closeMatch: (code, immediate) => closed.push({ code, immediate }),
  }
  const t = new Tournament('TOUR', hooks)
  const flush = () => timers.splice(0).forEach((fn) => fn())
  return { t, flush, opened, closed }
}

function withPlayers(n: number) {
  const ctx = setup()
  const ids = Array.from({ length: n }, (_, i) => {
    const res = ctx.t.addPlayer(`J${i + 1}`)
    if (!res.ok) throw new Error(res.error)
    return res.playerId
  })
  return { ...ctx, ids }
}

function roomWon(winner: Slot, timeUp = false): RoomState {
  return {
    code: 'X',
    phase: 'fight',
    players: [0, 1].map((slot) => ({
      slot: slot as Slot,
      name: '',
      bot: null,
      connected: true,
      rpsWins: 0,
      hasChosen: false,
      fightReady: true,
      wantsRematch: false,
    })),
    round: 1,
    lastRound: null,
    history: [],
    fight: null,
    winner,
    timeUp,
    msLeft: null,
    tournament: true,
    mapChoice: 'montagnes',
  }
}

function playAll(ctx: ReturnType<typeof setup>, pickWinner: (players: [string, string]) => Slot = () => 0) {
  let guard = 0
  while (ctx.t.currentPhase === 'running' && guard++ < 20) {
    ctx.flush()
    const state = ctx.t.toState()
    for (const m of state.matches.filter((m) => m.status === 'playing')) {
      ctx.t.matchUpdate(m.id, roomWon(pickWinner(m.players as [string, string])))
    }
  }
}

describe('buildBracket', () => {
  it('8 joueurs : quarts, demies, petite finale puis finale', () => {
    const matches = buildBracket(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
    expect(matches.map((m) => m.stage)).toEqual(['quart', 'quart', 'quart', 'quart', 'demi', 'demi', 'petite-finale', 'finale'])
    expect(matches.slice(0, 4).every((m) => m.players.every((p) => p !== null))).toBe(true)
  })

  it('ne met jamais deux exemptés face à face', () => {
    for (let n = 3; n <= 8; n++) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const first = buildBracket(ids).filter((m) => !m.sources)
      expect(first.every((m) => m.players.some((p) => p !== null))).toBe(true)
      expect(first.flatMap((m) => m.players).filter(Boolean)).toHaveLength(n)
    }
  })
})

describe('Tournament', () => {
  it('le premier joueur organise, les noms en double sont numérotés', () => {
    const { t, ids } = withPlayers(2)
    t.addPlayer('J1')
    const state = t.toState()
    expect(state.hostId).toBe(ids[0])
    expect(state.players.map((p) => p.name)).toEqual(['J1', 'J2', 'J1 2'])
  })

  it('refuse de démarrer à moins de 3 ou si ce n’est pas l’organisateur', () => {
    const { t, ids } = withPlayers(2)
    expect(t.start(ids[0]).ok).toBe(false)
    t.addPlayer('J3')
    expect(t.start(ids[1]).ok).toBe(false)
    expect(t.start(ids[0]).ok).toBe(true)
    expect(t.addPlayer('Tard').ok).toBe(false)
  })

  it('limite à 8 joueurs', () => {
    const { t } = withPlayers(TOURNAMENT.maxPlayers)
    expect(t.addPlayer('Neuf').ok).toBe(false)
  })

  it('lance les quarts en même temps après la pause', () => {
    const ctx = withPlayers(8)
    ctx.t.start(ctx.ids[0])
    const state = ctx.t.toState()
    expect(state.matches.filter((m) => m.status === 'ready')).toHaveLength(4)
    expect(state.matches.find((m) => m.status === 'ready')?.msToStart).toBe(TOURNAMENT.breakMs)
    expect(ctx.opened).toHaveLength(0)
    ctx.flush()
    expect(ctx.opened).toHaveLength(4)
    const match = ctx.opened[0]
    expect(ctx.t.currentMatch(match.players[1])).toEqual({ roomCode: match.code, slot: 1 })
  })

  it('joue la petite finale avant la finale et sort un podium de 3', () => {
    const ctx = withPlayers(8)
    ctx.t.start(ctx.ids[0])
    const order: string[] = []
    let guard = 0
    while (ctx.t.currentPhase === 'running' && guard++ < 20) {
      ctx.flush()
      for (const m of ctx.t.toState().matches.filter((m) => m.status === 'playing')) {
        order.push(m.stage)
        ctx.t.matchUpdate(m.id, roomWon(0))
      }
    }
    expect(order).toEqual(['quart', 'quart', 'quart', 'quart', 'demi', 'demi', 'petite-finale', 'finale'])
    const state = ctx.t.toState()
    expect(state.phase).toBe('done')
    const final = state.matches.find((m) => m.stage === 'finale')!
    expect(state.podium).toHaveLength(3)
    expect(state.podium[0]).toBe(final.players[0])
    expect(state.podium[1]).toBe(final.players[1])
  })

  it('gère les exemptions avec 5 joueurs', () => {
    const ctx = withPlayers(5)
    ctx.t.start(ctx.ids[0])
    const quarts = ctx.t.toState().matches.filter((m) => m.stage === 'quart')
    expect(quarts.filter((m) => m.bye && m.status === 'done')).toHaveLength(3)
    expect(quarts.filter((m) => m.status === 'ready')).toHaveLength(1)
    playAll(ctx)
    expect(ctx.t.toState().podium).toHaveLength(3)
  })

  it('à 3 joueurs, le perdant de la seule demie est troisième', () => {
    const ctx = withPlayers(3)
    ctx.t.start(ctx.ids[0])
    playAll(ctx)
    const state = ctx.t.toState()
    expect(state.phase).toBe('done')
    const small = state.matches.find((m) => m.stage === 'petite-finale')!
    expect(small.bye).toBe(true)
    expect(state.podium).toHaveLength(3)
    expect(new Set(state.podium).size).toBe(3)
  })

  it('un joueur qui quitte en plein match déclare forfait', () => {
    const ctx = withPlayers(4)
    ctx.t.start(ctx.ids[0])
    ctx.flush()
    const match = ctx.opened[0]
    ctx.t.leave(match.players[0])
    const state = ctx.t.toState()
    const m = state.matches[match.matchId]
    expect(m.status).toBe('done')
    expect(m.forfeit).toBe(true)
    expect(m.winner).toBe(match.players[1])
    expect(ctx.closed).toContainEqual({ code: match.code, immediate: true })
    expect(ctx.t.currentMatch(match.players[1])).toBeNull()
  })

  it('un joueur parti perd ses matchs suivants sans les jouer', () => {
    const ctx = withPlayers(4)
    ctx.t.start(ctx.ids[0])
    ctx.flush()
    const [first, second] = ctx.opened
    ctx.t.matchUpdate(first.matchId, roomWon(0))
    ctx.t.leave(first.players[0])
    ctx.t.matchUpdate(second.matchId, roomWon(0))
    const final = ctx.t.toState().matches.find((m) => m.stage === 'finale')!
    expect(final.status).toBe('waiting')
    playAll(ctx)
    const state = ctx.t.toState()
    expect(state.matches.find((m) => m.stage === 'finale')!.winner).toBe(second.players[0])
    expect(state.podium[0]).toBe(second.players[0])
  })

  it('note la victoire au temps', () => {
    const ctx = withPlayers(3)
    ctx.t.start(ctx.ids[0])
    ctx.flush()
    ctx.t.matchUpdate(ctx.opened[0].matchId, roomWon(1, true))
    const m = ctx.t.toState().matches[ctx.opened[0].matchId]
    expect(m.timeUp).toBe(true)
    expect(m.winner).toBe(ctx.opened[0].players[1])
    expect(ctx.closed).toContainEqual({ code: ctx.opened[0].code, immediate: false })
  })

  it('seul l’organisateur choisit le décor', () => {
    const ctx = withPlayers(3)
    expect(ctx.t.toState().mapChoice).toBe('random')
    expect(ctx.t.setMap(ctx.ids[1], 'mer').ok).toBe(false)
    expect(ctx.t.setMap(ctx.ids[0], 'controle').ok).toBe(true)
    expect(ctx.t.map).toBe('controle')
  })

  it('affiche le qualifié au tour suivant sans attendre l’autre match', () => {
    const ctx = withPlayers(8)
    ctx.t.start(ctx.ids[0])
    ctx.flush()
    const first = ctx.opened[0]
    ctx.t.matchUpdate(first.matchId, roomWon(0))
    const semi = ctx.t.toState().matches.find((m) => m.stage === 'demi' && m.players.includes(first.players[0]))
    expect(semi?.status).toBe('waiting')
    expect(semi?.players.filter((id) => id !== null)).toEqual([first.players[0]])
  })

  it('transmet l’organisation et repart en salle d’attente après la fin', () => {
    const ctx = withPlayers(3)
    ctx.t.leave(ctx.ids[0])
    expect(ctx.t.toState().hostId).toBe(ctx.ids[1])
    ctx.t.addPlayer('J4')
    ctx.t.start(ctx.ids[1])
    playAll(ctx)
    expect(ctx.t.reset(ctx.ids[2]).ok).toBe(false)
    expect(ctx.t.reset(ctx.ids[1]).ok).toBe(true)
    const state = ctx.t.toState()
    expect(state.phase).toBe('lobby')
    expect(state.matches).toHaveLength(0)
    expect(state.players).toHaveLength(3)
  })
})

describe('Tournament : bots', () => {
  it('seul l’organisateur retire quelqu’un, et seulement avant le début', () => {
    const ctx = withPlayers(3)
    const bot = ctx.t.addPlayer(ctx.t.botName(), 'debutant')
    if (!bot.ok) throw new Error()
    expect(ctx.t.kick(ctx.ids[1], bot.playerId).ok).toBe(false)
    expect(ctx.t.kick(ctx.ids[0], ctx.ids[0]).ok).toBe(false)
    expect(ctx.t.kick(ctx.ids[0], bot.playerId).ok).toBe(true)
    expect(ctx.t.kick(ctx.ids[0], ctx.ids[2]).ok).toBe(true)
    expect(ctx.t.toState().players.map((p) => p.id)).toEqual(ctx.ids.slice(0, 2))
    ctx.t.addPlayer('J4')
    ctx.t.start(ctx.ids[0])
    expect(ctx.t.kick(ctx.ids[0], ctx.ids[1]).ok).toBe(false)
  })

  it('donne aux bots un nom d’objet de trousse, sans doublon', () => {
    const { t } = withPlayers(1)
    for (let i = 0; i < 7; i++) t.addPlayer(t.botName(), 'debutant')
    const bots = t.toState().players.filter((p) => p.bot).map((p) => p.name)
    expect(new Set(bots).size).toBe(7)
    expect(bots.every((n) => n.startsWith('Bot ') && PENCIL_CASE.some((o) => n === `Bot ${o}`))).toBe(true)
  })

  it('un tournoi sans humain restant est vide', () => {
    const ctx = withPlayers(1)
    ctx.t.addPlayer('Bot', 'debutant')
    expect(ctx.t.activeHumans).toBe(1)
    ctx.t.leave(ctx.ids[0])
    expect(ctx.t.activeHumans).toBe(0)
  })
})

describe('Tournament : taille et spectateurs', () => {
  it('l’organisateur choisit le nombre de places', () => {
    const ctx = withPlayers(4)
    expect(ctx.t.setCapacity(ctx.ids[1], 5).ok).toBe(false)
    expect(ctx.t.setCapacity(ctx.ids[0], 3).ok).toBe(false)
    expect(ctx.t.setCapacity(ctx.ids[0], 9).ok).toBe(false)
    expect(ctx.t.setCapacity(ctx.ids[0], 5).ok).toBe(true)
    expect(ctx.t.toState().capacity).toBe(5)
    expect(ctx.t.addPlayer('J5').ok).toBe(true)
    expect(ctx.t.addPlayer('J6').ok).toBe(false)
  })

  it('l’organisateur parti, c’est le deuxième arrivé qui prend la main', () => {
    const ctx = withPlayers(3)
    ctx.t.leave(ctx.ids[0])
    expect(ctx.t.toState().hostId).toBe(ctx.ids[1])
  })

  it('un joueur libre regarde un match en cours, jusqu’à son propre match', () => {
    const ctx = withPlayers(5)
    ctx.t.start(ctx.ids[0])
    ctx.flush()
    const live = ctx.opened[0]
    const idle = ctx.ids.find((id) => ctx.t.currentMatch(id) === null)!
    expect(ctx.t.watch(live.players[0], live.matchId).ok).toBe(false)
    expect(ctx.t.watch(idle, live.matchId).ok).toBe(true)
    expect(ctx.t.toState().players.find((p) => p.id === idle)?.watching).toBe(live.matchId)
    expect(ctx.t.watchedRoom(idle)).toBe(live.code)
    ctx.t.matchUpdate(live.matchId, roomWon(0))
    ctx.t.clearWatchers(live.code)
    expect(ctx.t.watchedRoom(idle)).toBeNull()
    expect(ctx.t.watch(idle, live.matchId).ok).toBe(false)
  })
})
