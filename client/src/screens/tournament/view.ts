import type { BracketMatch, Stage } from '../../../../shared/protocol'
import type { Slot } from '../../../../shared/rules'
import type { ClientRoomState, ClientTournamentState } from '../../net/useRoom'
import { labelMap } from '../../i18n'

export const STAGE_LABEL: Record<Stage, string> = labelMap(['quart', 'demi', 'petite-finale', 'finale'] as const, (s) => `stage.${s}`)

export interface MatchView {
  match: BracketMatch
  slot: Slot
}

export function currentMatchView(
  t: ClientTournamentState,
  playerId: string,
  state: ClientRoomState | null,
  dismissed: string | null,
): MatchView | null {
  if (!state || dismissed === state.code) return null
  const match = t.matches.find((m) => m.roomCode === state.code)
  const slot = match ? match.players.indexOf(playerId) : -1
  if (!match || slot === -1) return null
  const playing = t.matches.find((m) => m.status === 'playing' && m.players.includes(playerId))
  if (playing && playing !== match) return null
  const endedByFight = match.status === 'done' && !match.forfeit && state.winner !== null
  if (match.status !== 'playing' && !endedByFight) return null
  return { match, slot: slot as Slot }
}

export function startsAt(t: ClientTournamentState, match: BracketMatch): number | null {
  return match.msToStart === null ? null : t.receivedAt + match.msToStart
}

export function nextMatchFor(t: ClientTournamentState, playerId: string): BracketMatch | null {
  return t.matches.find((m) => (m.status === 'ready' || m.status === 'playing') && m.players.includes(playerId)) ?? null
}

export function watcherNames(t: ClientTournamentState, matchId: number): string[] {
  return t.players.filter((p) => p.watching === matchId && !p.out).map((p) => p.name)
}
