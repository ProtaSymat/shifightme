import { SvgFilters } from './components/SvgFilters'
import { useRoom } from './net/useRoom'
import { Home } from './screens/Home'
import { RoomScreen } from './screens/RoomScreen'

export function App() {
  const room = useRoom()

  return (
    <>
      <SvgFilters />
      {!room.state || room.slot === null ? (
        <Home connected={room.connected} error={room.error} onCreate={room.create} onJoin={room.join} />
      ) : (
        <RoomScreen
          state={room.state}
          mySlot={room.slot}
          connected={room.connected}
          error={room.error}
          onChoose={room.choose}
          onRematch={room.rematch}
          onLeave={room.leave}
          onAddBot={room.addBot}
        />
      )}
    </>
  )
}
