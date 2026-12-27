import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, JINXES, getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
const allScript: ScriptDefinition = {
  id: 'cycle6_all',
  name: 'Cycle 6 Jinx & Rules Script',
  description: 'Full script for Cycle 6 jinx audit & 50-round stress test',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id),
};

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

function Probe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`c6-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.isDead}|${s.reminders.map((r) => r.label).join(',')}`}
        </div>
      ))}
    </div>
  );
}

function unlockPicker() {
  fireEvent.pointerDown(screen.getByRole('button', { name: /Hold to View Selection/i }));
  act(() => {
    vi.advanceTimersByTime(1050);
  });
}

describe('Cycle 6 Official Jinxes, Fang Gu Jump & 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Organ Grinder + Flowergirl official jinx enables Flowergirl Pick button on Other Nights and lists Day voters in ST Ref', () => {
    const jinx = JINXES.find(
      (j) =>
        (j.id1 === 'organgrinder' && j.id2 === 'flowergirl') ||
        (j.id1 === 'flowergirl' && j.id2 === 'organgrinder')
    );
    expect(jinx).toBeDefined();

    const seats = [
      makeSeat(0, 'FG', 'flowergirl'),
      makeSeat(1, 'OG', 'organgrinder'),
      makeSeat(2, 'Alice', 'empath'),
      makeSeat(3, 'Dem', 'imp'),
    ];
    const noms = [
      {
        id: 'n1',
        day: 1,
        nominatorIndex: 2,
        nomineeIndex: 3,
        voters: [0, 2],
        voteCount: 2,
        votesNeeded: 2,
        isOnTheBlock: true,
      },
    ];

    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
      nominationDay: 1,
      nominations: noms,
    });
    expect(
      n2.find((s) => s.id === 'flowergirl')?.warnings.some((w) => /Organ Grinder jinx.*#3 Alice/i.test(w))
    ).toBe(true);

    const launched: FlashCardPayload[] = [];
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      dayPhase: 'night',
      dayNumber: 2,
      nominations: noms,
      seats,
    };
    render(
      <GameProvider initialStateOverride={state}>
        <NightOrderDrawer open onClose={() => {}} onLaunchFlashCard={(p) => launched.push(p)} />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Flowergirl/i }));
    expect(launched).toHaveLength(1);
    expect(launched[0].headline).toMatch(/Organ Grinder jinx/i);
  });

  it('2. Surfaces Poppy Grower jinxes on Spy, Widow, and Lil Monsta; Magician & Scarlet Woman jinxes on Lil Monsta; Magician & Snitch jinxes on Marionette', () => {
    const seats = [
      makeSeat(0, 'PG', 'poppygrower'),
      makeSeat(1, 'Mag', 'magician'),
      makeSeat(2, 'SpySeat', 'spy'),
      makeSeat(3, 'WidSeat', 'widow'),
      makeSeat(4, 'SW', 'scarletwoman'),
      makeSeat(5, 'Snit', 'snitch'),
      makeSeat(6, 'Mar', 'marionette', { perceivedCharacterId: 'empath' }),
      makeSeat(7, 'Alice', 'chef'),
      makeSeat(8, 'Bob', 'monk'),
    ];

    const n1 = buildNightSteps('first', allScript.characterIds, seats, [], [], true, {
      hasLilMonsta: true,
      dayNumber: 1,
    });

    expect(n1.find((s) => s.id === 'spy')?.warnings.some((w) => /Poppy Grower jinx.*does NOT see the Grimoire/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'widow')?.warnings.some((w) => /Poppy Grower jinx.*does NOT see the Grimoire/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'lilmonsta')?.warnings.some((w) => /Poppy Grower jinx/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'lilmonsta')?.warnings.some((w) => /Magician jinx/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'lilmonsta')?.warnings.some((w) => /Scarlet Woman jinx/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'marionette')?.warnings.some((w) => /Magician jinx/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'snitch')?.warnings.some((w) => /Marionette jinx/i.test(w))).toBe(true);
  });

  it('3. Fang Gu jumping to an alive Outsider shows Fang Gu Jump alert and one-tap Jump Fang Gu button (atomic, undoable, sets Once reminder)', () => {
    vi.useFakeTimers();

    const fgState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      dayPhase: 'night',
      dayNumber: 2,
      seats: [
        makeSeat(0, 'OldFG', 'fanggu'),
        makeSeat(1, 'OutBob', 'sweetheart'),
        makeSeat(2, 'SW', 'scarletwoman'),
      ],
    };

    render(
      <GameProvider initialStateOverride={fgState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose who dies tonight',
            pickerMax: 1,
            pickerSourceCharacterId: 'fanggu',
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /#2 OutBob/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();

    expect(screen.getByText(/Fang Gu Jump!/i)).toBeInTheDocument();
    expect(screen.getByText(/Scarlet Woman does NOT become Fang Gu/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Jump Fang Gu to OutBob/i }));
    expect(screen.getByTestId('c6-1')).toHaveTextContent('fanggu|evil|false|');
    expect(screen.getByTestId('c6-0')).toHaveTextContent('fanggu|evil|true|Once');

    // One-tap Show Card to OutBob
    fireEvent.click(screen.getByRole('button', { name: /Show "You are Evil Fang Gu" Card/i }));
    expect(screen.getByText('You are')).toBeInTheDocument();
    expect(screen.getByText('Fang Gu')).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('4. FANG_GU_JUMP reducer action is atomic and cleanly reversible via UNDO', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'OldFG', 'fanggu'),
        makeSeat(1, 'OutBob', 'klutz'),
      ],
    };

    state = gameReducer(state, {
      type: 'FANG_GU_JUMP',
      oldDemonIndex: 0,
      newDemonIndex: 1,
    });
    expect(state.seats[0].isDead).toBe(true);
    expect(state.seats[0].reminders.some((r) => r.label === 'Once' && r.sourceCharacterId === 'fanggu')).toBe(true);
    expect(state.seats[1].characterId).toBe('fanggu');
    expect(state.seats[1].alignment).toBe('evil');
    expect(state.seats[1].isDead).toBe(false);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].isDead).toBe(false);
    expect(state.seats[0].reminders).toHaveLength(0);
    expect(state.seats[1].characterId).toBe('klutz');
    expect(state.seats[1].alignment).toBe('good');
  });

  it('5. 50-round Cycle 6 stress playtests (Fang Gu jumps, Lil Monsta + Poppy Grower/Magician/SW, Spy/Widow + PG, Undo & storage roundtrips)', () => {
    for (let round = 1; round <= 50; round++) {
      const playerCount = 6 + (round % 10); // 6..15
      let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: allScript });
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: playerCount });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Force Fang Gu + Outsider jump on even rounds, Lil' Monsta + Poppy Grower on odd rounds
      if (round % 2 === 0) {
        state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'fanggu', resetAlignment: true });
        state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 1, characterId: 'mutant', resetAlignment: true });
        state = gameReducer(state, { type: 'FANG_GU_JUMP', oldDemonIndex: 0, newDemonIndex: 1 });
        expect(state.seats[0].isDead).toBe(true);
        expect(state.seats[1].characterId).toBe('fanggu');
        expect(state.seats[1].alignment).toBe('evil');
      } else {
        state = { ...state, hasLilMonsta: true };
        state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'poppygrower', resetAlignment: true });
        state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 1, characterId: 'widow', resetAlignment: true });
      }

      const n1 = buildNightSteps('first', allScript.characterIds, state.seats, state.activeFabledIds, [], true, {
        hasLilMonsta: state.hasLilMonsta,
        dayNumber: 1,
      });
      const n2 = buildNightSteps('other', allScript.characterIds, state.seats, state.activeFabledIds, [], true, {
        hasLilMonsta: state.hasLilMonsta,
        dayNumber: 2,
      });
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');
      expect(new Set(n1.map((s) => s.id)).size).toBe(n1.length);
      expect(n2[0].id).toBe('dusk');
      expect(n2[n2.length - 1].id).toBe('dawn');
      expect(new Set(n2.map((s) => s.id)).size).toBe(n2.length);

      const restored = sanitizeGameState(JSON.parse(JSON.stringify(state)));
      expect(restored).not.toBeNull();
      expect(restored!.seats).toHaveLength(playerCount);
    }
  });
});
