import { useRoom } from './net/useRoom'
import { Home } from './screens/Home'
import { RoomScreen } from './screens/RoomScreen'
import { SoundToggle } from './components/SoundToggle'
import { useSoundtrack } from './audio/useSoundtrack'

export function App() {
  const room = useRoom()
  const inRoom = room.state && room.slot !== null
  useSoundtrack(inRoom ? room.state!.phase : 'home')

  return (
    <>
      {!room.state || room.slot === null ? (
        <Home connected={room.connected} error={room.error} onCreate={room.create} onJoin={room.join} />
      ) : (
        <RoomScreen
          state={room.state}
          mySlot={room.slot}
          connected={room.connected}
          error={room.error}
          onChoose={room.choose}
          onFightReady={room.fightReady}
          onRematch={room.rematch}
          onLeave={room.leave}
          onAddBot={room.addBot}
        />
      )}
      <SoundToggle />
    </>
  )
}
