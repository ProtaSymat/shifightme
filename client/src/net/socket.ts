import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

// En local (ou si client et serveur sont servis ensemble), on se connecte à la même origine.
// En production sur Vercel, VITE_SERVER_URL pointe vers le serveur Socket.IO hébergé ailleurs.
const SERVER_URL: string | undefined = import.meta.env.VITE_SERVER_URL || undefined

export const socket: GameSocket = SERVER_URL ? io(SERVER_URL) : io()
