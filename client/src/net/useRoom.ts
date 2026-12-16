import { useCallback, useEffect, useState } from 'react'
import type { Ack, JoinedRoom, RoomMode, RoomState, TournamentState } from '../../../shared/protocol'
import type { BotLevel, Element, MapChoice, Slot } from '../../../shared/rules'
import { socket } from './socket'
import { t } from '../i18n'

interface Session {
  kind: RoomMode
  code: string
  token: string
  name: string
}
type JoinResult = Parameters<Ack<JoinedRoom>>[0]
type Joined = Extract<JoinedRoom, { kind: RoomMode }>

const OUTDATED_SERVER = 'err.outdated' as const

function normalize(res: JoinedRoom): Joined | null {
  const raw = res as Partial<Joined> & { slot?: unknown; playerId?: unknown }
  if (raw.kind === 'duel' || raw.kind === 'tournament') return res
  if (typeof raw.slot === 'number') return { ...res, kind: 'duel', slot: raw.slot } as Joined
  if (typeof raw.playerId === 'string') return { ...res, kind: 'tournament', playerId: raw.playerId } as Joined
  return null
}

export type ClientRoomState = RoomState & { deadlineAt: number | null }
export type ClientTournamentState = TournamentState & { receivedAt: number }

const SESSION_KEY = 'shifightme:session'

const loadSession = (): Session | null => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
  } catch {
    return null
  }
}
const saveSession = (s: Session) => sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
const clearSession = () => sessionStorage.removeItem(SESSION_KEY)

export function useRoom() {
  const [state, setState] = useState<ClientRoomState | null>(null)
  const [tournament, setTournament] = useState<ClientTournamentState | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [connected, setConnected] = useState(socket.connected)
  const [error, setError] = useState<string | null>(null)

  const reset = useCallback(() => {
    clearSession()
    setState(null)
    setTournament(null)
    setSlot(null)
    setPlayerId(null)
  }, [])

  const onJoined = useCallback(
    (name: string, wanted?: RoomMode) =>
      (answer: JoinResult) => {
        if (!answer.ok) {
          reset()
          setError(answer.error)
          return
        }
        const res = normalize(answer)
        if (!res) {
          reset()
          setError(t('err.unexpected'))
          return
        }
        if (wanted === 'tournament' && res.kind !== 'tournament') {
          socket.emit('room:leave')
          reset()
          setError(t(OUTDATED_SERVER))
          return
        }
        saveSession({ kind: res.kind, code: res.code, token: res.token, name })
        setError(null)
        if (res.kind === 'duel') {
          setSlot(res.slot)
          setPlayerId(null)
          setTournament(null)
        } else {
          setPlayerId(res.playerId)
          setSlot(null)
        }
      },
    [reset],
  )

  useEffect(() => {
    const onConnect = () => {
      setConnected(true)
      const session = loadSession()
      if (session) socket.emit('room:join', session, onJoined(session.name))
    }
    const onDisconnect = () => setConnected(false)
    const onRoom = (s: RoomState) => setState({ ...s, deadlineAt: s.msLeft == null ? null : Date.now() + s.msLeft })
    const onTournament = (t: TournamentState) => setTournament({ ...t, receivedAt: Date.now() })
    const onKicked = () => {
      reset()
      setError(t('t.kicked'))
    }
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:state', onRoom)
    socket.on('tournament:state', onTournament)
    socket.on('tournament:kicked', onKicked)
    if (socket.connected) onConnect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:state', onRoom)
      socket.off('tournament:state', onTournament)
      socket.off('tournament:kicked', onKicked)
    }
  }, [onJoined, reset])

  const create = useCallback(
    (name: string, mode: RoomMode = 'duel') => socket.emit('room:create', { name, mode }, onJoined(name, mode)),
    [onJoined],
  )

  const join = useCallback(
    (code: string, name: string) => socket.emit('room:join', { code, name }, onJoined(name)),
    [onJoined],
  )

  const joinRandom = useCallback((name: string) => socket.emit('room:join-random', { name }, onJoined(name)), [onJoined])

  const leave = useCallback(() => {
    socket.emit('room:leave')
    reset()
  }, [reset])

  const report = (res: Parameters<Ack>[0]) => setError(res.ok ? null : res.error)

  const choose = useCallback((element: Element) => socket.emit('rps:choose', { element }, report), [])
  const fightReady = useCallback(() => socket.emit('fight:ready', report), [])
  const rematch = useCallback(() => socket.emit('match:rematch'), [])
  const addBot = useCallback((level: BotLevel) => socket.emit('room:add-bot', { level }, report), [])
  const addTournamentBot = useCallback((level: BotLevel) => socket.emit('tournament:add-bot', { level }, report), [])
  const kick = useCallback((playerId: string) => socket.emit('tournament:kick', { playerId }, report), [])
  const setCapacity = useCallback((size: number) => socket.emit('tournament:capacity', { size }, report), [])
  const setRoomMap = useCallback((map: MapChoice) => socket.emit('room:map', { map }, report), [])
  const setTournamentMap = useCallback((map: MapChoice) => socket.emit('tournament:map', { map }, report), [])
  const watch = useCallback((matchId: number | null) => socket.emit('tournament:watch', { matchId }, report), [])
  const startTournament = useCallback(() => socket.emit('tournament:start', report), [])
  const resetTournament = useCallback(() => socket.emit('tournament:reset', report), [])

  return {
    state,
    tournament,
    slot,
    playerId,
    connected,
    error,
    create,
    join,
    joinRandom,
    leave,
    choose,
    fightReady,
    rematch,
    addBot,
    addTournamentBot,
    kick,
    setCapacity,
    setRoomMap,
    setTournamentMap,
    watch,
    startTournament,
    resetTournament,
  }
}

export type RoomApi = ReturnType<typeof useRoom>
