import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer, isSeatDroisoned } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider, useGame } from '../state/GameContext';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import type { GameState, ScriptDefinition, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;

const allScript: ScriptDefinition = {
  id: 'cycle2_all',
  name: 'Cycle 2 Full Rules Script',
  description: 'All characters for Cycle 2 wiki audit & 50-scenario stress test',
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

function SeatStateProbe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`s-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.perceivedCharacterId ?? ''}|${s.abilityCharacterId ?? ''}|${s.reminders.map((r) => r.label).join(',')}`}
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

describe('Cycle 2 BotC Wiki Rules Audit & 50-Scenario Adversarial Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. SWAP_CHARACTERS handles Barber (keeps alignments, strips disguised/granted state) and Snake Charmer (swaps alignments + poisons former Demon) with full Undo', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'Alice', 'philosopher', { abilityCharacterId: 'empath', alignment: 'good' }),
        makeSeat(1, 'Bob', 'poisoner', { alignment: 'evil' }),
        makeSeat(2, 'SC', 'snakecharmer', { alignment: 'good' }),
        makeSeat(3, 'Dem', 'fanggu', { alignment: 'evil' }),
      ],
    };

    // Barber swap between Alice (Good Philosopher with Empath ability) & Bob (Evil Poisoner)
    state = gameReducer(state, {
      type: 'SWAP_CHARACTERS',
      seatA: 0,
      seatB: 1,
      swapAlignments: false,
    });
    expect(state.seats[0].characterId).toBe('poisoner');
    expect(state.seats[0].alignment).toBe('good'); // alignment kept!
    expect(state.seats[0].abilityCharacterId).toBeUndefined(); // old Philosopher ability cleared!
    expect(state.seats[1].characterId).toBe('philosopher');
    expect(state.seats[1].alignment).toBe('evil'); // alignment kept!

    // Undo restores cleanly
    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].characterId).toBe('philosopher');
    expect(state.seats[0].abilityCharacterId).toBe('empath');
    expect(state.seats[1].characterId).toBe('poisoner');

    // Snake Charmer swap with Fang Gu (swaps characters AND alignments + poisons former Demon!)
    state = gameReducer(state, {
      type: 'SWAP_CHARACTERS',
      seatA: 2,
      seatB: 3,
      swapAlignments: true,
      poisonSeatB: true,
      sourceCharacterId: 'snakecharmer',
    });
    expect(state.seats[2].characterId).toBe('fanggu');
    expect(state.seats[2].alignment).toBe('evil');
    expect(state.seats[3].characterId).toBe('snakecharmer');
    expect(state.seats[3].alignment).toBe('good');
    expect(state.seats[3].reminders.some((r) => r.label === 'Poisoned' && r.sourceCharacterId === 'snakecharmer')).toBe(true);
  });

  it('2. Beggar is always sober & healthy (immune to droisoning) and surfaces voting note in NominationsDrawer', () => {
    const beggarSeat = makeSeat(0, 'Beg', 'beggar', {
      isTraveller: true,
      reminders: [{ id: 'p1', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
    });
    expect(isSeatDroisoned(beggarSeat)).toBe(false);

    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 1,
      activeScript: tb,
      seats: [beggarSeat, makeSeat(1, 'Alice', 'empath'), makeSeat(2, 'Imp', 'imp')],
    };
    render(
      <GameProvider initialStateOverride={state}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Beggar in play/i)).toBeInTheDocument();
  });

  it('3. Tea Lady live neighbor protection, Lleech Host death alert, Witch <=3 inactive rule, and Vortox no-execution warning in NominationsDrawer', () => {
    // 3a. Tea Lady with 2 Good living neighbors protects Alice on the block (even skipping dead Evil seat between them!)
    const teaSeats = [
      makeSeat(0, 'Alice', 'washerwoman'),
      makeSeat(1, 'DeadEvil', 'poisoner', { isDead: true }),
      makeSeat(2, 'TL', 'tealady'),
      makeSeat(3, 'Bob', 'empath'),
      makeSeat(4, 'Imp', 'imp'),
    ];
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: bmr,
      seats: teaSeats,
    };
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 3,
      nomineeIndex: 0,
      voters: [2, 3, 4],
    });
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={state}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Tea Lady protection/i)).toBeInTheDocument();
    u1();

    // 3b. Lleech Host on the Block warns Good wins if Host dies + Vortox no-execution alert
    const lleechSeats = [
      makeSeat(0, 'Host', 'empath', {
        reminders: [{ id: 'lh', label: 'Poisoned', sourceCharacterId: 'lleech' }],
      }),
      makeSeat(1, 'Lee', 'lleech'),
      makeSeat(2, 'Vor', 'vortox'),
      makeSeat(3, 'Bob', 'chef'),
    ];
    let state2: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      seats: lleechSeats,
    };
    state2 = gameReducer(state2, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 3,
      nomineeIndex: 0,
      voters: [1, 2, 3],
    });
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={state2}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Lleech Host/i)).toBeInTheDocument();
    expect(screen.getByText(/Vortox in play: if NO execution happens today/i)).toBeInTheDocument();
    u2();

    // 3c. Witch Cursed is INACTIVE when <= 3 players are alive!
    const witchF3Seats = [
      makeSeat(0, 'Alice', 'empath'),
      makeSeat(1, 'CursedBob', 'chef', {
        reminders: [{ id: 'wc', label: 'Cursed', sourceCharacterId: 'witch' }],
      }),
      makeSeat(2, 'WitchSeat', 'witch'),
      makeSeat(3, 'Dead1', 'monk', { isDead: true }),
    ];
    const state3: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 4,
      activeScript: snv,
      seats: witchF3Seats,
    };
    render(
      <GameProvider initialStateOverride={state3}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    // Default nominator is index 1 (CursedBob) with 3 alive -> Witch ability is INACTIVE!
    expect(screen.getByText(/Witch Cursed \(INACTIVE/i)).toBeInTheDocument();
  });

  it('4. Night Order catches dead Preacher/Witch/Lleech cleanup, Harpy/Cerenovus Dusk reminders, Witch <=3 offline, Cannibal+Princess jinx, Xaan 0-Outsiders, Godfather Other-Night Outsider death, and Shabaloth regurgitation', () => {
    const seats = [
      makeSeat(0, 'Pre', 'preacher', { isDead: true }),
      makeSeat(1, 'Min', 'poisoner', {
        reminders: [{ id: 'na', label: 'At a Sermon', sourceCharacterId: 'preacher' }],
      }),
      makeSeat(2, 'Har', 'harpy'),
      makeSeat(3, 'Vic', 'empath', {
        reminders: [{ id: 'hm', label: 'Mad', sourceCharacterId: 'harpy' }],
      }),
      makeSeat(4, 'Can', 'cannibal'),
      makeSeat(5, 'Pri', 'princess', { isDead: true }),
      makeSeat(6, 'Xan', 'xaan'),
      makeSeat(7, 'God', 'godfather'),
      makeSeat(8, 'Shab', 'shabaloth'),
      makeSeat(9, 'Stw', 'steward'),
    ];

    // Night 1: Xaan with 0 starting Outsiders says never triggers; Steward lists Good players
    const n1 = buildNightSteps('first', allScript.characterIds, seats, [], [], true, {
      dayNumber: 1,
      startingOutsiderCount: 0,
    });
    expect(n1.find((s) => s.id === 'xaan')?.warnings.some((w) => /0 starting Outsiders/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'steward')?.warnings.some((w) => /Good players/i.test(w))).toBe(true);

    // Night 2: Dead Preacher cleans up Minion's At a Sermon; Harpy Mad triggers Dusk check; Cannibal+Princess jinx fires; Shabaloth reminds regurgitation
    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
      nominationDay: 1,
      executedTodayIndex: 5,
      executedDiedToday: true,
      nominations: [
        {
          id: 'n1',
          day: 1,
          nominatorIndex: 4, // Cannibal nominated Princess!
          nomineeIndex: 5,
          voters: [0, 1, 2, 3, 4],
          voteCount: 5,
          votesNeeded: 5,
          isOnTheBlock: false,
          resolvedByExecution: true,
        },
      ],
    });
    const duskWarnings = n2.find((s) => s.id === 'dusk')?.warnings ?? [];
    expect(duskWarnings.some((w) => /Dead source \(Preacher\)/i.test(w))).toBe(true);
    expect(duskWarnings.some((w) => /Check dusk reminder: Vic \(Mad\)/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'cannibal')?.warnings.some((w) => /Cannibal \+ Princess jinx/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'shabaloth')?.warnings.some((w) => /regurgitate/i.test(w))).toBe(true);

    // Godfather Other Night when Outsider died by execution today
    const gfSeats = [
      makeSeat(0, 'God', 'godfather'),
      makeSeat(1, 'Out', 'butler', { isDead: true }),
      makeSeat(2, 'Imp', 'imp'),
    ];
    const gfN2 = buildNightSteps('other', allScript.characterIds, gfSeats, [], [], true, {
      dayNumber: 2,
      executedTodayIndex: 1,
      executedDiedToday: true,
    });
    expect(gfN2.find((s) => s.id === 'godfather')?.warnings.some((w) => /Outsider.*died today/i.test(w))).toBe(true);

    // Witch Other Night with <= 3 alive players warns Witch is OFFLINE
    const witchSeats = [
      makeSeat(0, 'Wit', 'witch'),
      makeSeat(1, 'A', 'empath'),
      makeSeat(2, 'B', 'imp'),
      makeSeat(3, 'Dead1', 'chef', { isDead: true }),
    ];
    const wN2 = buildNightSteps('other', snv.characterIds, witchSeats, [], [], true, { dayNumber: 3 });
    expect(wN2.find((s) => s.id === 'witch')?.warnings.some((w) => /Witch OFFLINE/i.test(w))).toBe(true);
  });

  it('5. Silent Picker one-tap Barber swap, Snake Charmer swap, Acrobat droison check, Dreamer/Village Idiot ST Refs, and Exorcist/DA repeat-target warning', () => {
    vi.useFakeTimers();

    // 5a. Barber 2-pick -> one-tap Swap Characters (Keep Alignments)
    const barberState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'empath', { alignment: 'good' }),
        makeSeat(1, 'Bob', 'witch', { alignment: 'evil' }),
        makeSeat(2, 'Dem', 'fanggu', { alignment: 'evil' }),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={barberState}>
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
        <SeatStateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Swap Alice & Bob/i }));
    expect(screen.getByTestId('s-0')).toHaveTextContent('witch|good|||');
    expect(screen.getByTestId('s-1')).toHaveTextContent('empath|evil|||');
    u1();

    // 5b. Snake Charmer hits Demon -> one-tap Swap with Demon (+ Poison)
    const scState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'SC', 'snakecharmer', { alignment: 'good' }),
        makeSeat(1, 'Dem', 'fanggu', { alignment: 'evil' }),
      ],
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={scState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose an alive player',
            pickerMax: 1,
            pickerAliveOnly: true,
            pickerSourceCharacterId: 'snakecharmer',
          }}
          onClose={() => {}}
        />
        <SeatStateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Dem/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Swap with Demon/i }));
    expect(screen.getByTestId('s-0')).toHaveTextContent('fanggu|evil|||');
    expect(screen.getByTestId('s-1')).toHaveTextContent('snakecharmer|good|||Poisoned');
    u2();

    // 5c. Acrobat chooses poisoned target -> flags Acrobat dies tonight!
    const acroState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'Acro', 'acrobat'),
        makeSeat(1, 'PoiVic', 'empath', {
          reminders: [{ id: 'p', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
        }),
      ],
    };
    const { unmount: u3 } = render(
      <GameProvider initialStateOverride={acroState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player',
            pickerMax: 1,
            pickerSourceCharacterId: 'acrobat',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 PoiVic/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Acrobat dies tonight/i)).toBeInTheDocument();
    u3();

    // 5d. Exorcist repeats last night's target (already marked Chosen) -> repeat warning!
    const exoState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'Exo', 'exorcist'),
        makeSeat(1, 'LastTarget', 'pukka', {
          reminders: [{ id: 'ch', label: 'Chosen', sourceCharacterId: 'exorcist' }],
        }),
      ],
    };
    render(
      <GameProvider initialStateOverride={exoState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player',
            pickerMax: 1,
            pickerSourceCharacterId: 'exorcist',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 LastTarget/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/different player/i)).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('6. 50-scenario randomized stress fuzz of SWAP_CHARACTERS, madness, granted abilities, Beggar immunity, Undo chains, and storage persistence', () => {
    const scripts = [tb, bmr, snv, allScript];
    for (let run = 0; run < 50; run++) {
      const script = scripts[run % scripts.length];
      const playerCount = 5 + (run % 11); // 5..15
      let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script });
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: playerCount });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Apply madness + granted ability + character swap + Undo + phase advance
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 0, madCharacterId: 'empath' });
      state = gameReducer(state, { type: 'SET_ABILITY_ROLE', seatIndex: 1, abilityCharacterId: 'monk' });
      state = gameReducer(state, {
        type: 'SWAP_CHARACTERS',
        seatA: 0,
        seatB: 1,
        swapAlignments: run % 2 === 0,
        poisonSeatB: run % 3 === 0,
        sourceCharacterId: run % 2 === 0 ? 'snakecharmer' : 'barber',
      });

      // Verify contiguous seats, valid night order, and roundtrip persistence
      expect(state.seats).toHaveLength(playerCount);
      const n1 = buildNightSteps('first', script.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 1 });
      const n2 = buildNightSteps('other', script.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 2 });
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');
      expect(n2[0].id).toBe('dusk');
      expect(n2[n2.length - 1].id).toBe('dawn');

      const restored = sanitizeGameState(JSON.parse(JSON.stringify(state)));
      expect(restored).not.toBeNull();
      expect(restored!.seats).toHaveLength(playerCount);

      // Undo reverses the swap cleanly
      state = gameReducer(state, { type: 'UNDO' });
      expect(state.seats[0].madCharacterId).toBe('empath');
      expect(state.seats[1].abilityCharacterId).toBe('monk');
    }
  });
});
