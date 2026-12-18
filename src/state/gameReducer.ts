import type {
  Alignment,
  DrawToken,
  Edition,
  GameState,
  GrimoireSnapshot,
  NominationRecord,
  ScriptDefinition,
  Seat,
} from '../types/botc';
import { defaultAlignmentForTeam } from '../types/botc';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { autoBuildBalancedBag, buildDrawDeck, pickDemonBluffs } from '../engine/bagBuilder';

const MAX_UNDO = 30;

function defaultSeatNames(count: number, prev: string[] = []): string[] {
  return Array.from({ length: count }, (_, i) => prev[i] || `Player ${i + 1}`);
}

export function createInitialState(): GameState {
  return {
    schemaVersion: 1,
    phase: 'home',
    activeScript: null,
    playerCount: 8,
    seatNames: defaultSeatNames(8),
    bag: [],
    substitutions: {},
    demonBluffs: [],
    activeFabledIds: [],
    activeLoricIds: [],
    gmPin: '',
    drawDeck: [],
    drawCursor: 0,
    drawRevealed: false,
    hasPendingMarionette: false,
    hasPendingLordOfTyphon: false,
    hasLilMonsta: false,
    seats: [],
    dayPhase: 'night',
    dayNumber: 1,
    checkedNightIds: [],
    nominations: [],
    executedTodayIndex: null,
    postDrawDismissed: false,
    undoStack: [],
  };
}

function captureSnapshot(state: GameState): GrimoireSnapshot {
  return {
    seats: state.seats.map((s) => ({ ...s, reminders: [...s.reminders] })),
    dayPhase: state.dayPhase,
    dayNumber: state.dayNumber,
    checkedNightIds: [...state.checkedNightIds],
    nominations: state.nominations.map((n) => ({ ...n, voters: [...n.voters] })),
    executedTodayIndex: state.executedTodayIndex,
    demonBluffs: [...state.demonBluffs],
    activeFabledIds: [...state.activeFabledIds],
    activeLoricIds: [...state.activeLoricIds],
    hasPendingMarionette: state.hasPendingMarionette,
    hasPendingLordOfTyphon: state.hasPendingLordOfTyphon,
    hasLilMonsta: state.hasLilMonsta,
  };
}

function pushUndo(state: GameState): GrimoireSnapshot[] {
  const next = [...state.undoStack, captureSnapshot(state)];
  return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
}

function createSeatsFromDeck(deck: DrawToken[], seatNames: string[]): Seat[] {
  return deck.map((token, index) => {
    const reminders = [];
    if (token.trueCharacterId === 'drunk') {
      reminders.push({
        id: `rem_drunk_${index}`,
        sourceCharacterId: 'drunk',
        label: 'Is the Drunk',
      });
    }
    return {
      index,
      name: seatNames[index]?.trim() || `Player ${index + 1}`,
      characterId: token.trueCharacterId,
      perceivedCharacterId:
        token.shownCharacterId !== token.trueCharacterId ? token.shownCharacterId : undefined,
      alignment: token.alignment,
      isDead: false,
      hasGhostVote: true,
      isTraveller: false,
      reminders,
      notes: '',
    };
  });
}

function reindexSeats(seats: Seat[]): Seat[] {
  return seats.map((s, index) => ({ ...s, index }));
}

function remapSeatReferences(
  nominations: NominationRecord[],
  executedTodayIndex: number | null,
  mapIndex: (oldIdx: number) => number | null
): { nominations: NominationRecord[]; executedTodayIndex: number | null } {
  const mappedNoms: NominationRecord[] = [];
  for (const n of nominations) {
    const nominatorIndex = mapIndex(n.nominatorIndex);
    const nomineeIndex = mapIndex(n.nomineeIndex);
    if (nominatorIndex === null || nomineeIndex === null) continue;
    const voters = n.voters
      .map((v) => mapIndex(v))
      .filter((v): v is number => v !== null);
    mappedNoms.push({
      ...n,
      nominatorIndex,
      nomineeIndex,
      voters,
    });
  }
  const nextExecuted =
    executedTodayIndex !== null ? mapIndex(executedTodayIndex) : null;
  return { nominations: mappedNoms, executedTodayIndex: nextExecuted };
}

export type GameAction =
  | { type: 'GO_HOME' }
  | { type: 'SELECT_SCRIPT'; script: ScriptDefinition }
  | { type: 'SELECT_EDITION_MIX'; editions: Edition[]; name?: string }
  | { type: 'SET_PLAYER_COUNT'; count: number }
  | { type: 'SET_SEAT_NAME'; index: number; name: string }
  | { type: 'AUTO_BUILD_BAG'; forceRoleIds?: string[] }
  | { type: 'SET_BAG_COUNT'; characterId: string; count: number }
  | { type: 'SET_SUBSTITUTION'; kind: 'drunk' | 'lunatic'; perceivedId: string | undefined }
  | { type: 'SET_BLUFFS'; bluffs: string[] }
  | { type: 'TOGGLE_FABLED'; id: string }
  | { type: 'TOGGLE_LORIC'; id: string }
  | { type: 'SET_GM_PIN'; pin: string }
  | { type: 'START_ROLE_DRAW' }
  | { type: 'JUMP_TO_GRIMOIRE' }
  | { type: 'REVEAL_CURRENT_DRAW' }
  | { type: 'HIDE_AND_ADVANCE_DRAW' }
  | { type: 'UNLOCK_GRIMOIRE' }
  | { type: 'OPEN_PLAYER_SCRIPT' }
  | { type: 'ABORT_DRAW' }
  | { type: 'TOGGLE_DEAD'; seatIndex: number }
  | { type: 'TOGGLE_GHOST_VOTE'; seatIndex: number }
  | { type: 'ADD_REMINDER'; seatIndex: number; label: string; sourceCharacterId?: string; color?: string }
  | { type: 'REMOVE_REMINDER'; seatIndex: number; reminderId: string }
  | { type: 'CHANGE_SEAT_ROLE'; seatIndex: number; characterId: string; resetAlignment?: boolean }
  | { type: 'SET_PERCEIVED_ROLE'; seatIndex: number; perceivedCharacterId: string | undefined }
  | { type: 'FLIP_ALIGNMENT'; seatIndex: number; alignment?: Alignment }
  | { type: 'SET_SEAT_NOTES'; seatIndex: number; notes: string }
  | { type: 'SWAP_SEATS'; indexA: number; indexB: number }
  | { type: 'ADD_TRAVELLER'; characterId: string; name: string; alignment: Alignment; insertAt?: number }
  | { type: 'REMOVE_TRAVELLER'; seatIndex: number }
  | { type: 'ASSIGN_MARIONETTE'; seatIndex: number }
  | { type: 'DISMISS_POST_DRAW' }
  | { type: 'ADVANCE_PHASE' }
  | { type: 'SET_PHASE_DAY_NIGHT'; dayPhase: 'night' | 'day'; dayNumber: number }
  | { type: 'TOGGLE_NIGHT_CHECK'; stepId: string }
  | { type: 'LOG_NOMINATION'; nominatorIndex: number; nomineeIndex: number; voters: number[] }
  | { type: 'CLEAR_NOMINATIONS' }
  | { type: 'EXECUTE_SEAT'; seatIndex: number }
  | { type: 'EXILE_TRAVELLER'; seatIndex: number }
  | { type: 'RESTORE_ALL_GHOST_VOTES' }
  | { type: 'UNDO' }
  | { type: 'NEW_GAME'; keepScript: boolean; keepNames: boolean }
  | { type: 'IMPORT_SESSION'; session: GameState };

export function computeVoteWeight(seat: Seat, allSeats: Seat[]): number {
  const bureaucratAlive = allSeats.some((s) => s.characterId === 'bureaucrat' && !s.isDead);
  const thiefAlive = allSeats.some((s) => s.characterId === 'thief' && !s.isDead);

  if (bureaucratAlive && seat.reminders.some((r) => r.label.toLowerCase() === '3 votes')) {
    return 3;
  }
  if (thiefAlive && seat.reminders.some((r) => r.label.toLowerCase() === 'negative vote')) {
    return -1;
  }
  if (
    seat.characterId === 'banshee' &&
    seat.isDead &&
    seat.reminders.some((r) => r.label.toLowerCase() === 'has ability')
  ) {
    return 2;
  }
  return 1;
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  const customChars = state.activeScript?.customCharacters ?? [];

  switch (action.type) {
    case 'GO_HOME':
      return { ...state, phase: 'home' };

    case 'SELECT_SCRIPT': {
      const auto = autoBuildBalancedBag(
        action.script.characterIds,
        state.playerCount,
        [...(action.script.fabledIds ?? []), ...(action.script.loricIds ?? [])],
        action.script.customCharacters ?? []
      );
      return {
        ...state,
        phase: 'setup',
        activeScript: action.script,
        activeFabledIds: action.script.fabledIds ? [...action.script.fabledIds] : [],
        activeLoricIds: action.script.loricIds ? [...action.script.loricIds] : [],
        bag: auto.bag,
        demonBluffs: auto.bluffs,
        substitutions: auto.substitutions,
        hasLilMonsta: auto.hasLilMonsta,
        seats: [],
        drawDeck: [],
        drawCursor: 0,
        drawRevealed: false,
        undoStack: [],
      };
    }

    case 'SELECT_EDITION_MIX': {
      const editions: Edition[] = action.editions.length ? action.editions : ['tb'];
      const chars = getCharactersByEditions(editions);
      const labelMap: Record<string, string> = {
        tb: 'Trouble Brewing',
        bmr: 'Bad Moon Rising',
        snv: 'Sects & Violets',
        carousel: 'The Carousel',
      };
      const defaultName =
        editions.length === 4
          ? 'All Editions & Expansions'
          : editions.map((e) => labelMap[e] ?? e).join(' + ');
      const script: ScriptDefinition = {
        id: `mix_${editions.slice().sort().join('_')}`,
        name: action.name || defaultName,
        description: `Combined pool of ${chars.length} characters across selected editions.`,
        editionTag: 'Edition Mix',
        characterIds: chars.map((c) => c.id),
        isBuiltIn: false,
      };
      const auto = autoBuildBalancedBag(script.characterIds, state.playerCount);
      return {
        ...state,
        phase: 'setup',
        activeScript: script,
        activeFabledIds: [],
        activeLoricIds: [],
        bag: auto.bag,
        demonBluffs: auto.bluffs,
        substitutions: auto.substitutions,
        hasLilMonsta: auto.hasLilMonsta,
        seats: [],
        drawDeck: [],
        drawCursor: 0,
        drawRevealed: false,
        undoStack: [],
      };
    }

    case 'SET_PLAYER_COUNT': {
      const count = Math.max(5, Math.min(15, Math.round(action.count)));
      const seatNames = defaultSeatNames(count, state.seatNames);
      return { ...state, playerCount: count, seatNames };
    }

    case 'SET_SEAT_NAME': {
      const seatNames = [...state.seatNames];
      seatNames[action.index] = action.name;
      const seats = state.seats.map((s) =>
        s.index === action.index ? { ...s, name: action.name } : s
      );
      return { ...state, seatNames, seats };
    }

    case 'AUTO_BUILD_BAG': {
      if (!state.activeScript) return state;
      const auto = autoBuildBalancedBag(
        state.activeScript.characterIds,
        state.playerCount,
        [...state.activeFabledIds, ...state.activeLoricIds],
        customChars,
        { forceRoleIds: action.forceRoleIds }
      );
      return {
        ...state,
        bag: auto.bag,
        demonBluffs: auto.bluffs,
        substitutions: auto.substitutions,
        hasLilMonsta: auto.hasLilMonsta,
      };
    }

    case 'SET_BAG_COUNT': {
      const count = Math.max(0, Math.min(15, action.count));
      const existing = state.bag.find((b) => b.characterId === action.characterId);
      let nextBag = state.bag.filter((b) => b.characterId !== action.characterId);
      if (count > 0) {
        nextBag = existing
          ? state.bag.map((b) => (b.characterId === action.characterId ? { ...b, count } : b))
          : [...nextBag, { characterId: action.characterId, count }];
      }
      const nextSubs = { ...state.substitutions };
      if (action.characterId === 'drunk' && count === 0) delete nextSubs.drunkPerceivedId;
      if (action.characterId === 'lunatic' && count === 0) delete nextSubs.lunaticPerceivedId;
      const nextBluffs =
        count > 0 && !state.activeLoricIds.includes('pope')
          ? state.demonBluffs.filter((id) => id !== action.characterId)
          : state.demonBluffs;
      return { ...state, bag: nextBag, substitutions: nextSubs, demonBluffs: nextBluffs };
    }

    case 'SET_SUBSTITUTION': {
      const nextSubs = { ...state.substitutions };
      if (action.kind === 'drunk') nextSubs.drunkPerceivedId = action.perceivedId;
      else nextSubs.lunaticPerceivedId = action.perceivedId;
      const nextBluffs =
        action.kind === 'drunk' && action.perceivedId
          ? state.demonBluffs.filter((id) => id !== action.perceivedId)
          : state.demonBluffs;
      return { ...state, substitutions: nextSubs, demonBluffs: nextBluffs };
    }

    case 'SET_BLUFFS': {
      const undoStack = state.phase === 'grimoire' ? pushUndo(state) : state.undoStack;
      return { ...state, demonBluffs: action.bluffs.slice(0, 3), undoStack };
    }

    case 'TOGGLE_FABLED': {
      const undoStack = state.phase === 'grimoire' ? pushUndo(state) : state.undoStack;
      const has = state.activeFabledIds.includes(action.id);
      const activeFabledIds = has
        ? state.activeFabledIds.filter((x) => x !== action.id)
        : [...state.activeFabledIds, action.id];
      return { ...state, activeFabledIds, undoStack };
    }

    case 'TOGGLE_LORIC': {
      const undoStack = state.phase === 'grimoire' ? pushUndo(state) : state.undoStack;
      const has = state.activeLoricIds.includes(action.id);
      const activeLoricIds = has
        ? state.activeLoricIds.filter((x) => x !== action.id)
        : [...state.activeLoricIds, action.id];
      return { ...state, activeLoricIds, undoStack };
    }

    case 'SET_GM_PIN':
      return { ...state, gmPin: action.pin.replace(/\D/g, '').slice(0, 4) };

    case 'START_ROLE_DRAW': {
      if (!state.activeScript || state.bag.length === 0) return state;
      const bluffs =
        state.demonBluffs.length > 0
          ? state.demonBluffs
          : state.playerCount <= 6 && !state.activeFabledIds.includes('toymaker')
            ? []
            : pickDemonBluffs(
                state.activeScript.characterIds,
                state.bag,
                state.substitutions,
                customChars
              );
      const { deck, hasMarionetteInBag, hasLordOfTyphon } = buildDrawDeck(
        state.bag,
        state.substitutions,
        state.activeScript.characterIds,
        customChars,
        bluffs
      );
      return {
        ...state,
        phase: 'draw',
        drawDeck: deck,
        drawCursor: 0,
        drawRevealed: false,
        hasPendingMarionette: hasMarionetteInBag,
        hasPendingLordOfTyphon: hasLordOfTyphon,
        demonBluffs: bluffs,
        seatNames: defaultSeatNames(deck.length, state.seatNames),
        seats: [],
        dayPhase: 'night',
        dayNumber: 1,
        checkedNightIds: [],
        nominations: [],
        executedTodayIndex: null,
        postDrawDismissed: false,
        undoStack: [],
      };
    }

    case 'JUMP_TO_GRIMOIRE': {
      if (!state.activeScript || state.bag.length === 0) return state;
      const { deck, hasMarionetteInBag, hasLordOfTyphon } = buildDrawDeck(
        state.bag,
        state.substitutions,
        state.activeScript.characterIds,
        customChars,
        state.demonBluffs
      );
      const seatNames = defaultSeatNames(deck.length, state.seatNames);
      const seats = createSeatsFromDeck(deck, seatNames);
      return {
        ...state,
        phase: 'grimoire',
        drawDeck: deck,
        drawCursor: deck.length,
        drawRevealed: false,
        hasPendingMarionette: hasMarionetteInBag,
        hasPendingLordOfTyphon: hasLordOfTyphon,
        seatNames,
        seats,
        dayPhase: 'night',
        dayNumber: 1,
        checkedNightIds: [],
        nominations: [],
        executedTodayIndex: null,
        postDrawDismissed: false,
        undoStack: [],
      };
    }

    case 'REVEAL_CURRENT_DRAW':
      return { ...state, drawRevealed: true };

    case 'HIDE_AND_ADVANCE_DRAW': {
      const nextCursor = state.drawCursor + 1;
      if (nextCursor >= state.drawDeck.length) {
        const seats = createSeatsFromDeck(state.drawDeck, state.seatNames);
        return {
          ...state,
          drawCursor: nextCursor,
          drawRevealed: false,
          seats,
          phase: 'unlock',
        };
      }
      return {
        ...state,
        drawCursor: nextCursor,
        drawRevealed: false,
      };
    }

    case 'ABORT_DRAW':
      return {
        ...state,
        phase: 'setup',
        drawDeck: [],
        drawCursor: 0,
        drawRevealed: false,
      };

    case 'UNLOCK_GRIMOIRE':
      return { ...state, phase: 'grimoire' };

    case 'OPEN_PLAYER_SCRIPT':
      return { ...state, phase: 'player-script' };

    case 'TOGGLE_DEAD': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, isDead: !s.isDead, hasGhostVote: !s.isDead ? true : s.hasGhostVote }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'TOGGLE_GHOST_VOTE': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex ? { ...s, hasGhostVote: !s.hasGhostVote } : s
      );
      return { ...state, seats, undoStack };
    }

    case 'ADD_REMINDER': {
      const undoStack = pushUndo(state);
      const reminderId = `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? {
              ...s,
              reminders: [
                ...s.reminders,
                {
                  id: reminderId,
                  label: action.label,
                  sourceCharacterId: action.sourceCharacterId,
                  color: action.color,
                },
              ],
            }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'REMOVE_REMINDER': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, reminders: s.reminders.filter((r) => r.id !== action.reminderId) }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'CHANGE_SEAT_ROLE': {
      const undoStack = pushUndo(state);
      const nextChar = resolveCharacter(action.characterId, customChars);
      const seats = state.seats.map((s) => {
        if (s.index !== action.seatIndex) return s;
        return {
          ...s,
          characterId: action.characterId,
          alignment:
            action.resetAlignment && nextChar
              ? defaultAlignmentForTeam(nextChar.team)
              : s.alignment,
        };
      });
      return { ...state, seats, undoStack };
    }

    case 'SET_PERCEIVED_ROLE': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, perceivedCharacterId: action.perceivedCharacterId }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'FLIP_ALIGNMENT': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? {
              ...s,
              alignment: action.alignment ?? (s.alignment === 'good' ? 'evil' : 'good'),
            }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'SET_SEAT_NOTES': {
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex ? { ...s, notes: action.notes } : s
      );
      return { ...state, seats };
    }

    case 'SWAP_SEATS': {
      if (
        action.indexA === action.indexB ||
        action.indexA < 0 ||
        action.indexB < 0 ||
        action.indexA >= state.seats.length ||
        action.indexB >= state.seats.length
      ) {
        return state;
      }
      const undoStack = pushUndo(state);
      const next = [...state.seats];
      const tmp = next[action.indexA];
      next[action.indexA] = next[action.indexB];
      next[action.indexB] = tmp;
      const reindexed = reindexSeats(next);
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (idx) => {
          if (idx === action.indexA) return action.indexB;
          if (idx === action.indexB) return action.indexA;
          return idx;
        }
      );
      return {
        ...state,
        seats: reindexed,
        seatNames: reindexed.map((s) => s.name),
        nominations: remapped.nominations,
        executedTodayIndex: remapped.executedTodayIndex,
        undoStack,
      };
    }

    case 'ADD_TRAVELLER': {
      const undoStack = pushUndo(state);
      const newSeat: Seat = {
        index: state.seats.length,
        name: action.name.trim() || `Traveller ${state.seats.length + 1}`,
        characterId: action.characterId,
        alignment: action.alignment,
        isDead: false,
        hasGhostVote: true,
        isTraveller: true,
        reminders: [],
        notes: '',
      };
      const next = [...state.seats];
      const insertIdx =
        action.insertAt !== undefined
          ? Math.max(0, Math.min(next.length, action.insertAt))
          : next.length;
      next.splice(insertIdx, 0, newSeat);
      const reindexed = reindexSeats(next);
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (idx) => (idx >= insertIdx ? idx + 1 : idx)
      );
      return {
        ...state,
        seats: reindexed,
        seatNames: reindexed.map((s) => s.name),
        nominations: remapped.nominations,
        executedTodayIndex: remapped.executedTodayIndex,
        undoStack,
      };
    }

    case 'REMOVE_TRAVELLER': {
      const undoStack = pushUndo(state);
      const next = reindexSeats(state.seats.filter((s) => s.index !== action.seatIndex));
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (idx) => {
          if (idx === action.seatIndex) return null;
          return idx > action.seatIndex ? idx - 1 : idx;
        }
      );
      return {
        ...state,
        seats: next,
        seatNames: next.map((s) => s.name),
        nominations: remapped.nominations,
        executedTodayIndex: remapped.executedTodayIndex,
        undoStack,
      };
    }

    case 'ASSIGN_MARIONETTE': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) => {
        if (s.index !== action.seatIndex) return s;
        const alreadyHasReminder = s.reminders.some((r) => r.label === 'Is the Marionette');
        return {
          ...s,
          perceivedCharacterId: s.perceivedCharacterId ?? s.characterId,
          characterId: 'marionette',
          alignment: 'evil' as Alignment,
          reminders: alreadyHasReminder
            ? s.reminders
            : [
                ...s.reminders,
                {
                  id: `rem_marionette_${Date.now()}`,
                  sourceCharacterId: 'marionette',
                  label: 'Is the Marionette',
                },
              ],
        };
      });
      return {
        ...state,
        seats,
        hasPendingMarionette: false,
        undoStack,
      };
    }

    case 'DISMISS_POST_DRAW':
      return { ...state, postDrawDismissed: true };

    case 'ADVANCE_PHASE': {
      const undoStack = pushUndo(state);
      if (state.dayPhase === 'night') {
        return {
          ...state,
          dayPhase: 'day',
          executedTodayIndex: null,
          undoStack,
        };
      }
      return {
        ...state,
        dayPhase: 'night',
        dayNumber: state.dayNumber + 1,
        checkedNightIds: [],
        executedTodayIndex: null,
        undoStack,
      };
    }

    case 'SET_PHASE_DAY_NIGHT': {
      const undoStack = pushUndo(state);
      return {
        ...state,
        dayPhase: action.dayPhase,
        dayNumber: Math.max(1, action.dayNumber),
        checkedNightIds: action.dayPhase === 'night' ? [] : state.checkedNightIds,
        undoStack,
      };
    }

    case 'TOGGLE_NIGHT_CHECK': {
      const has = state.checkedNightIds.includes(action.stepId);
      const checkedNightIds = has
        ? state.checkedNightIds.filter((id) => id !== action.stepId)
        : [...state.checkedNightIds, action.stepId];
      return { ...state, checkedNightIds };
    }

    case 'LOG_NOMINATION': {
      const undoStack = pushUndo(state);
      const aliveCount = state.seats.filter((s) => !s.isDead).length;
      const hasAliveVoudon = state.seats.some((s) => s.characterId === 'voudon' && !s.isDead);
      const votesNeeded = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);
      const voteCount = action.voters.reduce((sum, idx) => {
        const voterSeat = state.seats[idx];
        return sum + (voterSeat ? computeVoteWeight(voterSeat, state.seats) : 1);
      }, 0);

      const todayNoms = state.nominations.filter((n) => n.day === state.dayNumber);
      const highestToday = todayNoms.reduce(
        (max, n) => (n.voteCount >= n.votesNeeded ? Math.max(max, n.voteCount) : max),
        0
      );

      let isOnTheBlock = false;
      let updatedPrevious = state.nominations;

      if (voteCount >= votesNeeded && voteCount > highestToday) {
        isOnTheBlock = true;
        updatedPrevious = state.nominations.map((n) =>
          n.day === state.dayNumber ? { ...n, isOnTheBlock: false } : n
        );
      } else if (voteCount >= votesNeeded && voteCount === highestToday && highestToday > 0) {
        // Tie clears the block
        updatedPrevious = state.nominations.map((n) =>
          n.day === state.dayNumber ? { ...n, isOnTheBlock: false } : n
        );
      }

      const record: NominationRecord = {
        id: `nom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        day: state.dayNumber,
        nominatorIndex: action.nominatorIndex,
        nomineeIndex: action.nomineeIndex,
        voters: [...action.voters],
        voteCount,
        votesNeeded,
        isOnTheBlock,
      };

      // Mark spent ghost votes for dead voters (unless Voudon is alive: dead don't spend vote tokens)
      const seats = hasAliveVoudon
        ? state.seats
        : state.seats.map((s) =>
            s.isDead && action.voters.includes(s.index) ? { ...s, hasGhostVote: false } : s
          );

      return {
        ...state,
        seats,
        nominations: [...updatedPrevious, record],
        undoStack,
      };
    }

    case 'CLEAR_NOMINATIONS': {
      const undoStack = pushUndo(state);
      return {
        ...state,
        nominations: state.nominations.filter((n) => n.day !== state.dayNumber),
        undoStack,
      };
    }

    case 'EXECUTE_SEAT': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex ? { ...s, isDead: true } : s
      );
      return {
        ...state,
        seats,
        executedTodayIndex: action.seatIndex,
        undoStack,
      };
    }

    case 'EXILE_TRAVELLER': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex ? { ...s, isDead: true } : s
      );
      return {
        ...state,
        seats,
        undoStack,
      };
    }

    case 'RESTORE_ALL_GHOST_VOTES': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) => (s.isDead ? { ...s, hasGhostVote: true } : s));
      return {
        ...state,
        seats,
        undoStack,
      };
    }

    case 'UNDO': {
      if (state.undoStack.length === 0) return state;
      const last = state.undoStack[state.undoStack.length - 1];
      return {
        ...state,
        ...last,
        undoStack: state.undoStack.slice(0, -1),
      };
    }

    case 'NEW_GAME': {
      const fresh = createInitialState();
      if (!action.keepScript || !state.activeScript) {
        return {
          ...fresh,
          playerCount: state.playerCount,
          seatNames: action.keepNames ? [...state.seatNames] : defaultSeatNames(state.playerCount),
        };
      }
      const auto = autoBuildBalancedBag(
        state.activeScript.characterIds,
        state.playerCount,
        state.activeFabledIds,
        state.activeScript.customCharacters ?? []
      );
      return {
        ...fresh,
        phase: 'setup',
        activeScript: state.activeScript,
        activeFabledIds: [...state.activeFabledIds],
        activeLoricIds: [...state.activeLoricIds],
        playerCount: state.playerCount,
        seatNames: action.keepNames ? [...state.seatNames] : defaultSeatNames(state.playerCount),
        bag: auto.bag,
        demonBluffs: auto.bluffs,
        substitutions: auto.substitutions,
        hasLilMonsta: auto.hasLilMonsta,
      };
    }

    case 'IMPORT_SESSION':
      return {
        ...createInitialState(),
        ...action.session,
        schemaVersion: 1,
        undoStack: [],
      };

    default:
      return state;
  }
}
