import { describe, it, expect, beforeEach } from 'vitest';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer, isSeatDroisoned } from '../state/gameReducer';
import { loadSession, sanitizeGameState, saveSession } from '../state/storage';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => {
  const ch = resolveCharacter(characterId);
  return {
    index,
    name,
    characterId,
    alignment: ch && (ch.team === 'minion' || ch.team === 'demon') ? 'evil' : 'good',
    isDead: false,
    hasGhostVote: true,
    isTraveller: ch?.team === 'traveller',
    reminders: [],
    notes: '',
    ...overrides,
  };
};

describe('Cycles 42–45: Reducer Boundaries, Reference Integrity, Droisoning Matrix & Storage Hardening', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 42: Out-of-bounds seatIndex & blank reminder labels are safely ignored without polluting undoStack, and Preacher No Ability persists on resurrection', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'slayer', {
          isDead: true,
          reminders: [{ id: 'na1', sourceCharacterId: 'slayer', label: 'No Ability' }],
        }),
        makeSeat(1, 'Pois', 'poisoner', {
          isDead: true,
          reminders: [{ id: 'na2', sourceCharacterId: 'preacher', label: 'No Ability' }],
        }),
        makeSeat(2, 'Imp', 'imp'),
      ],
    };

    // Out-of-bounds actions do NOT mutate state or push phantom undo entries
    let st = gameReducer(initial, { type: 'EXECUTE_SEAT', seatIndex: 99, survives: false });
    expect(st.executedTodayIndex).toBeNull();
    expect(st.undoStack).toHaveLength(0);

    st = gameReducer(st, { type: 'TOGGLE_DEAD', seatIndex: -1 });
    expect(st.undoStack).toHaveLength(0);

    st = gameReducer(st, { type: 'ADD_REMINDER', seatIndex: 0, label: '   ' });
    expect(st.seats[0].reminders).toHaveLength(1);
    expect(st.undoStack).toHaveLength(0);

    // Reviving Slayer clears self-spent No Ability, while reviving Preacher-silenced Poisoner keeps Preacher's No Ability
    st = gameReducer(st, { type: 'TOGGLE_DEAD', seatIndex: 0 });
    expect(st.seats[0].isDead).toBe(false);
    expect(st.seats[0].reminders.some((r) => r.label === 'No Ability')).toBe(false);

    st = gameReducer(st, { type: 'TOGGLE_DEAD', seatIndex: 1 });
    expect(st.seats[1].isDead).toBe(false);
    expect(st.seats[1].reminders.some((r) => r.sourceCharacterId === 'preacher')).toBe(true);
  });

  it('Cycle 43: SWAP_CHARACTERS, IMP_STARPASS & FANG_GU_JUMP clear stale No Ability; SWAP_SEATS / Travellers keep references synced', () => {
    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'Ass', 'assassin', {
          reminders: [{ id: 'na', sourceCharacterId: 'assassin', label: 'No Ability' }],
        }),
        makeSeat(1, 'ImpSeat', 'imp'),
        makeSeat(2, 'Seam', 'seamstress', {
          reminders: [{ id: 'na2', sourceCharacterId: 'seamstress', label: 'No Ability' }],
        }),
        makeSeat(3, 'Chef', 'chef'),
      ],
    };

    // Barber swap between Seamstress (No Ability) and Chef clears Seamstress's old No Ability
    const swapped = gameReducer(st, {
      type: 'SWAP_CHARACTERS',
      seatA: 2,
      seatB: 3,
      swapAlignments: false,
      sourceCharacterId: 'barber',
    });
    expect(swapped.seats[2].characterId).toBe('chef');
    expect(swapped.seats[2].reminders.some((r) => r.label === 'No Ability')).toBe(false);

    // Imp starpass to spent Assassin clears Assassin's old No Ability
    const starpassed = gameReducer(st, {
      type: 'IMP_STARPASS',
      oldDemonIndex: 1,
      newDemonIndex: 0,
    });
    expect(starpassed.seats[0].characterId).toBe('imp');
    expect(starpassed.seats[0].reminders.some((r) => r.label === 'No Ability')).toBe(false);

    // Fang Gu jump to spent Klutz/Outsider clears old non-Preacher No Ability
    const fgState: GameState = {
      ...st,
      seats: [
        makeSeat(0, 'FG', 'fanggu'),
        makeSeat(1, 'GolemSeat', 'golem', {
          reminders: [{ id: 'na3', sourceCharacterId: 'golem', label: 'No Ability' }],
        }),
      ],
    };
    const jumped = gameReducer(fgState, {
      type: 'FANG_GU_JUMP',
      oldDemonIndex: 0,
      newDemonIndex: 1,
    });
    expect(jumped.seats[1].characterId).toBe('fanggu');
    expect(jumped.seats[1].reminders.some((r) => r.label === 'No Ability')).toBe(false);

    // SWAP_SEATS keeps executedTodayIndex & nominations in sync
    st = gameReducer(st, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 2,
      nomineeIndex: 3,
      voters: [0, 1, 2],
    });
    st = gameReducer(st, { type: 'EXECUTE_SEAT', seatIndex: 3, survives: false });
    expect(st.executedTodayIndex).toBe(3);
    st = gameReducer(st, { type: 'SWAP_SEATS', indexA: 0, indexB: 3 });
    expect(st.executedTodayIndex).toBe(0);
    expect(st.nominations[0].nomineeIndex).toBe(0);
    expect(st.seatNames[0]).toBe('Chef');
  });

  it('Cycle 44: Droisoning interaction matrix (Barista Sober & Healthy, Beggar immunity, Sweetheart & Puzzlemaster permanent Drunk)', () => {
    const poisonedWithBarista = makeSeat(0, 'Alice', 'empath', {
      reminders: [
        { id: 'p', sourceCharacterId: 'poisoner', label: 'Poisoned' },
        { id: 'b', sourceCharacterId: 'barista', label: 'Sober & Healthy' },
      ],
    });
    expect(isSeatDroisoned(poisonedWithBarista)).toBe(false);

    const poisonedBeggar = makeSeat(1, 'Beg', 'beggar', {
      isTraveller: true,
      reminders: [{ id: 'p2', sourceCharacterId: 'poisoner', label: 'Poisoned' }],
    });
    expect(isSeatDroisoned(poisonedBeggar)).toBe(false);

    // Dead Sweetheart & Dead Puzzlemaster Drunk tokens must NOT be flagged for dead-source cleanup at Dusk
    const seats = [
      makeSeat(0, 'DeadSweet', 'sweetheart', { isDead: true }),
      makeSeat(1, 'DeadPuz', 'puzzlemaster', { isDead: true }),
      makeSeat(2, 'Alice', 'chef', {
        reminders: [
          { id: 'sd', sourceCharacterId: 'sweetheart', label: 'Drunk' },
          { id: 'pd', sourceCharacterId: 'puzzlemaster', label: 'Drunk' },
        ],
      }),
      makeSeat(3, 'Imp', 'imp'),
    ];
    const n2 = buildNightSteps('other', ['sweetheart', 'puzzlemaster', 'chef', 'imp'], seats, [], [], true, {
      dayNumber: 2,
    });
    const dusk = n2.find((s) => s.id === 'dusk')!;
    expect(dusk.warnings.some((w) => /Dead source \(Sweetheart\)/i.test(w))).toBe(false);
    expect(dusk.warnings.some((w) => /Dead source \(Puzzlemaster\)/i.test(w))).toBe(false);
  });

  it('Cycle 45: Storage save/load, corrupted undoStack sanitization & 50-round adversarial reducer fuzz', () => {
    const base: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'P1', 'imp'),
        makeSeat(1, 'P2', 'poisoner'),
        makeSeat(2, 'P3', 'chef'),
        makeSeat(3, 'P4', 'empath'),
        makeSeat(4, 'P5', 'monk'),
      ],
    };

    // Save & reload
    saveSession(base);
    const reloaded = loadSession();
    expect(reloaded).not.toBeNull();
    expect(reloaded!.seats).toHaveLength(5);

    // Corrupted undoStack entries are stripped cleanly
    const withCorruptUndo = sanitizeGameState({
      ...base,
      undoStack: [null, { seats: [] }, { seats: base.seats, dayNumber: -5, executedTodayIndex: 99 }],
    });
    expect(withCorruptUndo).not.toBeNull();
    expect(withCorruptUndo!.undoStack).toHaveLength(1);
    expect(withCorruptUndo!.undoStack[0].dayNumber).toBe(1);
    expect(withCorruptUndo!.undoStack[0].executedTodayIndex).toBeNull();

    // 50-round adversarial reducer fuzz verifying MAX_UNDO <= 30 & seat index invariants
    let st = base;
    for (let r = 0; r < 50; r++) {
      const idx = r % st.seats.length;
      if (r % 5 === 0) st = gameReducer(st, { type: 'TOGGLE_DEAD', seatIndex: idx });
      else if (r % 5 === 1) st = gameReducer(st, { type: 'ADD_REMINDER', seatIndex: idx, label: `R${r}` });
      else if (r % 5 === 2) st = gameReducer(st, { type: 'SWAP_SEATS', indexA: idx, indexB: (idx + 1) % st.seats.length });
      else if (r % 5 === 3) st = gameReducer(st, { type: 'ADVANCE_PHASE' });
      else st = gameReducer(st, { type: 'UNDO' });

      expect(st.undoStack.length).toBeLessThanOrEqual(30);
      expect(st.seats.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    }
  });
});
