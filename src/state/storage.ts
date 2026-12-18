import type { GamePhase, GameState, ScriptDefinition } from '../types/botc';
import { createInitialState } from './gameReducer';

export const SESSION_STORAGE_KEY = 'botc_grimoire_session_v1';
export const SCRIPTS_STORAGE_KEY = 'botc_saved_scripts_v1';

const VALID_PHASES = new Set<GamePhase>([
  'home',
  'setup',
  'draw',
  'unlock',
  'grimoire',
  'player-script',
]);

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
    return null;
  } catch {
    return null;
  }
}

export function sanitizeGameState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<GameState>;
  if (obj.schemaVersion !== 1) return null;
  if (typeof obj.phase !== 'string' || !VALID_PHASES.has(obj.phase as GamePhase)) return null;
  if (!Array.isArray(obj.seats) || !Array.isArray(obj.bag)) return null;

  const base = createInitialState();
  const activeScript =
    obj.activeScript &&
    typeof obj.activeScript === 'object' &&
    typeof obj.activeScript.id === 'string' &&
    typeof obj.activeScript.name === 'string' &&
    Array.isArray(obj.activeScript.characterIds)
      ? {
          ...obj.activeScript,
          characterIds: obj.activeScript.characterIds.filter(
            (id): id is string => typeof id === 'string'
          ),
        }
      : null;

  const drawDeck = Array.isArray(obj.drawDeck) ? obj.drawDeck : [];
  const drawCursor =
    typeof obj.drawCursor === 'number' && Number.isFinite(obj.drawCursor) && obj.drawCursor >= 0
      ? Math.floor(obj.drawCursor)
      : 0;

  if ((obj.phase === 'setup' || obj.phase === 'player-script') && !activeScript) {
    return null;
  }
  if (obj.phase === 'draw' && (!activeScript || !drawDeck[drawCursor])) {
    return null;
  }

  return {
    ...base,
    schemaVersion: 1,
    phase: obj.phase as GamePhase,
    activeScript,
    playerCount:
      typeof obj.playerCount === 'number' && obj.playerCount >= 5 && obj.playerCount <= 15
        ? Math.round(obj.playerCount)
        : base.playerCount,
    seatNames: Array.isArray(obj.seatNames)
      ? obj.seatNames.filter((n): n is string => typeof n === 'string')
      : base.seatNames,
    bag: obj.bag,
    substitutions:
      obj.substitutions && typeof obj.substitutions === 'object' ? obj.substitutions : {},
    demonBluffs: Array.isArray(obj.demonBluffs)
      ? obj.demonBluffs.filter((id): id is string => typeof id === 'string')
      : [],
    activeFabledIds: Array.isArray(obj.activeFabledIds)
      ? obj.activeFabledIds.filter((id): id is string => typeof id === 'string')
      : [],
    activeLoricIds: Array.isArray(obj.activeLoricIds)
      ? obj.activeLoricIds.filter((id): id is string => typeof id === 'string')
      : [],
    gmPin: typeof obj.gmPin === 'string' ? obj.gmPin.replace(/\D/g, '').slice(0, 4) : '',
    drawDeck,
    drawCursor,
    drawRevealed: Boolean(obj.drawRevealed),
    hasPendingMarionette: Boolean(obj.hasPendingMarionette),
    hasPendingLordOfTyphon: Boolean(obj.hasPendingLordOfTyphon),
    hasLilMonsta: Boolean(obj.hasLilMonsta),
    seats: obj.seats,
    dayPhase: obj.dayPhase === 'day' ? 'day' : 'night',
    dayNumber:
      typeof obj.dayNumber === 'number' && obj.dayNumber >= 1 ? Math.floor(obj.dayNumber) : 1,
    checkedNightIds: Array.isArray(obj.checkedNightIds)
      ? obj.checkedNightIds.filter((id): id is string => typeof id === 'string')
      : [],
    nominations: Array.isArray(obj.nominations) ? obj.nominations : [],
    executedTodayIndex:
      typeof obj.executedTodayIndex === 'number' ? obj.executedTodayIndex : null,
    postDrawDismissed: Boolean(obj.postDrawDismissed),
    undoStack: Array.isArray(obj.undoStack) ? obj.undoStack : [],
  };
}

export function loadSession(): GameState | null {
  try {
    const raw = getStorage()?.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeGameState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSession(state: GameState): void {
  try {
    getStorage()?.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore QuotaExceededError / Safari private mode restrictions
  }
}

export function clearSession(): void {
  try {
    getStorage()?.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedScripts(): ScriptDefinition[] {
  try {
    const raw = getStorage()?.getItem(SCRIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is ScriptDefinition =>
          Boolean(
            s &&
              typeof s.id === 'string' &&
              typeof s.name === 'string' &&
              Array.isArray(s.characterIds)
          )
      )
      .map((s) => ({
        ...s,
        characterIds: s.characterIds.filter((id): id is string => typeof id === 'string'),
      }));
  } catch {
    return [];
  }
}

export function saveSavedScripts(scripts: ScriptDefinition[]): void {
  try {
    getStorage()?.setItem(SCRIPTS_STORAGE_KEY, JSON.stringify(scripts));
  } catch {
    // Gracefully ignore storage errors
  }
}
