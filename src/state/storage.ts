import type {
  Alignment,
  BagEntry,
  DrawToken,
  GamePhase,
  GameState,
  GrimoireSnapshot,
  NominationRecord,
  ReminderAttachment,
  ScriptDefinition,
  Seat,
  SubstitutionConfig,
} from '../types/botc';
import { resolveCharacter } from '../data/catalog';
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

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function sanitizeReminders(raw: unknown): ReminderAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: ReminderAttachment[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!isPlainObject(item) || typeof item.label !== 'string' || !item.label.trim()) continue;
    out.push({
      id: typeof item.id === 'string' && item.id ? item.id : `rem_san_${i}`,
      sourceCharacterId:
        typeof item.sourceCharacterId === 'string' ? item.sourceCharacterId : 'custom',
      label: item.label,
      color: typeof item.color === 'string' ? item.color : undefined,
    });
  }
  return out;
}

function sanitizeSeats(raw: unknown): Seat[] {
  if (!Array.isArray(raw)) return [];
  const out: Seat[] = [];
  for (const item of raw) {
    if (!isPlainObject(item) || typeof item.characterId !== 'string' || !item.characterId.trim()) {
      continue;
    }
    const index = out.length;
    const alignment: Alignment = item.alignment === 'evil' ? 'evil' : 'good';
    out.push({
      index,
      name: typeof item.name === 'string' && item.name.trim() ? item.name : `Player ${index + 1}`,
      characterId: item.characterId,
      perceivedCharacterId:
        typeof item.perceivedCharacterId === 'string' && item.perceivedCharacterId.trim()
          ? item.perceivedCharacterId
          : undefined,
      alignment,
      isDead: Boolean(item.isDead),
      hasGhostVote: typeof item.hasGhostVote === 'boolean' ? item.hasGhostVote : true,
      isTraveller: Boolean(item.isTraveller),
      reminders: sanitizeReminders(item.reminders),
      notes: typeof item.notes === 'string' ? item.notes : '',
    });
  }
  return out;
}

function sanitizeBag(raw: unknown): BagEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BagEntry[] = [];
  for (const item of raw) {
    if (!isPlainObject(item) || typeof item.characterId !== 'string' || !item.characterId.trim()) {
      continue;
    }
    if (typeof item.count !== 'number' || !Number.isFinite(item.count)) continue;
    const count = Math.floor(item.count);
    if (count <= 0) continue;
    out.push({ characterId: item.characterId, count: Math.min(15, count) });
  }
  return out;
}

function sanitizeDrawDeck(raw: unknown): DrawToken[] {
  if (!Array.isArray(raw)) return [];
  const out: DrawToken[] = [];
  for (const item of raw) {
    if (
      !isPlainObject(item) ||
      typeof item.trueCharacterId !== 'string' ||
      !item.trueCharacterId.trim() ||
      typeof item.shownCharacterId !== 'string' ||
      !item.shownCharacterId.trim()
    ) {
      continue;
    }
    out.push({
      trueCharacterId: item.trueCharacterId,
      shownCharacterId: item.shownCharacterId,
      alignment: item.alignment === 'evil' ? 'evil' : 'good',
    });
  }
  return out;
}

function sanitizeNominations(raw: unknown, seatCount: number): NominationRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: NominationRecord[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    if (
      typeof item.day !== 'number' ||
      !Number.isFinite(item.day) ||
      typeof item.nominatorIndex !== 'number' ||
      !Number.isFinite(item.nominatorIndex) ||
      typeof item.nomineeIndex !== 'number' ||
      !Number.isFinite(item.nomineeIndex) ||
      typeof item.voteCount !== 'number' ||
      !Number.isFinite(item.voteCount) ||
      typeof item.votesNeeded !== 'number' ||
      !Number.isFinite(item.votesNeeded)
    ) {
      continue;
    }
    const voters = Array.isArray(item.voters)
      ? item.voters.filter(
          (v): v is number =>
            typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < seatCount
        )
      : [];
    out.push({
      id: typeof item.id === 'string' && item.id ? item.id : `nom_san_${i}`,
      day: Math.max(1, Math.floor(item.day)),
      nominatorIndex: Math.floor(item.nominatorIndex),
      nomineeIndex: Math.floor(item.nomineeIndex),
      voters,
      voteCount: item.voteCount,
      votesNeeded: Math.max(0, Math.floor(item.votesNeeded)),
      isOnTheBlock: Boolean(item.isOnTheBlock),
      demonVoted: typeof item.demonVoted === 'boolean' ? item.demonVoted : undefined,
      minionNominated: typeof item.minionNominated === 'boolean' ? item.minionNominated : undefined,
      isStorytellerTarget:
        typeof item.isStorytellerTarget === 'boolean' ? item.isStorytellerTarget : undefined,
      resolvedByExecution:
        typeof item.resolvedByExecution === 'boolean' ? item.resolvedByExecution : undefined,
      departedNominatorName:
        typeof item.departedNominatorName === 'string' ? item.departedNominatorName : undefined,
    });
  }
  return out;
}

function sanitizeSubstitutions(raw: unknown): SubstitutionConfig {
  if (!isPlainObject(raw)) return {};
  const out: SubstitutionConfig = {};
  if (typeof raw.drunkPerceivedId === 'string' && raw.drunkPerceivedId.trim()) {
    out.drunkPerceivedId = raw.drunkPerceivedId;
  }
  if (typeof raw.lunaticPerceivedId === 'string' && raw.lunaticPerceivedId.trim()) {
    out.lunaticPerceivedId = raw.lunaticPerceivedId;
  }
  return out;
}

function sanitizeUndoStack(raw: unknown): GrimoireSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: GrimoireSnapshot[] = [];
  for (const item of raw) {
    if (!isPlainObject(item) || !Array.isArray(item.seats)) continue;
    const seats = sanitizeSeats(item.seats);
    const dayNumber =
      typeof item.dayNumber === 'number' && Number.isFinite(item.dayNumber) && item.dayNumber >= 1
        ? Math.floor(item.dayNumber)
        : 1;
    const executedTodayIndex =
      typeof item.executedTodayIndex === 'number' &&
      Number.isFinite(item.executedTodayIndex) &&
      item.executedTodayIndex >= 0 &&
      item.executedTodayIndex < seats.length
        ? Math.floor(item.executedTodayIndex)
        : null;
    out.push({
      seats,
      seatNames: Array.isArray(item.seatNames)
        ? item.seatNames.filter((n): n is string => typeof n === 'string')
        : seats.map((s) => s.name),
      dayPhase: item.dayPhase === 'day' ? 'day' : 'night',
      dayNumber,
      checkedNightIds: Array.isArray(item.checkedNightIds)
        ? item.checkedNightIds.filter((id): id is string => typeof id === 'string')
        : [],
      nominations: sanitizeNominations(item.nominations, seats.length),
      executedTodayIndex,
      executedDiedToday: Boolean(item.executedDiedToday),
      startingOutsiderCount:
        typeof item.startingOutsiderCount === 'number' &&
        Number.isFinite(item.startingOutsiderCount) &&
        item.startingOutsiderCount >= 0
          ? Math.floor(item.startingOutsiderCount)
          : 0,
      dismissedPostDrawTypes: Array.isArray(item.dismissedPostDrawTypes)
        ? item.dismissedPostDrawTypes.filter((t): t is string => typeof t === 'string')
        : [],
      demonBluffs: Array.isArray(item.demonBluffs)
        ? item.demonBluffs.filter((id): id is string => typeof id === 'string')
        : [],
      activeFabledIds: Array.isArray(item.activeFabledIds)
        ? item.activeFabledIds.filter((id): id is string => typeof id === 'string')
        : [],
      activeLoricIds: Array.isArray(item.activeLoricIds)
        ? item.activeLoricIds.filter((id): id is string => typeof id === 'string')
        : [],
      hasPendingMarionette: Boolean(item.hasPendingMarionette),
      hasPendingLordOfTyphon: Boolean(item.hasPendingLordOfTyphon),
      hasLilMonsta: Boolean(item.hasLilMonsta),
    });
  }
  return out;
}

export function sanitizeGameState(raw: unknown): GameState | null {
  if (!isPlainObject(raw)) return null;
  const obj = raw as Partial<GameState>;
  if (obj.schemaVersion !== 1) return null;
  if (typeof obj.phase !== 'string' || !VALID_PHASES.has(obj.phase as GamePhase)) return null;
  if (!Array.isArray(obj.seats) || !Array.isArray(obj.bag)) return null;

  const base = createInitialState();
  const activeScript =
    isPlainObject(obj.activeScript) &&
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

  const seats = sanitizeSeats(obj.seats);
  const bag = sanitizeBag(obj.bag);
  const drawDeck = sanitizeDrawDeck(obj.drawDeck);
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
  if ((obj.phase === 'grimoire' || obj.phase === 'unlock') && (!activeScript || seats.length === 0)) {
    return null;
  }

  const customChars = activeScript?.customCharacters ?? [];
  const defaultOutsiderCount = seats.filter(
    (s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider'
  ).length;

  const dayNumber =
    typeof obj.dayNumber === 'number' && Number.isFinite(obj.dayNumber) && obj.dayNumber >= 1
      ? Math.floor(obj.dayNumber)
      : 1;

  const executedTodayIndex =
    typeof obj.executedTodayIndex === 'number' &&
    Number.isFinite(obj.executedTodayIndex) &&
    obj.executedTodayIndex >= 0 &&
    obj.executedTodayIndex < seats.length
      ? Math.floor(obj.executedTodayIndex)
      : null;

  return {
    ...base,
    schemaVersion: 1,
    phase: obj.phase as GamePhase,
    activeScript,
    playerCount:
      typeof obj.playerCount === 'number' &&
      Number.isFinite(obj.playerCount) &&
      obj.playerCount >= 5 &&
      obj.playerCount <= 15
        ? Math.round(obj.playerCount)
        : base.playerCount,
    seatNames: Array.isArray(obj.seatNames)
      ? obj.seatNames.filter((n): n is string => typeof n === 'string')
      : base.seatNames,
    bag,
    substitutions: sanitizeSubstitutions(obj.substitutions),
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
    seats,
    dayPhase: obj.dayPhase === 'day' ? 'day' : 'night',
    dayNumber,
    checkedNightIds: Array.isArray(obj.checkedNightIds)
      ? obj.checkedNightIds.filter((id): id is string => typeof id === 'string')
      : [],
    nominations: sanitizeNominations(obj.nominations, seats.length),
    executedTodayIndex,
    executedDiedToday: Boolean(obj.executedDiedToday),
    startingOutsiderCount:
      typeof obj.startingOutsiderCount === 'number' &&
      Number.isFinite(obj.startingOutsiderCount) &&
      obj.startingOutsiderCount >= 0
        ? Math.floor(obj.startingOutsiderCount)
        : defaultOutsiderCount,
    postDrawDismissed: Boolean(obj.postDrawDismissed),
    dismissedPostDrawTypes: Array.isArray(obj.dismissedPostDrawTypes)
      ? obj.dismissedPostDrawTypes.filter((t): t is string => typeof t === 'string')
      : [],
    undoStack: sanitizeUndoStack(obj.undoStack),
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
            isPlainObject(s) &&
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
