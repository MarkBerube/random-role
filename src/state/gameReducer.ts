import type {
  Alignment,
  DrawToken,
  Edition,
  GameLogEntry,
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
const MAX_GAME_LOG = 200;

function appendLog(
  state: GameState,
  kind: GameLogEntry['kind'],
  text: string,
  overridePhase?: { dayPhase: 'night' | 'day'; dayNumber: number }
): GameLogEntry[] {
  const entry: GameLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dayPhase: overridePhase?.dayPhase ?? state.dayPhase,
    dayNumber: overridePhase?.dayNumber ?? state.dayNumber,
    kind,
    text,
  };
  const next = [...state.gameLog, entry];
  return next.length > MAX_GAME_LOG ? next.slice(next.length - MAX_GAME_LOG) : next;
}

function defaultSeatNames(count: number, prev: string[] = []): string[] {
  return Array.from({ length: count }, (_, i) => prev[i] || `Player ${i + 1}`);
}

export function isSeatDroisoned(seat: Seat): boolean {
  // Beggar is always sober & healthy per Trouble Brewing rules
  if (seat.characterId === 'beggar') return false;
  const baristaSober = seat.reminders.some((r) => {
    const l = r.label.toLowerCase();
    return l.includes('sober') && l.includes('healthy');
  });
  if (baristaSober) return false;
  return seat.reminders.some((r) => {
    const l = r.label.toLowerCase();
    if (l === 'is the drunk' || l === 'is the marionette' || l === 'everyone is drunk') return false;
    return l.includes('poison') || l.includes('drunk');
  });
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
    executedDiedToday: false,
    startingOutsiderCount: 0,
    postDrawDismissed: false,
    dismissedPostDrawTypes: [],
    gameLog: [],
    undoStack: [],
    redoStack: [],
  };
}

function captureSnapshot(state: GameState): GrimoireSnapshot {
  return {
    seats: state.seats.map((s) => ({ ...s, reminders: [...s.reminders] })),
    seatNames: [...state.seatNames],
    dayPhase: state.dayPhase,
    dayNumber: state.dayNumber,
    checkedNightIds: [...state.checkedNightIds],
    nominations: state.nominations.map((n) => ({ ...n, voters: [...n.voters] })),
    executedTodayIndex: state.executedTodayIndex,
    executedDiedToday: state.executedDiedToday,
    startingOutsiderCount: state.startingOutsiderCount,
    dismissedPostDrawTypes: [...state.dismissedPostDrawTypes],
    demonBluffs: [...state.demonBluffs],
    activeFabledIds: [...state.activeFabledIds],
    activeLoricIds: [...state.activeLoricIds],
    hasPendingMarionette: state.hasPendingMarionette,
    hasPendingLordOfTyphon: state.hasPendingLordOfTyphon,
    hasLilMonsta: state.hasLilMonsta,
    gameLog: [...state.gameLog],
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
  mapIndex: (oldIdx: number) => number | null,
  departedSeat?: Seat
): { nominations: NominationRecord[]; executedTodayIndex: number | null } {
  const mappedNoms: NominationRecord[] = [];
  for (const n of nominations) {
    const nextNominee = n.isStorytellerTarget ? -1 : mapIndex(n.nomineeIndex);
    if (!n.isStorytellerTarget && nextNominee === null) continue;

    let nextNominator: number;
    let departedNominatorName = n.departedNominatorName;
    if (n.nominatorIndex < 0) {
      nextNominator = -1;
    } else {
      const mapped = mapIndex(n.nominatorIndex);
      if (mapped === null) {
        // Preserve alive non-Traveller nomination (and On-the-Block status) even if the Traveller nominator left
        nextNominator = -1;
        departedNominatorName = departedSeat?.name ?? departedNominatorName ?? 'Departed Traveller';
      } else {
        nextNominator = mapped;
      }
    }

    const voters = n.voters
      .map((v) => mapIndex(v))
      .filter((v): v is number => v !== null);
    mappedNoms.push({
      ...n,
      nominatorIndex: nextNominator,
      nomineeIndex: nextNominee ?? -1,
      voters,
      departedNominatorName,
    });
  }
  const nextExecuted =
    executedTodayIndex !== null ? mapIndex(executedTodayIndex) : null;
  return { nominations: mappedNoms, executedTodayIndex: nextExecuted };
}

function resolveStartBluffs(
  state: GameState,
  deckSize: number,
  customChars: ReturnType<typeof getCharactersByEditions>
): string[] {
  if (!state.activeScript) return [];
  const hasAtheist = state.bag.some((b) => b.characterId === 'atheist' && b.count > 0);
  if (hasAtheist) return [];
  const hasSummoner = state.bag.some((b) => b.characterId === 'summoner' && b.count > 0);
  const hasPope = state.activeLoricIds.includes('pope');
  // 5–6p core rule (all editions): 0 bluffs unless Toymaker or Summoner is active
  if (deckSize <= 6 && !state.activeFabledIds.includes('toymaker') && !hasSummoner) {
    return [];
  }
  if (state.demonBluffs.length > 0) return state.demonBluffs;
  return pickDemonBluffs(
    state.activeScript.characterIds,
    state.bag,
    state.substitutions,
    customChars,
    3,
    hasPope
  );
}

export type GameAction =
  | { type: 'GO_HOME' }
  | { type: 'SELECT_SCRIPT'; script: ScriptDefinition }
  | { type: 'SELECT_EDITION_MIX'; editions: Edition[]; name?: string }
  | { type: 'SET_PLAYER_COUNT'; count: number }
  | { type: 'SET_SEAT_NAME'; index: number; name: string }
  | { type: 'APPLY_ROSTER'; names: string[] }
  | { type: 'SHUFFLE_SEAT_NAMES' }
  | { type: 'ROTATE_SEATS'; direction: 'cw' | 'ccw' }
  | { type: 'MOVE_SEAT'; fromIndex: number; toIndex: number }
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
  | { type: 'SET_MAD_ROLE'; seatIndex: number; madCharacterId: string | undefined }
  | { type: 'SET_ABILITY_ROLE'; seatIndex: number; abilityCharacterId: string | undefined }
  | { type: 'FLIP_ALIGNMENT'; seatIndex: number; alignment?: Alignment }
  | { type: 'SET_SEAT_NOTES'; seatIndex: number; notes: string }
  | { type: 'SWAP_SEATS'; indexA: number; indexB: number }
  | {
      type: 'SWAP_CHARACTERS';
      seatA: number;
      seatB: number;
      swapAlignments?: boolean;
      poisonSeatB?: boolean;
      sourceCharacterId?: string;
    }
  | { type: 'FANG_GU_JUMP'; oldDemonIndex: number; newDemonIndex: number }
  | { type: 'IMP_STARPASS'; oldDemonIndex: number; newDemonIndex: number }
  | { type: 'ADD_TRAVELLER'; characterId: string; name: string; alignment: Alignment; insertAt?: number }
  | { type: 'REMOVE_TRAVELLER'; seatIndex: number }
  | { type: 'ASSIGN_MARIONETTE'; seatIndex: number }
  | { type: 'DISMISS_POST_DRAW'; promptType?: string }
  | { type: 'ADVANCE_PHASE' }
  | { type: 'SET_PHASE_DAY_NIGHT'; dayPhase: 'night' | 'day'; dayNumber: number }
  | { type: 'TOGGLE_NIGHT_CHECK'; stepId: string }
  | { type: 'CLEAR_NIGHT_CHECKS'; prefix?: 'first:' | 'other:' }
  | {
      type: 'LOG_NOMINATION';
      nominatorIndex: number;
      nomineeIndex: number;
      voters: number[];
      isStorytellerTarget?: boolean;
      legionOverride?: boolean;
    }
  | { type: 'CLEAR_NOMINATIONS' }
  | { type: 'EXECUTE_SEAT'; seatIndex: number; survives?: boolean }
  | { type: 'EXILE_TRAVELLER'; seatIndex: number }
  | { type: 'RESTORE_ALL_GHOST_VOTES' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'NEW_GAME'; keepScript: boolean; keepNames: boolean }
  | { type: 'IMPORT_SESSION'; session: GameState };

export function computeVoteWeight(
  seat: Seat,
  allSeats: Seat[],
  activeLoricIds: string[] = []
): number {
  const bureaucratAlive = allSeats.some(
    (s) =>
      (s.characterId === 'bureaucrat' || s.abilityCharacterId === 'bureaucrat') &&
      !s.isDead &&
      !isSeatDroisoned(s)
  );
  const thiefAlive = allSeats.some(
    (s) =>
      (s.characterId === 'thief' || s.abilityCharacterId === 'thief') &&
      !s.isDead &&
      !isSeatDroisoned(s)
  );

  let weight = 1;

  // Banshee killed by the Demon gets 2 votes per nomination (even while dead), unless droisoned
  if (
    (seat.characterId === 'banshee' || seat.abilityCharacterId === 'banshee') &&
    seat.isDead &&
    !isSeatDroisoned(seat) &&
    seat.reminders.some((r) => r.label.toLowerCase() === 'has ability')
  ) {
    weight *= 2;
  }

  // God of Ug Loric: player wearing the Ug Hat votes twice
  if (
    activeLoricIds.includes('godofug') &&
    seat.reminders.some((r) => r.label.toLowerCase() === 'ug hat')
  ) {
    weight *= 2;
  }

  // Bureaucrat & Thief multiply/invert the player's vote(s) while the Traveller is alive & sober
  if (bureaucratAlive && seat.reminders.some((r) => r.label.toLowerCase() === '3 votes')) {
    weight *= 3;
  }
  if (thiefAlive && seat.reminders.some((r) => r.label.toLowerCase() === 'negative vote')) {
    weight *= -1;
  }

  return weight;
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  const next = gameReducerCore(state, action);
  if (
    action.type !== 'UNDO' &&
    action.type !== 'REDO' &&
    next !== state &&
    next.undoStack !== state.undoStack &&
    next.redoStack.length > 0
  ) {
    return { ...next, redoStack: [] };
  }
  return next;
}

function gameReducerCore(state: GameState, action: GameAction): GameState {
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
        executedTodayIndex: null,
        executedDiedToday: false,
        startingOutsiderCount: 0,
        dismissedPostDrawTypes: [],
        postDrawDismissed: false,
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
        executedTodayIndex: null,
        executedDiedToday: false,
        startingOutsiderCount: 0,
        dismissedPostDrawTypes: [],
        postDrawDismissed: false,
        undoStack: [],
      };
    }

    case 'SET_PLAYER_COUNT': {
      const count = Math.max(5, Math.min(15, Math.round(action.count)));
      const seatNames = defaultSeatNames(Math.max(count, state.seatNames.length), state.seatNames);
      const hasSummoner = state.bag.some((b) => b.characterId === 'summoner' && b.count > 0);
      const demonBluffs =
        count <= 6 && !state.activeFabledIds.includes('toymaker') && !hasSummoner
          ? []
          : state.demonBluffs;
      return { ...state, playerCount: count, seatNames, demonBluffs };
    }

    case 'SET_SEAT_NAME': {
      const seatNames = [...state.seatNames];
      seatNames[action.index] = action.name;
      const seats = state.seats.map((s) =>
        s.index === action.index ? { ...s, name: action.name } : s
      );
      return { ...state, seatNames, seats };
    }

    case 'APPLY_ROSTER': {
      const cleaned = action.names
        .map((n) => n.trim())
        .filter((n) => n.length > 0)
        .slice(0, 15);
      if (cleaned.length === 0) return state;
      const count = Math.max(5, Math.min(15, cleaned.length));
      const seatNames = defaultSeatNames(count, cleaned);
      if (state.activeScript && count !== state.playerCount) {
        const auto = autoBuildBalancedBag(
          state.activeScript.characterIds,
          count,
          [...state.activeFabledIds, ...state.activeLoricIds],
          customChars
        );
        return {
          ...state,
          playerCount: count,
          seatNames,
          bag: auto.bag,
          demonBluffs: auto.bluffs,
          substitutions: auto.substitutions,
          hasLilMonsta: auto.hasLilMonsta,
        };
      }
      return { ...state, playerCount: count, seatNames };
    }

    case 'SHUFFLE_SEAT_NAMES': {
      const active = defaultSeatNames(state.playerCount, state.seatNames).slice(0, state.playerCount);
      for (let i = active.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [active[i], active[j]] = [active[j], active[i]];
      }
      const nextSeatNames = [...active, ...state.seatNames.slice(state.playerCount)];
      return { ...state, seatNames: nextSeatNames };
    }

    case 'ROTATE_SEATS': {
      const n = state.seats.length;
      if (n < 2) return state;
      const undoStack = pushUndo(state);
      const shift = action.direction === 'cw' ? 1 : n - 1;
      const rotated: Seat[] = new Array(n);
      for (let i = 0; i < n; i++) {
        rotated[(i + shift) % n] = state.seats[i];
      }
      const reindexed = reindexSeats(rotated);
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (oldIdx) => (oldIdx >= 0 && oldIdx < n ? (oldIdx + shift) % n : null)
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

    case 'MOVE_SEAT': {
      const n = state.seats.length;
      const from = action.fromIndex;
      const to = ((action.toIndex % n) + n) % n;
      if (n < 2 || from < 0 || from >= n || from === to) return state;
      const undoStack = pushUndo(state);
      const next = [...state.seats];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      const reindexed = reindexSeats(next);
      // Build exact oldIndex -> newIndex permutation map
      const oldToNew = new Map<number, number>();
      reindexed.forEach((_seat, newIdx) => {
        const oldIdx = state.seats.indexOf(next[newIdx]);
        if (oldIdx >= 0) oldToNew.set(oldIdx, newIdx);
      });
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (oldIdx) => oldToNew.get(oldIdx) ?? null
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
      const count = Math.max(0, Math.min(15, Math.round(action.count)));
      // Treat Lil' Monsta as the active Babysitter Demon toggle (never placed in draw bag)
      if (action.characterId === 'lilmonsta') {
        const nextBag =
          count > 0
            ? state.bag.filter(
                (b) =>
                  b.characterId !== 'lilmonsta' &&
                  resolveCharacter(b.characterId, customChars)?.team !== 'demon'
              )
            : state.bag.filter((b) => b.characterId !== 'lilmonsta');
        return {
          ...state,
          bag: nextBag,
          hasLilMonsta: count > 0,
        };
      }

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
      // Clear colliding Drunk perceived role when manually adding that Townsfolk to the bag
      if (
        count > 0 &&
        nextSubs.drunkPerceivedId === action.characterId &&
        !state.activeLoricIds.includes('pope')
      ) {
        delete nextSubs.drunkPerceivedId;
      }

      const addedChar = resolveCharacter(action.characterId, customChars);
      const nextHasLilMonsta =
        count > 0 && addedChar?.team === 'demon' ? false : state.hasLilMonsta;

      const nextBluffs =
        count > 0 && !state.activeLoricIds.includes('pope')
          ? state.demonBluffs.filter((id) => id !== action.characterId)
          : state.demonBluffs;
      return {
        ...state,
        bag: nextBag,
        substitutions: nextSubs,
        demonBluffs: nextBluffs,
        hasLilMonsta: nextHasLilMonsta,
      };
    }

    case 'SET_SUBSTITUTION': {
      const nextSubs = { ...state.substitutions };
      if (action.kind === 'drunk') nextSubs.drunkPerceivedId = action.perceivedId;
      else nextSubs.lunaticPerceivedId = action.perceivedId;
      const nextBluffs =
        action.kind === 'drunk' && action.perceivedId && !state.activeLoricIds.includes('pope')
          ? state.demonBluffs.filter((id) => id !== action.perceivedId)
          : state.demonBluffs;
      return { ...state, substitutions: nextSubs, demonBluffs: nextBluffs };
    }

    case 'SET_BLUFFS': {
      const undoStack = state.phase === 'grimoire' ? pushUndo(state) : state.undoStack;
      const hasMarionetteSnitch =
        (state.seats.some((s) => s.characterId === 'marionette') ||
          state.bag.some((b) => b.characterId === 'marionette' && b.count > 0)) &&
        (state.seats.some((s) => s.characterId === 'snitch') ||
          state.bag.some((b) => b.characterId === 'snitch' && b.count > 0));
      const maxBluffs = hasMarionetteSnitch ? 6 : 3;
      return { ...state, demonBluffs: action.bluffs.slice(0, maxBluffs), undoStack };
    }

    case 'TOGGLE_FABLED': {
      const undoStack = state.phase === 'grimoire' ? pushUndo(state) : state.undoStack;
      const has = state.activeFabledIds.includes(action.id);
      const activeFabledIds = has
        ? state.activeFabledIds.filter((x) => x !== action.id)
        : [...state.activeFabledIds, action.id];

      // Sync 5–6p Toymaker bluffs immediately during setup
      let demonBluffs = state.demonBluffs;
      if (action.id === 'toymaker' && state.phase === 'setup' && state.activeScript && state.playerCount <= 6) {
        const hasSummoner = state.bag.some((b) => b.characterId === 'summoner' && b.count > 0);
        const hasAtheist = state.bag.some((b) => b.characterId === 'atheist' && b.count > 0);
        if (!has && demonBluffs.length === 0 && !hasAtheist) {
          demonBluffs = pickDemonBluffs(
            state.activeScript.characterIds,
            state.bag,
            state.substitutions,
            customChars,
            3,
            state.activeLoricIds.includes('pope')
          );
        } else if (has && !hasSummoner) {
          demonBluffs = [];
        }
      }

      return { ...state, activeFabledIds, demonBluffs, undoStack };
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
      const bagTotal = state.bag
        .filter((b) => b.characterId !== 'lilmonsta')
        .reduce((sum, b) => sum + Math.max(0, Math.floor(b.count)), 0);
      if (!state.activeScript || bagTotal === 0) return state;

      const bluffs = resolveStartBluffs(state, bagTotal, customChars);
      const { deck, hasMarionetteInBag, hasLordOfTyphon } = buildDrawDeck(
        state.bag,
        state.substitutions,
        state.activeScript.characterIds,
        customChars,
        bluffs,
        state.activeLoricIds.includes('pope')
      );
      if (deck.length === 0) return state;

      const startingOutsiderCount = deck.filter(
        (t) => resolveCharacter(t.trueCharacterId, customChars)?.team === 'outsider'
      ).length;

      return {
        ...state,
        phase: 'draw',
        drawDeck: deck,
        drawCursor: 0,
        drawRevealed: false,
        hasPendingMarionette: hasMarionetteInBag,
        hasPendingLordOfTyphon: hasLordOfTyphon,
        demonBluffs: bluffs,
        seatNames: defaultSeatNames(Math.max(deck.length, state.playerCount, state.seatNames.length), state.seatNames),
        seats: [],
        dayPhase: 'night',
        dayNumber: 1,
        checkedNightIds: [],
        nominations: [],
        executedTodayIndex: null,
        executedDiedToday: false,
        startingOutsiderCount,
        postDrawDismissed: false,
        dismissedPostDrawTypes: [],
        gameLog: [],
        undoStack: [],
        redoStack: [],
      };
    }

    case 'JUMP_TO_GRIMOIRE': {
      const bagTotal = state.bag
        .filter((b) => b.characterId !== 'lilmonsta')
        .reduce((sum, b) => sum + Math.max(0, Math.floor(b.count)), 0);
      if (!state.activeScript || bagTotal === 0) return state;

      const bluffs = resolveStartBluffs(state, bagTotal, customChars);
      const { deck, hasMarionetteInBag, hasLordOfTyphon } = buildDrawDeck(
        state.bag,
        state.substitutions,
        state.activeScript.characterIds,
        customChars,
        bluffs,
        state.activeLoricIds.includes('pope')
      );
      if (deck.length === 0) return state;

      const seatNames = defaultSeatNames(
        Math.max(deck.length, state.playerCount, state.seatNames.length),
        state.seatNames
      );
      const seats = createSeatsFromDeck(deck, seatNames);
      const startingOutsiderCount = seats.filter(
        (s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider'
      ).length;

      return {
        ...state,
        phase: 'grimoire',
        drawDeck: deck,
        drawCursor: deck.length,
        drawRevealed: false,
        hasPendingMarionette: hasMarionetteInBag,
        hasPendingLordOfTyphon: hasLordOfTyphon,
        demonBluffs: bluffs,
        seatNames,
        seats,
        dayPhase: 'night',
        dayNumber: 1,
        checkedNightIds: [],
        nominations: [],
        executedTodayIndex: null,
        executedDiedToday: false,
        startingOutsiderCount,
        postDrawDismissed: false,
        dismissedPostDrawTypes: [],
        gameLog: [],
        undoStack: [],
        redoStack: [],
      };
    }

    case 'REVEAL_CURRENT_DRAW':
      if (state.phase !== 'draw' || state.drawCursor >= state.drawDeck.length) return state;
      return { ...state, drawRevealed: true };

    case 'HIDE_AND_ADVANCE_DRAW': {
      if (state.phase !== 'draw' || !state.drawRevealed || state.drawDeck.length === 0) {
        return state;
      }
      const nextCursor = state.drawCursor + 1;
      if (nextCursor >= state.drawDeck.length) {
        const seats = createSeatsFromDeck(state.drawDeck, state.seatNames);
        const startingOutsiderCount = seats.filter(
          (s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider'
        ).length;
        return {
          ...state,
          drawCursor: nextCursor,
          drawRevealed: false,
          seats,
          startingOutsiderCount,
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
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const target = state.seats[action.seatIndex];
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) => {
        if (s.index !== action.seatIndex) return s;
        const reviving = s.isDead;
        if (reviving) {
          // Resurrected players regain spent once-per-game abilities ("No Ability") and a fresh ghost vote
          // (preserve Preacher's "No Ability" since Preacher's effect persists while Preacher lives)
          return {
            ...s,
            isDead: false,
            hasGhostVote: true,
            reminders: s.reminders.filter(
              (r) => !(r.label.toLowerCase() === 'no ability' && r.sourceCharacterId !== 'preacher')
            ),
          };
        }
        return { ...s, isDead: true, hasGhostVote: true };
      });
      const gameLog = appendLog(
        state,
        target.isDead ? 'revive' : 'death',
        target.isDead ? `${target.name} was resurrected` : `${target.name} died`
      );
      return { ...state, seats, gameLog, undoStack };
    }

    case 'TOGGLE_GHOST_VOTE': {
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex ? { ...s, hasGhostVote: !s.hasGhostVote } : s
      );
      return { ...state, seats, undoStack };
    }

    case 'ADD_REMINDER': {
      const trimmedLabel = action.label.trim();
      if (!trimmedLabel || action.seatIndex < 0 || action.seatIndex >= state.seats.length) {
        return state;
      }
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
                  label: trimmedLabel,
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
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, reminders: s.reminders.filter((r) => r.id !== action.reminderId) }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'CHANGE_SEAT_ROLE': {
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const targetSeat = state.seats[action.seatIndex];
      const prevChar = resolveCharacter(targetSeat.characterId, customChars);
      const undoStack = pushUndo(state);
      const nextChar = resolveCharacter(action.characterId, customChars);
      const seats = state.seats.map((s) => {
        if (s.index !== action.seatIndex) return s;
        const wasDisguisedRole =
          (s.characterId === 'drunk' ||
            s.characterId === 'lunatic' ||
            s.characterId === 'marionette') &&
          action.characterId !== s.characterId;
        const wasGrantedAbilityRole =
          (s.characterId === 'philosopher' ||
            s.characterId === 'alchemist' ||
            s.characterId === 'cannibal' ||
            s.characterId === 'apprentice' ||
            s.characterId === 'pixie') &&
          action.characterId !== s.characterId;
        const lostDemonBoffinAbility =
          resolveCharacter(s.characterId, customChars)?.team === 'demon' &&
          nextChar?.team !== 'demon';
        const leftSnakeCharmer =
          s.characterId === 'snakecharmer' && action.characterId !== 'snakecharmer';
        const leftPixie = s.characterId === 'pixie' && action.characterId !== 'pixie';
        const roleChanged = action.characterId !== s.characterId;
        const hasCerenovusMad = s.reminders.some(
          (r) => r.sourceCharacterId === 'cerenovus' && r.label.toLowerCase().includes('mad')
        );
        const nextReminders = s.reminders.filter((r) => {
          const l = r.label.toLowerCase();
          if (wasDisguisedRole && (l === 'is the drunk' || l === 'is the marionette')) return false;
          if (leftSnakeCharmer && r.sourceCharacterId === 'snakecharmer' && l.includes('poison')) {
            return false;
          }
          if (roleChanged && l === 'no ability' && r.sourceCharacterId !== 'preacher') {
            return false;
          }
          return true;
        });
        return {
          ...s,
          characterId: action.characterId,
          perceivedCharacterId: wasDisguisedRole ? undefined : s.perceivedCharacterId,
          madCharacterId: leftPixie && !hasCerenovusMad ? undefined : s.madCharacterId,
          abilityCharacterId:
            wasGrantedAbilityRole || lostDemonBoffinAbility
              ? undefined
              : s.abilityCharacterId,
          isTraveller: nextChar ? nextChar.team === 'traveller' : s.isTraveller,
          alignment:
            action.resetAlignment && nextChar
              ? defaultAlignmentForTeam(nextChar.team)
              : s.alignment,
          reminders: nextReminders,
        };
      });
      const gameLog =
        targetSeat.characterId !== action.characterId
          ? appendLog(
              state,
              'role',
              `${targetSeat.name} changed character: ${prevChar?.name ?? targetSeat.characterId} → ${nextChar?.name ?? action.characterId}`
            )
          : state.gameLog;
      return { ...state, seats, gameLog, undoStack };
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

    case 'SET_MAD_ROLE': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, madCharacterId: action.madCharacterId }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'SET_ABILITY_ROLE': {
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, abilityCharacterId: action.abilityCharacterId }
          : s
      );
      return { ...state, seats, undoStack };
    }

    case 'FLIP_ALIGNMENT': {
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const target = state.seats[action.seatIndex];
      const nextAlignment: Alignment =
        action.alignment ?? (target.alignment === 'good' ? 'evil' : 'good');
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? {
              ...s,
              alignment: nextAlignment,
            }
          : s
      );
      const gameLog =
        nextAlignment !== target.alignment
          ? appendLog(
              state,
              'alignment',
              `${target.name} turned ${nextAlignment === 'evil' ? 'Evil' : 'Good'}`
            )
          : state.gameLog;
      return { ...state, seats, gameLog, undoStack };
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

    case 'SWAP_CHARACTERS': {
      if (
        action.seatA === action.seatB ||
        action.seatA < 0 ||
        action.seatB < 0 ||
        action.seatA >= state.seats.length ||
        action.seatB >= state.seats.length
      ) {
        return state;
      }
      const undoStack = pushUndo(state);
      const a = state.seats[action.seatA];
      const b = state.seats[action.seatB];
      const charA = resolveCharacter(a.characterId, customChars);
      const charB = resolveCharacter(b.characterId, customChars);
      const disguisedRoles = new Set(['drunk', 'lunatic', 'marionette']);
      const grantedRoles = new Set(['philosopher', 'alchemist', 'cannibal', 'apprentice', 'pixie']);

      const cleanRoleReminders = (seat: Seat, nextId: string) =>
        seat.reminders.filter((r) => {
          const l = r.label.toLowerCase();
          if (
            disguisedRoles.has(seat.characterId) &&
            nextId !== seat.characterId &&
            (l === 'is the drunk' || l === 'is the marionette')
          ) {
            return false;
          }
          if (
            seat.characterId === 'snakecharmer' &&
            nextId !== 'snakecharmer' &&
            r.sourceCharacterId === 'snakecharmer' &&
            l.includes('poison')
          ) {
            return false;
          }
          if (
            nextId !== seat.characterId &&
            l === 'no ability' &&
            r.sourceCharacterId !== 'preacher'
          ) {
            return false;
          }
          return true;
        });

      const aReminders = cleanRoleReminders(a, b.characterId);
      const bReminders = cleanRoleReminders(b, a.characterId);
      if (
        action.poisonSeatB &&
        !bReminders.some(
          (r) =>
            r.label.toLowerCase() === 'poisoned' &&
            (!action.sourceCharacterId || r.sourceCharacterId === action.sourceCharacterId)
        )
      ) {
        bReminders.push({
          id: `rem_swap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: 'Poisoned',
          sourceCharacterId: action.sourceCharacterId,
        });
      }

      const nextSeats = state.seats.map((s) => {
        if (s.index === action.seatA) {
          return {
            ...s,
            characterId: b.characterId,
            alignment: action.swapAlignments ? b.alignment : a.alignment,
            isTraveller: charB ? charB.team === 'traveller' : s.isTraveller,
            perceivedCharacterId:
              disguisedRoles.has(a.characterId) && b.characterId !== a.characterId
                ? undefined
                : s.perceivedCharacterId,
            abilityCharacterId:
              grantedRoles.has(a.characterId) ||
              (charA?.team === 'demon' && charB?.team !== 'demon')
                ? undefined
                : s.abilityCharacterId,
            reminders: aReminders,
          };
        }
        if (s.index === action.seatB) {
          return {
            ...s,
            characterId: a.characterId,
            alignment: action.swapAlignments ? a.alignment : b.alignment,
            isTraveller: charA ? charA.team === 'traveller' : s.isTraveller,
            perceivedCharacterId:
              disguisedRoles.has(b.characterId) && a.characterId !== b.characterId
                ? undefined
                : s.perceivedCharacterId,
            abilityCharacterId:
              grantedRoles.has(b.characterId) ||
              (charB?.team === 'demon' && charA?.team !== 'demon')
                ? undefined
                : s.abilityCharacterId,
            reminders: bReminders,
          };
        }
        return s;
      });
      const gameLog = appendLog(
        state,
        'role',
        `${a.name} & ${b.name} swapped characters (${charA?.name ?? a.characterId} ↔ ${charB?.name ?? b.characterId})`
      );
      return { ...state, seats: nextSeats, gameLog, undoStack };
    }

    case 'FANG_GU_JUMP': {
      if (
        action.oldDemonIndex === action.newDemonIndex ||
        action.oldDemonIndex < 0 ||
        action.newDemonIndex < 0 ||
        action.oldDemonIndex >= state.seats.length ||
        action.newDemonIndex >= state.seats.length
      ) {
        return state;
      }
      const undoStack = pushUndo(state);
      const nextSeats = state.seats.map((s) => {
        if (s.index === action.oldDemonIndex) {
          const hasOnce = s.reminders.some(
            (r) => r.label.toLowerCase() === 'once' && r.sourceCharacterId === 'fanggu'
          );
          return {
            ...s,
            isDead: true,
            hasGhostVote: s.isDead ? s.hasGhostVote : true,
            reminders: hasOnce
              ? s.reminders
              : [
                  ...s.reminders,
                  {
                    id: `rem_fg_once_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    label: 'Once',
                    sourceCharacterId: 'fanggu',
                  },
                ],
          };
        }
        if (s.index === action.newDemonIndex) {
          return {
            ...s,
            characterId: 'fanggu',
            alignment: 'evil' as Alignment,
            perceivedCharacterId: undefined,
            abilityCharacterId: undefined,
            reminders: s.reminders.filter((r) => {
              const l = r.label.toLowerCase();
              if (l === 'is the drunk' || l === 'is the marionette') return false;
              if (l === 'no ability' && r.sourceCharacterId !== 'preacher') return false;
              return true;
            }),
          };
        }
        return s;
      });
      const oldFg = state.seats[action.oldDemonIndex];
      const newFg = state.seats[action.newDemonIndex];
      const gameLog = appendLog(
        state,
        'role',
        `Fang Gu jumped from ${oldFg.name} to ${newFg.name}`
      );
      return { ...state, seats: nextSeats, gameLog, undoStack };
    }

    case 'IMP_STARPASS': {
      if (
        action.oldDemonIndex === action.newDemonIndex ||
        action.oldDemonIndex < 0 ||
        action.newDemonIndex < 0 ||
        action.oldDemonIndex >= state.seats.length ||
        action.newDemonIndex >= state.seats.length
      ) {
        return state;
      }
      const undoStack = pushUndo(state);
      const nextSeats = state.seats.map((s) => {
        if (s.index === action.oldDemonIndex) {
          return {
            ...s,
            isDead: true,
            hasGhostVote: s.isDead ? s.hasGhostVote : true,
          };
        }
        if (s.index === action.newDemonIndex) {
          return {
            ...s,
            characterId: 'imp',
            alignment: 'evil' as Alignment,
            perceivedCharacterId: undefined,
            abilityCharacterId: undefined,
            reminders: s.reminders.filter((r) => {
              const l = r.label.toLowerCase();
              if (l === 'is the drunk' || l === 'is the marionette') return false;
              if (l === 'no ability' && r.sourceCharacterId !== 'preacher') return false;
              return true;
            }),
          };
        }
        return s;
      });
      const oldImp = state.seats[action.oldDemonIndex];
      const newImp = state.seats[action.newDemonIndex];
      const gameLog = appendLog(
        state,
        'role',
        `Imp starpassed from ${oldImp.name} to ${newImp.name}`
      );
      return { ...state, seats: nextSeats, gameLog, undoStack };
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
      const travChar = resolveCharacter(action.characterId, customChars);
      const gameLog = appendLog(
        state,
        'traveller',
        `${newSeat.name} joined as ${travChar?.name ?? action.characterId} (${action.alignment === 'evil' ? 'Evil' : 'Good'})`
      );
      return {
        ...state,
        seats: reindexed,
        seatNames: reindexed.map((s) => s.name),
        nominations: remapped.nominations,
        executedTodayIndex: remapped.executedTodayIndex,
        gameLog,
        undoStack,
      };
    }

    case 'REMOVE_TRAVELLER': {
      const target = state.seats.find((s) => s.index === action.seatIndex);
      if (!target || !target.isTraveller) return state;
      const undoStack = pushUndo(state);
      const next = reindexSeats(state.seats.filter((s) => s.index !== action.seatIndex));
      const remapped = remapSeatReferences(
        state.nominations,
        state.executedTodayIndex,
        (idx) => {
          if (idx === action.seatIndex) return null;
          return idx > action.seatIndex ? idx - 1 : idx;
        },
        target
      );
      const gameLog = appendLog(state, 'traveller', `${target.name} (Traveller) left the game`);
      return {
        ...state,
        seats: next,
        seatNames: next.map((s) => s.name),
        nominations: remapped.nominations,
        executedTodayIndex: remapped.executedTodayIndex,
        gameLog,
        undoStack,
      };
    }

    case 'ASSIGN_MARIONETTE': {
      const target = state.seats.find((s) => s.index === action.seatIndex);
      if (!target || target.isTraveller) return state;
      const targetTeam = resolveCharacter(target.characterId, customChars)?.team;
      if (targetTeam === 'demon' || targetTeam === 'minion') return state;

      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) => {
        if (s.index !== action.seatIndex) return s;
        const cleanedReminders = s.reminders.filter(
          (r) => r.label.toLowerCase() !== 'is the drunk'
        );
        const alreadyHasReminder = cleanedReminders.some(
          (r) => r.label.toLowerCase() === 'is the marionette'
        );
        return {
          ...s,
          perceivedCharacterId: s.perceivedCharacterId ?? s.characterId,
          characterId: 'marionette',
          alignment: 'evil' as Alignment,
          isTraveller: false,
          reminders: alreadyHasReminder
            ? cleanedReminders
            : [
                ...cleanedReminders,
                {
                  id: `rem_marionette_${Date.now()}`,
                  sourceCharacterId: 'marionette',
                  label: 'Is the Marionette',
                },
              ],
        };
      });
      const startingOutsiderCount =
        state.dayNumber === 1
          ? seats.filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider').length
          : state.startingOutsiderCount;
      return {
        ...state,
        seats,
        startingOutsiderCount,
        hasPendingMarionette: false,
        undoStack,
      };
    }

    case 'DISMISS_POST_DRAW': {
      if (action.promptType) {
        if (state.dismissedPostDrawTypes.includes(action.promptType)) return state;
        return {
          ...state,
          dismissedPostDrawTypes: [...state.dismissedPostDrawTypes, action.promptType],
        };
      }
      return { ...state, postDrawDismissed: true };
    }

    case 'ADVANCE_PHASE': {
      const undoStack = pushUndo(state);
      if (state.dayPhase === 'night') {
        // Night -> Day: clear yesterday's execution record so new Day begins fresh
        const gameLog = appendLog(state, 'phase', `Dawn — Day ${state.dayNumber} begins`, {
          dayPhase: 'day',
          dayNumber: state.dayNumber,
        });
        return {
          ...state,
          dayPhase: 'day',
          executedTodayIndex: null,
          executedDiedToday: false,
          gameLog,
          undoStack,
        };
      }
      // Day -> Night: preserve executedTodayIndex & executedDiedToday for Undertaker/Cannibal/Zombuul/Mastermind,
      // and keep First Night ('first:*') checks saved across all subsequent days while resetting recurring ('other:*') checks!
      const nextNight = state.dayNumber + 1;
      const gameLog = appendLog(state, 'phase', `Dusk — Night ${nextNight} begins`, {
        dayPhase: 'night',
        dayNumber: nextNight,
      });
      return {
        ...state,
        dayPhase: 'night',
        dayNumber: nextNight,
        checkedNightIds: state.checkedNightIds.filter((id) => id.startsWith('first:')),
        gameLog,
        undoStack,
      };
    }

    case 'SET_PHASE_DAY_NIGHT': {
      const undoStack = pushUndo(state);
      const nextDay = Number.isFinite(action.dayNumber)
        ? Math.max(1, Math.floor(action.dayNumber))
        : state.dayNumber;
      const isDayToNextNight =
        state.dayPhase === 'day' &&
        action.dayPhase === 'night' &&
        nextDay === state.dayNumber + 1;
      const isSamePhaseAndDay =
        action.dayPhase === state.dayPhase && nextDay === state.dayNumber;
      const clearExec = !isDayToNextNight && !isSamePhaseAndDay;
      const nextCheckedNightIds =
        action.dayPhase === 'night' && nextDay > 1 && !isSamePhaseAndDay
          ? state.checkedNightIds.filter((id) => id.startsWith('first:'))
          : state.checkedNightIds;
      return {
        ...state,
        dayPhase: action.dayPhase,
        dayNumber: nextDay,
        checkedNightIds: nextCheckedNightIds,
        executedTodayIndex: clearExec ? null : state.executedTodayIndex,
        executedDiedToday: clearExec ? false : state.executedDiedToday,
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

    case 'CLEAR_NIGHT_CHECKS': {
      const undoStack = pushUndo(state);
      const prefix = action.prefix;
      return {
        ...state,
        checkedNightIds: prefix
          ? state.checkedNightIds.filter((id) => !id.startsWith(prefix))
          : [],
        undoStack,
      };
    }

    case 'LOG_NOMINATION': {
      const undoStack = pushUndo(state);
      const aliveCount = state.seats.filter((s) => !s.isDead).length;
      const hasAliveVoudon = state.seats.some(
        (s) =>
          (s.characterId === 'voudon' || s.abilityCharacterId === 'voudon') &&
          !s.isDead &&
          !isSeatDroisoned(s)
      );
      const hasAliveLegion = state.seats.some(
        (s) => s.characterId === 'legion' && !s.isDead && !isSeatDroisoned(s)
      );
      const votesNeeded = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);

      // Deduplicate & validate voter eligibility
      const uniqueVoters = Array.from(new Set(action.voters)).filter((idx) => {
        const s = state.seats[idx];
        if (!s) return false;
        if (hasAliveVoudon) {
          return s.isDead || s.characterId === 'voudon' || s.abilityCharacterId === 'voudon';
        }
        if (!s.isDead) return true;
        const empoweredBanshee =
          (s.characterId === 'banshee' || s.abilityCharacterId === 'banshee') &&
          !isSeatDroisoned(s) &&
          s.reminders.some((r) => r.label.toLowerCase() === 'has ability');
        return s.hasGhostVote || empoweredBanshee;
      });

      const voteCount = uniqueVoters.reduce((sum, idx) => {
        const voterSeat = state.seats[idx];
        return sum + (voterSeat ? computeVoteWeight(voterSeat, state.seats, state.activeLoricIds) : 1);
      }, 0);

      const onlyEvilVoted =
        uniqueVoters.length > 0 &&
        uniqueVoters.every((idx) => state.seats[idx]?.alignment === 'evil');
      const legionFailed = hasAliveLegion && onlyEvilVoted && !action.legionOverride;

      // Ignore nominations already resolved by an earlier execution (Butcher 2nd execution)
      // or failed by Legion's only-evil-voted rule
      const activeTodayNoms = state.nominations.filter(
        (n) => n.day === state.dayNumber && !n.resolvedByExecution && !n.failedByLegion
      );
      const highestToday = activeTodayNoms.reduce(
        (max, n) => (n.voteCount >= n.votesNeeded ? Math.max(max, n.voteCount) : max),
        0
      );

      let isOnTheBlock = false;
      let updatedPrevious = state.nominations;

      if (!legionFailed && voteCount >= votesNeeded && voteCount > highestToday) {
        isOnTheBlock = true;
        updatedPrevious = state.nominations.map((n) =>
          n.day === state.dayNumber ? { ...n, isOnTheBlock: false } : n
        );
      } else if (!legionFailed && voteCount >= votesNeeded && voteCount === highestToday && highestToday > 0) {
        // Tie clears the block
        updatedPrevious = state.nominations.map((n) =>
          n.day === state.dayNumber ? { ...n, isOnTheBlock: false } : n
        );
      }

      // Snapshot Flowergirl (Demon voted, incl. Lil' Monsta holder) & Town Crier (Minion nominated, incl. Legion)
      const demonVoted = uniqueVoters.some((idx) => {
        const s = state.seats[idx];
        if (!s) return false;
        return (
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
        );
      });
      const nominatorSeat = state.seats[action.nominatorIndex];
      const minionNominated = Boolean(
        nominatorSeat &&
          (resolveCharacter(nominatorSeat.characterId, customChars)?.team === 'minion' ||
            nominatorSeat.characterId === 'legion')
      );

      const record: NominationRecord = {
        id: `nom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        day: state.dayNumber,
        nominatorIndex: action.nominatorIndex,
        nomineeIndex: action.isStorytellerTarget ? -1 : action.nomineeIndex,
        voters: uniqueVoters,
        voteCount,
        votesNeeded,
        isOnTheBlock,
        demonVoted,
        minionNominated,
        isStorytellerTarget: action.isStorytellerTarget,
        failedByLegion: legionFailed ? true : undefined,
      };

      // Mark spent ghost votes for dead voters:
      // - Voudon alive (sober): dead do not spend vote tokens
      // - Demon-killed Banshee (Has Ability, sober): votes twice per nomination without spending a ghost vote
      const seats = hasAliveVoudon
        ? state.seats
        : state.seats.map((s) => {
            if (!s.isDead || !uniqueVoters.includes(s.index)) return s;
            const isEmpoweredBanshee =
              s.characterId === 'banshee' &&
              !isSeatDroisoned(s) &&
              s.reminders.some((r) => r.label.toLowerCase() === 'has ability');
            return isEmpoweredBanshee ? s : { ...s, hasGhostVote: false };
          });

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
      if (action.seatIndex < 0 || action.seatIndex >= state.seats.length) return state;
      const undoStack = pushUndo(state);
      const survives = Boolean(action.survives);
      const targetSeat = state.seats.find((s) => s.index === action.seatIndex);
      const wasAlreadyDead = Boolean(targetSeat?.isDead);
      const actuallyDied = !survives && !wasAlreadyDead;

      // Never grant a free second ghost vote when executing an already-dead seat
      const seats = survives
        ? state.seats
        : state.seats.map((s) =>
            s.index === action.seatIndex
              ? { ...s, isDead: true, hasGhostVote: s.isDead ? s.hasGhostVote : true }
              : s
          );
      // Mark ALL prior nominations today as resolved so Butcher's 2nd execution starts with a fresh voting bar
      const nominations = state.nominations.map((n) => {
        if (n.day === state.dayNumber && !n.resolvedByExecution) {
          return { ...n, isOnTheBlock: false, resolvedByExecution: true };
        }
        return n;
      });
      const gameLog = targetSeat
        ? appendLog(
            state,
            'execution',
            survives
              ? `${targetSeat.name} was executed (survived)`
              : wasAlreadyDead
                ? `${targetSeat.name} was executed (already dead)`
                : `${targetSeat.name} was executed & died`
          )
        : state.gameLog;
      return {
        ...state,
        seats,
        nominations,
        executedTodayIndex: action.seatIndex,
        executedDiedToday: actuallyDied,
        gameLog,
        undoStack,
      };
    }

    case 'EXILE_TRAVELLER': {
      const target = state.seats.find((s) => s.index === action.seatIndex);
      if (!target || !target.isTraveller) return state;
      const undoStack = pushUndo(state);
      const seats = state.seats.map((s) =>
        s.index === action.seatIndex
          ? { ...s, isDead: true, hasGhostVote: s.isDead ? s.hasGhostVote : true }
          : s
      );
      const gameLog = appendLog(state, 'exile', `${target.name} (Traveller) was exiled`);
      return {
        ...state,
        seats,
        gameLog,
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
      const nextRedo = [...state.redoStack, captureSnapshot(state)];
      const redoStack = nextRedo.length > MAX_UNDO ? nextRedo.slice(nextRedo.length - MAX_UNDO) : nextRedo;
      // Preserve night checkmarks made after the last undoable action unless undoing a phase change or CLEAR_NIGHT_CHECKS
      const phaseChanged =
        last.dayNumber !== state.dayNumber || last.dayPhase !== state.dayPhase;
      const checksWereCleared = state.checkedNightIds.length < last.checkedNightIds.length;
      const checkedNightIds =
        phaseChanged || checksWereCleared ? last.checkedNightIds : state.checkedNightIds;
      return {
        ...state,
        ...last,
        checkedNightIds,
        undoStack: state.undoStack.slice(0, -1),
        redoStack,
      };
    }

    case 'REDO': {
      if (state.redoStack.length === 0) return state;
      const nextSnap = state.redoStack[state.redoStack.length - 1];
      const undoStack = pushUndo(state);
      return {
        ...state,
        ...nextSnap,
        undoStack,
        redoStack: state.redoStack.slice(0, -1),
      };
    }

    case 'NEW_GAME': {
      const fresh = createInitialState();
      const nonTravellerNames =
        state.seats.length > 0
          ? state.seats.filter((s) => !s.isTraveller).map((s) => s.name)
          : state.seatNames;
      const nextSeatNames = action.keepNames
        ? defaultSeatNames(state.playerCount, nonTravellerNames)
        : defaultSeatNames(state.playerCount);

      if (!action.keepScript || !state.activeScript) {
        return {
          ...fresh,
          gmPin: state.gmPin,
          playerCount: state.playerCount,
          seatNames: nextSeatNames,
        };
      }
      const auto = autoBuildBalancedBag(
        state.activeScript.characterIds,
        state.playerCount,
        [...state.activeFabledIds, ...state.activeLoricIds],
        state.activeScript.customCharacters ?? []
      );
      return {
        ...fresh,
        phase: 'setup',
        gmPin: state.gmPin,
        activeScript: state.activeScript,
        activeFabledIds: [...state.activeFabledIds],
        activeLoricIds: [...state.activeLoricIds],
        playerCount: state.playerCount,
        seatNames: nextSeatNames,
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
        redoStack: [],
      };

    default:
      return state;
  }
}
