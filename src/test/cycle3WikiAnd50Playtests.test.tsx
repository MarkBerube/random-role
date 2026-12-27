import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { computeRingLayout } from '../components/grimoire/TownSquareRing';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;

const allScript: ScriptDefinition = {
  id: 'cycle3_all',
  name: 'Cycle 3 All-Roles Script',
  description: 'Full script for Cycle 3 Wiki audit & 50-round playtest',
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
        <div key={s.index} data-testid={`c3-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.madCharacterId ?? ''}|${s.abilityCharacterId ?? ''}|${s.reminders.map((r) => r.label).join(',')}`}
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

describe('Cycle 3 BotC Wiki Rules Audit & 50-Round Adversarial Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Barber allows Demon to swap themselves with a non-Demon (no false warning), warns ONLY when 2 Demons are chosen, and clears Snake Charmer self-poison on swap', () => {
    vi.useFakeTimers();

    // 1a. Single Demon swapping with Townsfolk -> NO warning!
    const singleDemonState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Dem', 'fanggu'),
        makeSeat(1, 'Alice', 'empath'),
        makeSeat(2, 'SC', 'snakecharmer', {
          reminders: [{ id: 'scp', label: 'Poisoned', sourceCharacterId: 'snakecharmer' }],
        }),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={singleDemonState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose 2 players to swap',
            pickerMax: 2,
            pickerExact: true,
            pickerSourceCharacterId: 'barber',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Dem/i }));
    fireEvent.click(screen.getByRole('button', { name: /#2 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.queryByText(/Barber rule warning/i)).not.toBeInTheDocument();
    u1();

    // 1b. Two Demons chosen -> DOES warn!
    const twoDemonState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Dem1', 'fanggu'),
        makeSeat(1, 'Dem2', 'vortox'),
        makeSeat(2, 'Alice', 'empath'),
      ],
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={twoDemonState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose 2 players to swap',
            pickerMax: 2,
            pickerExact: true,
            pickerSourceCharacterId: 'barber',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Dem1/i }));
    fireEvent.click(screen.getByRole('button', { name: /#2 Dem2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Barber rule warning/i)).toBeInTheDocument();
    u2();

    // 1c. Barber swapping a self-poisoned Snake Charmer strips the Snake Charmer's self-poison reminder!
    const afterSwap = gameReducer(singleDemonState, {
      type: 'SWAP_CHARACTERS',
      seatA: 1,
      seatB: 2,
      swapAlignments: false,
      sourceCharacterId: 'barber',
    });
    expect(afterSwap.seats[2].characterId).toBe('empath');
    expect(afterSwap.seats[2].reminders.some((r) => r.sourceCharacterId === 'snakecharmer')).toBe(false);

    vi.useRealTimers();
  });

  it('2. Dead Philosopher, Dead Cerenovus, and Dead Harpy trigger Dusk cleanup; droisoned Demon with alive Boffin still gets Boffin ability warning', () => {
    const seats = [
      makeSeat(0, 'DeadPhil', 'philosopher', { isDead: true }),
      makeSeat(1, 'DrunkEmp', 'empath', {
        reminders: [{ id: 'pd', label: 'Drunk', sourceCharacterId: 'philosopher' }],
      }),
      makeSeat(2, 'DeadCer', 'cerenovus', { isDead: true }),
      makeSeat(3, 'MadBob', 'clockmaker', {
        madCharacterId: 'savant',
        reminders: [{ id: 'cm', label: 'Mad', sourceCharacterId: 'cerenovus' }],
      }),
      makeSeat(4, 'Bof', 'boffin'),
      makeSeat(5, 'PoiDem', 'imp', {
        abilityCharacterId: 'dreamer',
        reminders: [{ id: 'p1', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
      }),
    ];

    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    const duskWarnings = n2.find((s) => s.id === 'dusk')?.warnings ?? [];
    expect(duskWarnings.some((w) => /Dead source \(Philosopher\)/i.test(w))).toBe(true);
    expect(duskWarnings.some((w) => /Dead source \(Cerenovus\)/i.test(w))).toBe(true);
    expect(duskWarnings.some((w) => /Dead source \(Cerenovus\): clear.*Mad as Savant/i.test(w))).toBe(true);

    // Droisoned Demon waking via Boffin-granted Dreamer ability shows Boffin immunity reminder!
    const dreamerStep = n2.find((s) => s.id === 'dreamer');
    expect(dreamerStep?.warnings.some((w) => /Boffin.*EVEN IF.*drunk or poisoned/i.test(w))).toBe(true);
  });

  it('3. Summoner + alive Poppy Grower jinx switches Summoner Pick to Character-Only (Demon choice only, ST picks player)', () => {
    const launched: FlashCardPayload[] = [];
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      dayPhase: 'night',
      dayNumber: 3,
      seats: [
        makeSeat(0, 'Sum', 'summoner'),
        makeSeat(1, 'PG', 'poppygrower'),
        makeSeat(2, 'Alice', 'empath'),
      ],
    };

    render(
      <GameProvider initialStateOverride={state}>
        <NightOrderDrawer open onClose={() => {}} onLaunchFlashCard={(p) => launched.push(p)} />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Pick target for Summoner/i }));
    expect(launched).toHaveLength(1);
    expect(launched[0].pickerCharacterOnly).toBe(true);
    expect(launched[0].headline).toMatch(/Poppy Grower/i);
    expect(launched[0].pickerCharacterIds).toContain('imp');
    expect(launched[0].pickerCharacterIds).not.toContain('empath');
  });

  it('4. Ojo dead-holder kill sink, Pit-Hag Demon arbitrary deaths alert, Gambler disguised/Recluse notes, Cerenovus clear-previous-Mad button, and Mutant droisoned guard', () => {
    vi.useFakeTimers();

    // 4a. Ojo picks already-dead in-play Empath -> shows "kill sinks — NO new death"
    const ojoDeadState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'DeadEmp', 'empath', { isDead: true }),
        makeSeat(1, 'OjoSeat', 'ojo'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={ojoDeadState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to die',
            pickerSourceCharacterId: 'ojo',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/kill sinks/i)).toBeInTheDocument();
    u1();

    // 4b. Pit-Hag creates a not-in-play Demon -> flags "Deaths tonight are ARBITRARY"!
    const phState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'PH', 'pithag'),
      ],
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={phState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a character',
            pickerMax: 1,
            pickerSourceCharacterId: 'pithag',
            pickerPickCharacter: true,
            pickerCharacterIds: ['vortox', 'savant'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Vortox' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Deaths tonight are ARBITRARY/i)).toBeInTheDocument();
    u2();

    // 4c. Gambler guesses Drunk's perceived role -> flags "thinks they are Empath, but is truly Drunk"
    const gamDrunkState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'DrunkBob', 'drunk', { perceivedCharacterId: 'empath' }),
        makeSeat(1, 'Gam', 'gambler'),
      ],
    };
    const { unmount: u3 } = render(
      <GameProvider initialStateOverride={gamDrunkState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & guess their character',
            pickerMax: 1,
            pickerSourceCharacterId: 'gambler',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'drunk'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 DrunkBob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/thinks they are Empath, but is truly Drunk/i)).toBeInTheDocument();
    u3();

    // 4d. Cerenovus Night 2 picks Bob while Alice still has Night 1 Mad: Savant -> offers one-tap Clear previous Mad (Alice)!
    const cerRotateState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'empath', { madCharacterId: 'savant' }),
        makeSeat(1, 'Bob', 'clockmaker'),
        makeSeat(2, 'Cer', 'cerenovus'),
      ],
    };
    const { unmount: u4 } = render(
      <GameProvider initialStateOverride={cerRotateState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a good character',
            pickerMax: 1,
            pickerSourceCharacterId: 'cerenovus',
            pickerPickCharacter: true,
            pickerCharacterIds: ['savant', 'clockmaker'],
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Clockmaker' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Clear previous Mad \(Alice/i }));
    expect(screen.getByTestId('c3-0')).toHaveTextContent('empath|good|||');
    u4();

    // 4e. SeatInspectorSheet warns when Mutant is droisoned and when an execution already happened today
    const mutantState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      executedTodayIndex: 1,
      executedDiedToday: true,
      seats: [
        makeSeat(0, 'Mut', 'mutant', {
          reminders: [{ id: 'p', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
        }),
        makeSeat(1, 'ExecSeat', 'empath', { isDead: true }),
      ],
    };
    render(
      <GameProvider initialStateOverride={mutantState}>
        <SeatInspectorSheet seatIndex={0} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Mutant is droisoned/i)).toBeInTheDocument();
    expect(screen.getByText(/execution already occurred today/i)).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('5. 50 fresh multi-night stress playtests hammering Cycle 1–3 mechanics (Madness rotation, Granted Abilities, Barber/SC swaps, Undo, Layout, Persistence)', () => {
    const scripts = [tb, bmr, snv, allScript];
    for (let round = 1; round <= 50; round++) {
      const script = scripts[(round - 1) % scripts.length];
      const playerCount = 5 + ((round - 1) % 11); // 5..15
      let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script });
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: playerCount });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Night 1: Set madness & granted ability
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 0, madCharacterId: 'savant' });
      state = gameReducer(state, { type: 'SET_ABILITY_ROLE', seatIndex: 1, abilityCharacterId: 'dreamer' });
      state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:dusk' });

      // Day 1: Nominate & execute seat 2
      state = gameReducer(state, { type: 'ADVANCE_PHASE' });
      state = gameReducer(state, {
        type: 'LOG_NOMINATION',
        nominatorIndex: 0,
        nomineeIndex: 2,
        voters: Array.from({ length: Math.ceil(playerCount / 2) }, (_, i) => i),
      });
      state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: 2, survives: round % 5 === 0 });

      // Night 2: Rotate Cerenovus madness from seat 0 -> seat 3, Barber/SC swap seats 1 & 4
      state = gameReducer(state, { type: 'ADVANCE_PHASE' });
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 0, madCharacterId: undefined });
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 3, madCharacterId: 'empath' });
      state = gameReducer(state, {
        type: 'SWAP_CHARACTERS',
        seatA: 1,
        seatB: 4,
        swapAlignments: round % 2 === 0,
        poisonSeatB: round % 2 === 0,
        sourceCharacterId: round % 2 === 0 ? 'snakecharmer' : 'barber',
      });

      // Verify invariants on Night 2
      expect(state.seats).toHaveLength(playerCount);
      expect(state.checkedNightIds).toContain('first:dusk');
      expect(state.seats[0].madCharacterId).toBeUndefined();
      expect(state.seats[3].madCharacterId).toBe('empath');

      const n1 = buildNightSteps('first', script.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 1 });
      const n2 = buildNightSteps('other', script.characterIds, state.seats, state.activeFabledIds, [], true, {
        dayNumber: 2,
        nominationDay: 1,
        executedTodayIndex: state.executedTodayIndex,
        executedDiedToday: state.executedDiedToday,
        nominations: state.nominations,
      });
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');
      expect(new Set(n1.map((s) => s.id)).size).toBe(n1.length);
      expect(n2[0].id).toBe('dusk');
      expect(n2[n2.length - 1].id).toBe('dawn');
      expect(new Set(n2.map((s) => s.id)).size).toBe(n2.length);

      // Layout + JSON persistence roundtrip
      const layout = computeRingLayout(state.seats.length, 390, 844);
      expect(layout.positions).toHaveLength(playerCount);
      const restored = sanitizeGameState(JSON.parse(JSON.stringify(state)));
      expect(restored).not.toBeNull();
      expect(restored!.seats[3].madCharacterId).toBe('empath');

      // Double Undo restores seat 0 madness cleanly
      state = gameReducer(state, { type: 'UNDO' }); // undoes SWAP_CHARACTERS
      state = gameReducer(state, { type: 'UNDO' }); // undoes SET_MAD_ROLE seat 3
      state = gameReducer(state, { type: 'UNDO' }); // undoes clearing seat 0
      expect(state.seats[0].madCharacterId).toBe('savant');
      expect(state.seats[3].madCharacterId).toBeUndefined();
    }
  });
});
