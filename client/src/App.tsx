import { lazy, Suspense, useEffect, useState } from 'react'
import { useRoom } from './net/useRoom'
import { Home } from './screens/Home'
import { currentMatchView, watcherNames } from './screens/tournament/view'
import { SoundToggle } from './components/SoundToggle'
import { LangPicker } from './components/LangPicker'
import { Credits } from './components/Credits'
import { useLang } from './i18n'
import { useSoundtrack } from './audio/useSoundtrack'

// Only the home page ships in the first download; the other screens arrive in the background right after.
const loadRoom = () => import('./screens/RoomScreen')
const loadTournament = () => import('./screens/tournament/TournamentScreen')
const loadWatch = () => import('./screens/tournament/WatchScreen')
const RoomScreen = lazy(() => loadRoom().then((m) => ({ default: m.RoomScreen })))
const TournamentScreen = lazy(() => loadTournament().then((m) => ({ default: m.TournamentScreen })))
const WatchScreen = lazy(() => loadWatch().then((m) => ({ default: m.WatchScreen })))

function usePrefetchScreens() {
  useEffect(() => {
    const prefetch = () => void Promise.all([loadRoom(), loadTournament(), loadWatch()]).catch(() => {})
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(prefetch, { timeout: 2500 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(prefetch, 1200)
    return () => clearTimeout(id)
  }, [])
}

export function App() {
  usePrefetchScreens()
  useLang()
  const room = useRoom()
  const [dismissed, setDismissed] = useState<string | null>(null)
  const tournament = room.tournament && room.playerId ? room.tournament : null
  const matchView = tournament ? currentMatchView(tournament, room.playerId!, room.state, dismissed) : null
  const watchingId = tournament?.players.find((p) => p.id === room.playerId)?.watching ?? null
  const watched = !matchView && tournament && watchingId !== null ? tournament.matches.find((m) => m.id === watchingId) : undefined
  const watchView = watched && room.state && watched.roomCode === room.state.code ? watched : null
  const inDuel = !tournament && room.state && room.slot !== null

  useSoundtrack(tournament ? (matchView || watchView ? room.state!.phase : 'waiting') : inDuel ? room.state!.phase : 'home')

  const roomHandlers = {
    connected: room.connected,
    error: room.error,
    onChoose: room.choose,
    onFightReady: room.fightReady,
    onRematch: room.rematch,
    onLeave: room.leave,
    onAddBot: room.addBot,
    onMap: room.setRoomMap,
  }

  let screen
  if (tournament && matchView) {
    screen = (
      <RoomScreen
        key={room.state!.code}
        state={room.state!}
        mySlot={matchView.slot}
        tournament={{
          stage: matchView.match.stage,
          watchers: watcherNames(tournament, matchView.match.id),
          onBack: () => setDismissed(room.state!.code),
        }}
        {...roomHandlers}
      />
    )
  } else if (tournament && watchView) {
    screen = (
      <WatchScreen
        key={room.state!.code}
        state={room.state!}
        match={watchView}
        watchers={watcherNames(tournament, watchView.id)}
        onStop={() => room.watch(null)}
      />
    )
  } else if (tournament) {
    screen = (
      <TournamentScreen
        t={tournament}
        playerId={room.playerId!}
        connected={room.connected}
        error={room.error}
        onLeave={room.leave}
        onAddBot={room.addTournamentBot}
        onKick={room.kick}
        onCapacity={room.setCapacity}
        onMap={room.setTournamentMap}
        onWatch={room.watch}
        onStart={room.startTournament}
        onReset={room.resetTournament}
      />
    )
  } else if (inDuel) {
    screen = <RoomScreen state={room.state!} mySlot={room.slot!} {...roomHandlers} />
  } else {
    screen = <Home connected={room.connected} error={room.error} onCreate={room.create} onJoin={room.join} onJoinRandom={room.joinRandom} />
  }

  return (
    <>
      <Suspense fallback={null}>{screen}</Suspense>
      <LangPicker />
      <SoundToggle />
      <Credits />
    </>
  )
}
