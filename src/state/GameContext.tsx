import { createContext, useContext, useEffect, useReducer, useState, type ReactNode } from 'react';
import type { ArchivedGame, GameState, SavedRoster, ScriptDefinition } from '../types/botc';
import { createInitialState, gameReducer, type GameAction } from './gameReducer';
import {
  clearSession,
  consumePlayerPickerLock,
  loadGameHistory,
  loadSavedRosters,
  loadSavedScripts,
  loadSession,
  saveGameHistory,
  saveSavedRosters,
  saveSavedScripts,
  saveSession,
} from './storage';

interface GameContextValue {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  savedScripts: ScriptDefinition[];
  saveCustomScript: (script: ScriptDefinition) => void;
  deleteCustomScript: (id: string) => void;
  savedRosters: SavedRoster[];
  saveRoster: (name: string, names: string[]) => void;
  deleteRoster: (id: string) => void;
  gameHistory: ArchivedGame[];
  archiveGame: (entry: Omit<ArchivedGame, 'id' | 'archivedAt'>) => ArchivedGame;
  deleteArchivedGame: (id: string) => void;
  clearAllData: (includeSavedScripts: boolean) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

interface GameProviderProps {
  children: ReactNode;
  initialStateOverride?: GameState;
}

export function GameProvider({ children, initialStateOverride }: GameProviderProps) {
  const [state, dispatch] = useReducer(
    gameReducer,
    initialStateOverride,
    (override) => {
      if (override) return override;
      const loaded = loadSession();
      const wasPickerLocked = consumePlayerPickerLock();
      if (loaded && wasPickerLocked && loaded.phase === 'grimoire' && loaded.seats.length > 0) {
        return { ...loaded, phase: 'unlock' as const };
      }
      return loaded ?? createInitialState();
    }
  );

  const [savedScripts, setSavedScripts] = useState<ScriptDefinition[]>(() => loadSavedScripts());
  const [savedRosters, setSavedRosters] = useState<SavedRoster[]>(() => loadSavedRosters());
  const [gameHistory, setGameHistory] = useState<ArchivedGame[]>(() => loadGameHistory());

  useEffect(() => {
    saveSession(state);
  }, [state]);

  const saveCustomScript = (script: ScriptDefinition) => {
    setSavedScripts((prev) => {
      const exists = prev.some((s) => s.id === script.id);
      const next = exists ? prev.map((s) => (s.id === script.id ? script : s)) : [script, ...prev];
      saveSavedScripts(next);
      return next;
    });
  };

  const deleteCustomScript = (id: string) => {
    setSavedScripts((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSavedScripts(next);
      return next;
    });
  };

  const saveRoster = (name: string, names: string[]) => {
    const trimmedName = name.trim();
    const cleanedNames = names.map((n) => n.trim()).filter(Boolean);
    if (!trimmedName || cleanedNames.length === 0) return;
    setSavedRosters((prev) => {
      const existing = prev.find((r) => r.name.toLowerCase() === trimmedName.toLowerCase());
      const entry: SavedRoster = {
        id: existing?.id ?? `roster_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedName,
        names: cleanedNames,
        updatedAt: Date.now(),
      };
      const next = existing
        ? [entry, ...prev.filter((r) => r.id !== existing.id)]
        : [entry, ...prev];
      saveSavedRosters(next);
      return next;
    });
  };

  const deleteRoster = (id: string) => {
    setSavedRosters((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveSavedRosters(next);
      return next;
    });
  };

  const archiveGame = (entry: Omit<ArchivedGame, 'id' | 'archivedAt'>): ArchivedGame => {
    const full: ArchivedGame = {
      ...entry,
      id: `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      archivedAt: Date.now(),
    };
    setGameHistory((prev) => {
      const next = [full, ...prev].slice(0, 50);
      saveGameHistory(next);
      return next;
    });
    return full;
  };

  const deleteArchivedGame = (id: string) => {
    setGameHistory((prev) => {
      const next = prev.filter((g) => g.id !== id);
      saveGameHistory(next);
      return next;
    });
  };

  const clearAllData = (includeSavedScripts: boolean) => {
    clearSession();
    dispatch({ type: 'NEW_GAME', keepScript: false, keepNames: false });
    if (includeSavedScripts) {
      setSavedScripts([]);
      saveSavedScripts([]);
    }
  };

  return (
    <GameContext.Provider
      value={{
        state,
        dispatch,
        savedScripts,
        saveCustomScript,
        deleteCustomScript,
        savedRosters,
        saveRoster,
        deleteRoster,
        gameHistory,
        archiveGame,
        deleteArchivedGame,
        clearAllData,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within a GameProvider');
  return ctx;
}
