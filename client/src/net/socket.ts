import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

const SERVER_URL: string | undefined = import.meta.env.VITE_SERVER_URL || undefined

export const socket: GameSocket = SERVER_URL ? io(SERVER_URL) : io()
