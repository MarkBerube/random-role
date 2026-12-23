import { createContext, useContext, useEffect, useReducer, useState, type ReactNode } from 'react';
import type { GameState, ScriptDefinition } from '../types/botc';
import { createInitialState, gameReducer, type GameAction } from './gameReducer';
import {
  clearSession,
  consumePlayerPickerLock,
  loadSavedScripts,
  loadSession,
  saveSavedScripts,
  saveSession,
} from './storage';

interface GameContextValue {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  savedScripts: ScriptDefinition[];
  saveCustomScript: (script: ScriptDefinition) => void;
  deleteCustomScript: (id: string) => void;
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
