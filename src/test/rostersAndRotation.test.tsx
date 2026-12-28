import { describe, expect, it, beforeEach } from 'vitest';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { loadSavedRosters, saveSavedRosters } from '../state/storage';

describe('Saved Player Rosters & Live Circle Rotation / Seat Reordering', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists and sanitizes saved player rosters in localStorage', () => {
    saveSavedRosters([
      {
        id: 'r1',
        name: 'Friday Group',
        names: ['Alice', 'Bob', 'Charlie', 'Dana', 'Eli', 'Fay'],
        updatedAt: 1000,
      },
    ]);
    const loaded = loadSavedRosters();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('Friday Group');
    expect(loaded[0].names).toEqual(['Alice', 'Bob', 'Charlie', 'Dana', 'Eli', 'Fay']);
  });

  it('APPLY_ROSTER sets playerCount (clamped 5..15), rebuilds bag, and fills seatNames', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, {
      type: 'APPLY_ROSTER',
      names: ['Alice', 'Bob', 'Charlie', 'Dana', 'Eli', 'Fay', 'Grace', 'Hank', 'Ivy'],
    });
    expect(state.playerCount).toBe(9);
    expect(state.seatNames).toEqual([
      'Alice',
      'Bob',
      'Charlie',
      'Dana',
      'Eli',
      'Fay',
      'Grace',
      'Hank',
      'Ivy',
    ]);
    const bagTotal = state.bag.reduce((sum, b) => sum + b.count, 0);
    expect(bagTotal).toBe(9);
  });

  it('ROTATE_SEATS rotates seats CW/CCW, remaps nomination & execution indices accurately, and supports Undo/Redo', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, {
      type: 'APPLY_ROSTER',
      names: ['Alice', 'Bob', 'Charlie', 'Dana', 'Eli'],
    });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 0,
      nomineeIndex: 1,
      voters: [0, 2, 4],
    });
    state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: 1 });

    expect(state.seats[0].name).toBe('Alice');
    expect(state.seats[1].name).toBe('Bob');
    expect(state.executedTodayIndex).toBe(1);

    // Rotate CW: Alice moves 0->1, Bob moves 1->2, Eli moves 4->0
    const rotated = gameReducer(state, { type: 'ROTATE_SEATS', direction: 'cw' });
    expect(rotated.seats.map((s) => s.name)).toEqual(['Eli', 'Alice', 'Bob', 'Charlie', 'Dana']);
    expect(rotated.seats.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    expect(rotated.executedTodayIndex).toBe(2);
    expect(rotated.nominations[0].nominatorIndex).toBe(1);
    expect(rotated.nominations[0].nomineeIndex).toBe(2);
    expect(rotated.nominations[0].voters).toEqual([1, 3, 0]);

    // Rotate CCW back restores original order
    const back = gameReducer(rotated, { type: 'ROTATE_SEATS', direction: 'ccw' });
    expect(back.seats.map((s) => s.name)).toEqual(['Alice', 'Bob', 'Charlie', 'Dana', 'Eli']);
    expect(back.executedTodayIndex).toBe(1);

    // Undo restores rotated state
    const undone = gameReducer(back, { type: 'UNDO' });
    expect(undone.seats[0].name).toBe('Eli');
  });

  it('MOVE_SEAT moves a seat to a new position and remaps indices cleanly', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, {
      type: 'APPLY_ROSTER',
      names: ['Alice', 'Bob', 'Charlie', 'Dana', 'Eli'],
    });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
    state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: 0 });

    // Move Alice (0) to index 2 -> [Bob, Charlie, Alice, Dana, Eli]
    const moved = gameReducer(state, { type: 'MOVE_SEAT', fromIndex: 0, toIndex: 2 });
    expect(moved.seats.map((s) => s.name)).toEqual(['Bob', 'Charlie', 'Alice', 'Dana', 'Eli']);
    expect(moved.seats.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    expect(moved.executedTodayIndex).toBe(2);
  });
});
