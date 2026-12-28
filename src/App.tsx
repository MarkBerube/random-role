import { Suspense, lazy } from 'react';
import { GameProvider, useGame } from './state/GameContext';
import { HomeScreen } from './components/setup/HomeScreen';

const BagSetupScreen = lazy(() =>
  import('./components/setup/BagSetupScreen').then((m) => ({ default: m.BagSetupScreen }))
);
const RoleDrawFlow = lazy(() =>
  import('./components/draw/RoleDrawFlow').then((m) => ({ default: m.RoleDrawFlow }))
);
const GrimoireScreen = lazy(() =>
  import('./components/grimoire/GrimoireScreen').then((m) => ({ default: m.GrimoireScreen }))
);
const PlayerScriptSheet = lazy(() =>
  import('./components/grimoire/PlayerScriptSheet').then((m) => ({ default: m.PlayerScriptSheet }))
);

function ScreenFallback() {
  return (
    <div className="min-h-dvh bg-[#0E0D12] text-[#C8A253] flex items-center justify-center text-sm font-display">
      Loading Grimoire...
    </div>
  );
}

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
      <Suspense fallback={<ScreenFallback />}>
        <PhaseRouter />
      </Suspense>
    </GameProvider>
  );
}
