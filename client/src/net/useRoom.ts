import { useCallback, useEffect, useState } from 'react'
import type { Ack, JoinedRoom, RoomMode, RoomState, TournamentState } from '../../../shared/protocol'
import type { BotLevel, Element, Slot } from '../../../shared/rules'
import { socket } from './socket'

interface Session {
  kind: RoomMode
  code: string
  token: string
  name: string
}
type JoinResult = Parameters<Ack<JoinedRoom>>[0]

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
    (name: string) =>
      (res: JoinResult) => {
        if (!res.ok) {
          reset()
          setError(res.error)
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
    const onRoom = (s: RoomState) => setState({ ...s, deadlineAt: s.msLeft === null ? null : Date.now() + s.msLeft })
    const onTournament = (t: TournamentState) => setTournament({ ...t, receivedAt: Date.now() })
    const onKicked = () => {
      reset()
      setError('L’organisateur t’a retiré du tournoi.')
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
    (name: string, mode: RoomMode = 'duel') => socket.emit('room:create', { name, mode }, onJoined(name)),
    [onJoined],
  )

  const join = useCallback(
    (code: string, name: string) => socket.emit('room:join', { code, name }, onJoined(name)),
    [onJoined],
  )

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
    leave,
    choose,
    fightReady,
    rematch,
    addBot,
    addTournamentBot,
    kick,
    setCapacity,
    watch,
    startTournament,
    resetTournament,
  }
}

export type RoomApi = ReturnType<typeof useRoom>
