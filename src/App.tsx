import { Suspense, lazy, useState } from 'react';
import { GameProvider, useGame } from './state/GameContext';
import { HomeScreen } from './components/setup/HomeScreen';
import { parseShareScriptUrl, type SharedScriptData } from './engine/scriptShare';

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
  const [sharedScript, setSharedScript] = useState<SharedScriptData | null>(() =>
    typeof window !== 'undefined' ? parseShareScriptUrl(window.location.search) : null
  );

  if (sharedScript) {
    return (
      <PlayerScriptSheet
        sharedScriptOverride={{
          script: sharedScript.script,
          fabledIds: sharedScript.fabledIds,
          loricIds: sharedScript.loricIds,
          onExitShared: () => {
            setSharedScript(null);
            if (typeof window !== 'undefined' && window.history?.replaceState) {
              const url = new URL(window.location.href);
              url.searchParams.delete('script');
              url.searchParams.delete('mod');
              window.history.replaceState({}, '', url.pathname + url.search + url.hash);
            }
          },
        }}
      />
    );
  }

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
