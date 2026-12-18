import { describe, it, expect } from 'vitest';
import { createInitialState, gameReducer } from '../gameReducer';
import { CURATED_SCRIPTS } from '../../data/catalog';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

describe('gameReducer lifecycle', () => {
  it('runs setup -> draw -> unlock gate -> grimoire -> player-script lock flow', () => {
    let state = createInitialState();
    state = gameReducer(state, { type: 'SELECT_SCRIPT', script: tb });
    expect(state.phase).toBe('setup');

    state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: 7 });
    state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
    expect(state.bag.reduce((s, e) => s + e.count, 0)).toBe(7);

    state = gameReducer(state, { type: 'START_ROLE_DRAW' });
    expect(state.phase).toBe('draw');
    expect(state.drawDeck).toHaveLength(7);

    for (let i = 0; i < 7; i++) {
      state = gameReducer(state, { type: 'REVEAL_CURRENT_DRAW' });
      expect(state.drawRevealed).toBe(true);
      state = gameReducer(state, { type: 'HIDE_AND_ADVANCE_DRAW' });
    }

    // Must land on unlock gate, NEVER directly in grimoire
    expect(state.phase).toBe('unlock');
    expect(state.seats).toHaveLength(7);

    state = gameReducer(state, { type: 'UNLOCK_GRIMOIRE' });
    expect(state.phase).toBe('grimoire');

    state = gameReducer(state, { type: 'OPEN_PLAYER_SCRIPT' });
    expect(state.phase).toBe('player-script');

    state = gameReducer(state, { type: 'UNLOCK_GRIMOIRE' });
    expect(state.phase).toBe('grimoire');
  });

  it('supports Grimoire mutations, Undo stack, and Marionette assignment preserving perceived role', () => {
    let state = createInitialState();
    state = gameReducer(state, { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: 7 });
    state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

    state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: 0 });
    expect(state.seats[0].isDead).toBe(true);

    state = gameReducer(state, {
      type: 'ADD_REMINDER',
      seatIndex: 0,
      label: 'Poisoned',
      sourceCharacterId: 'poisoner',
    });
    expect(state.seats[0].reminders).toHaveLength(1);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].reminders).toHaveLength(0);
    expect(state.seats[0].isDead).toBe(true);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].isDead).toBe(false);

    const goodSeat = state.seats.find((s) => s.alignment === 'good')!;
    const goodOrigChar = goodSeat.perceivedCharacterId ?? goodSeat.characterId;
    state = gameReducer(state, { type: 'ASSIGN_MARIONETTE', seatIndex: goodSeat.index });
    expect(state.seats[goodSeat.index].characterId).toBe('marionette');
    expect(state.seats[goodSeat.index].perceivedCharacterId).toBe(goodOrigChar);
    expect(state.seats[goodSeat.index].alignment).toBe('evil');
    expect(state.seats[goodSeat.index].reminders.some((r) => r.label === 'Is the Marionette')).toBe(true);
  });

  it('preserves script and seat names when starting New Game with options', () => {
    let state = createInitialState();
    state = gameReducer(state, { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: 5 });
    state = gameReducer(state, { type: 'SET_SEAT_NAME', index: 0, name: 'Alice' });
    state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

    state = gameReducer(state, {
      type: 'NEW_GAME',
      keepScript: true,
      keepNames: true,
    });
    expect(state.phase).toBe('setup');
    expect(state.activeScript?.id).toBe('tb');
    expect(state.seatNames[0]).toBe('Alice');
    expect(state.seats).toHaveLength(0);
  });
});
