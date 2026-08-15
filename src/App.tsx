import { Atmosphere } from './components/Atmosphere'
import { AudioLayer } from './components/AudioLayer'
import { CharacterSelect } from './components/CharacterSelect'
import { ChoiceScreen } from './components/ChoiceScreen'
import { Chrome } from './components/Chrome'
import { DemoRunner } from './components/DemoRunner'
import { EndingScreen } from './components/EndingScreen'
import { FreedomScreen } from './components/FreedomScreen'
import { GameHUD } from './components/GameHUD'
import { IntroSequence } from './components/IntroSequence'
import { Landing } from './components/Landing'
import { MapTransition } from './components/MapTransition'
import {
  ArchiveOverlays,
  DialogueOverlay,
  HistoryOverlay,
  LetterOverlay,
  NewspaperOverlay,
  StampOverlay,
} from './components/Overlays'
import { RoomStage } from './components/RoomStage'
import { GameProvider, useGame } from './game/GameContext'

function Shell() {
  const { state } = useGame()
  return (
    <div className={state.presentation ? 'presentation min-h-dvh' : 'min-h-dvh'}>
      <Atmosphere />
      <AudioLayer />
      <GameHUD />
      <Chrome />
      <DemoRunner />
      {state.screen === 'landing' && <Landing />}
      {state.screen === 'intro' && <IntroSequence />}
      {state.screen === 'character' && <CharacterSelect />}
      {state.screen === 'alley' && <RoomStage room="alley" />}
      {state.screen === 'map' && <MapTransition />}
      {state.screen === 'press' && <RoomStage room="press" />}
      {state.screen === 'choice' && <ChoiceScreen />}
      {state.screen === 'vault' && <RoomStage room="vault" />}
      {state.screen === 'ending' && <EndingScreen />}
      {state.screen === 'freedom' && <FreedomScreen />}
      {state.overlay === 'letter' && <LetterOverlay />}
      {state.overlay === 'dialogue' && <DialogueOverlay />}
      {state.overlay === 'history-networks' && <HistoryOverlay kind="networks" />}
      {state.overlay === 'newspaper' && <NewspaperOverlay />}
      {state.overlay === 'history-press' && <HistoryOverlay kind="press" />}
      {state.overlay === 'stamp' && <StampOverlay />}
      <ArchiveOverlays />
    </div>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  )
}
