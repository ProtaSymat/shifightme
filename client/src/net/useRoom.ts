import { useCallback, useEffect, useState } from 'react'
import type { Ack, JoinedRoom, RoomState } from '../../../shared/protocol'
import type { BotLevel, Element, Slot } from '../../../shared/rules'
import { socket } from './socket'

interface Session {
  code: string
  token: string
  name: string
}
type JoinResult = Parameters<Ack<JoinedRoom>>[0]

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
  const [state, setState] = useState<RoomState | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [connected, setConnected] = useState(socket.connected)
  const [error, setError] = useState<string | null>(null)

  const onJoined = useCallback(
    (name: string) =>
      (res: JoinResult) => {
        if (res.ok) {
          saveSession({ code: res.code, token: res.token, name })
          setSlot(res.slot)
          setError(null)
        } else {
          clearSession()
          setState(null)
          setSlot(null)
          setError(res.error)
        }
      },
    [],
  )

  useEffect(() => {
    const onConnect = () => {
      setConnected(true)
      const session = loadSession()
      if (session) socket.emit('room:join', session, onJoined(session.name))
    }
    const onDisconnect = () => setConnected(false)
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:state', setState)
    if (socket.connected) onConnect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:state', setState)
    }
  }, [onJoined])

  const create = useCallback((name: string) => socket.emit('room:create', { name }, onJoined(name)), [onJoined])

  const join = useCallback(
    (code: string, name: string) => socket.emit('room:join', { code, name }, onJoined(name)),
    [onJoined],
  )

  const leave = useCallback(() => {
    socket.emit('room:leave')
    clearSession()
    setState(null)
    setSlot(null)
  }, [])

  const choose = useCallback((element: Element) => {
    socket.emit('rps:choose', { element }, (res) => setError(res.ok ? null : res.error))
  }, [])

  const fightReady = useCallback(() => {
    socket.emit('fight:ready', (res) => setError(res.ok ? null : res.error))
  }, [])

  const rematch = useCallback(() => socket.emit('match:rematch'), [])

  const addBot = useCallback((level: BotLevel) => {
    socket.emit('room:add-bot', { level }, (res) => setError(res.ok ? null : res.error))
  }, [])

  return { state, slot, connected, error, create, join, leave, choose, fightReady, rematch, addBot }
}
