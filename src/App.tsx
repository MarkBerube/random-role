import { GameProvider, useGame } from './state/GameContext';
import { HomeScreen } from './components/setup/HomeScreen';
import { BagSetupScreen } from './components/setup/BagSetupScreen';
import { RoleDrawFlow } from './components/draw/RoleDrawFlow';
import { GrimoireScreen } from './components/grimoire/GrimoireScreen';
import { PlayerScriptSheet } from './components/grimoire/PlayerScriptSheet';

function PhaseRouter() {
  const { state } = useGame();

  switch (state.phase) {
    case 'setup':
      return <BagSetupScreen />;
    case 'draw':
    case 'unlock':
      return <RoleDrawFlow />;
    case 'grimoire':
      return <GrimoireScreen />;
    case 'player-script':
      return <PlayerScriptSheet />;
    case 'home':
    default:
      return <HomeScreen />;
  }
}

export default function App() {
  return (
    <GameProvider>
      <PhaseRouter />
    </GameProvider>
  );
}
