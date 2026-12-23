import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState, consumePlayerPickerLock } from '../state/storage';
import { GameProvider, useGame } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['imp', 'poisoner', 'scarletwoman', 'legion', 'summoner'].includes(characterId) ? 'evil' : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

function SeatsProbe() {
  const { state } = useGame();
  return (
    <div>
      <span data-testid="seat0-reminders">
        {state.seats[0]?.reminders.map((r) => r.label).join(',')}
      </span>
      <span data-testid="seat0-dead">{String(state.seats[0]?.isDead)}</span>
      <span data-testid="seat2-ghost">{String(state.seats[2]?.hasGhostVote)}</span>
    </div>
  );
}

describe('First Night Check Persistence, Storyteller Live Stats, Silent Picker & 5-Round Fixes', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves First Night checkmarks across Day 2-3 AND across unrelated UNDO while resetting Other Night checks', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'poisoner'),
        makeSeat(2, 'Cara', 'imp'),
      ],
    };

    // Add reminder, then check off Night 1 steps, then UNDO reminder -> Night 1 checks MUST stay!
    state = gameReducer(state, { type: 'ADD_REMINDER', seatIndex: 0, label: 'Poisoned', sourceCharacterId: 'poisoner' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:dusk' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:poisoner' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:washerwoman' });

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].reminders).toHaveLength(0);
    expect(state.checkedNightIds).toContain('first:dusk');
    expect(state.checkedNightIds).toContain('first:poisoner');
    expect(state.checkedNightIds).toContain('first:washerwoman');

    // Night 1 -> Day 1 -> Night 2 -> check Other -> Day 2 -> Night 3
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayNumber).toBe(2);
    expect(state.checkedNightIds).toContain('first:washerwoman');

    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'other:imp' });
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayNumber).toBe(3);

    expect(state.checkedNightIds).toContain('first:dusk');
    expect(state.checkedNightIds).toContain('first:poisoner');
    expect(state.checkedNightIds).toContain('first:washerwoman');
    expect(state.checkedNightIds).not.toContain('other:imp');
  });

  it('displays live Storyteller Stats including available vs spent ghost votes, alive Good/Evil, and interactive ghost-vote toggle', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'day',
      dayNumber: 2,
      checkedNightIds: ['first:dusk', 'first:poisoner'],
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'empath', {
          reminders: [{ id: 'p1', sourceCharacterId: 'poisoner', label: 'Poisoned' }],
        }),
        makeSeat(2, 'Cara', 'chef', { isDead: true, hasGhostVote: true }),
        makeSeat(3, 'Dave', 'monk', { isDead: true, hasGhostVote: false }),
        makeSeat(4, 'Eve', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
        <SeatsProbe />
      </GameProvider>
    );

    expect(screen.getByText(/Ghost votes:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Storyteller stats/i }));
    expect(screen.getByText('Storyteller Live Stats')).toBeInTheDocument();
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('1 / 2 dead');

    fireEvent.click(screen.getByRole('button', { name: /#3 Cara/i }));
    expect(screen.getByTestId('seat2-ghost')).toHaveTextContent('false');
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('0 / 2 dead');

    fireEvent.click(screen.getByRole('button', { name: /Restore All Ghost Votes/i }));
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('2 / 2 dead');
  });

  it('enforces Hold-to-Unlock + reload lock + Skip cleanup + role-specific deduplicated reminders on Silent Player Target Picker', () => {
    vi.useFakeTimers();
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'night',
      dayNumber: 2,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'monk'),
        makeSeat(2, 'Eve', 'poisoner'),
      ],
    };

    const { rerender } = render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player',
            pickerMax: 1,
            pickerSourceCharacterId: 'poisoner',
          }}
          onClose={() => {}}
        />
        <SeatsProbe />
      </GameProvider>
    );

    // Reload lock is active while player holds device
    expect(localStorage.getItem('botc_picker_locked_v1')).toBe('1');
    expect(screen.queryByText(/Washerwoman/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Poisoner/i)).not.toBeInTheDocument();

    // Tap #1 Alice then click Skip -> clears selection!
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Skip \/ Choose No One/i }));
    expect(screen.getByText('Selection Recorded')).toBeInTheDocument();

    // Hold-to-Unlock required even with blank PIN
    const holdBtn = screen.getByRole('button', { name: /Hold to View Selection/i });
    fireEvent.pointerDown(holdBtn);
    act(() => {
      vi.advanceTimersByTime(1050);
    });
    expect(screen.getByText(/No player selected/i)).toBeInTheDocument();
    expect(consumePlayerPickerLock()).toBe(false);

    // Second pick: Poisoner confirms #1 Alice -> gets "+ Poisoned Reminder" (deduplicated) and NO bright-red Mark Dead Now
    rerender(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player to poison',
            pickerMax: 1,
            pickerSourceCharacterId: 'poisoner',
          }}
          onClose={() => {}}
        />
        <SeatsProbe />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    const holdBtn2 = screen.getByRole('button', { name: /Hold to View Selection/i });
    fireEvent.pointerDown(holdBtn2);
    act(() => {
      vi.advanceTimersByTime(1050);
    });

    expect(screen.getByText('Poisoner chose:')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark Dead Now/i })).not.toBeInTheDocument();
    const poisonBtn = screen.getByRole('button', { name: /\+ Poisoned Reminder/i });
    fireEvent.click(poisonBtn);
    expect(screen.getByTestId('seat0-reminders')).toHaveTextContent('Poisoned');
    expect(screen.getByRole('button', { name: /Poisoned Added/i })).toBeDisabled();
    vi.useRealTimers();
  });

  it('fixes Flowergirl/Town Crier Day->Night off-by-one, dead Courtier Dusk cleanup, Clockmaker+Summoner, Butcher 2nd execution, Legion failed vote, Toymaker bluffs, dead re-execution & storage fuzz', () => {
    // 1. Flowergirl & Town Crier on Night 2 read Day 1 nominations -> Yes
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'day',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'FG', 'flowergirl'),
        makeSeat(1, 'TC', 'towncrier'),
        makeSeat(2, 'Min', 'poisoner'),
        makeSeat(3, 'Dem', 'imp'),
        makeSeat(4, 'Court', 'courtier', { isDead: true }),
      ],
    };
    state = gameReducer(state, { type: 'ADD_REMINDER', seatIndex: 0, label: 'Drunk 3', sourceCharacterId: 'courtier' });
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 2, nomineeIndex: 0, voters: [2, 3] });
    state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Day 1 -> Night 2
    const night2Steps = buildNightSteps('other', ['flowergirl', 'towncrier', 'poisoner', 'imp', 'courtier'], state.seats, [], [], true, {
      dayNumber: state.dayNumber,
      nominations: state.nominations,
    });
    expect(night2Steps.find((s) => s.id === 'flowergirl')?.warnings.some((w) => /Demon voted today\? Yes/i.test(w))).toBe(true);
    expect(night2Steps.find((s) => s.id === 'towncrier')?.warnings.some((w) => /Minion nominated today\? Yes/i.test(w))).toBe(true);
    // Dead Courtier emits Dead source cleanup (not countdown)
    expect(night2Steps.find((s) => s.id === 'dusk')?.warnings.some((w) => /Dead source \(Courtier\)/i.test(w))).toBe(true);

    // 2. Clockmaker + Summoner measures distance to OTHER Minion (not 0 to itself)
    const cmSeats = [
      makeSeat(0, 'Sum', 'summoner'),
      makeSeat(1, 'CM', 'clockmaker'),
      makeSeat(2, 'WW', 'washerwoman'),
      makeSeat(3, 'Min', 'poisoner'),
      makeSeat(4, 'Chef', 'chef'),
    ];
    const cmSteps = buildNightSteps('first', ['summoner', 'clockmaker', 'washerwoman', 'poisoner', 'chef'], cmSeats, [], [], true, { dayNumber: 1 });
    expect(cmSteps.find((s) => s.id === 'clockmaker')?.warnings.some((w) => /= 2 steps/i.test(w))).toBe(true);

    // 3. Butcher 2nd execution after superseded 1st-round nomination succeeds + dead re-execution doesn't restore ghost vote
    let butcherState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'day',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'A', 'washerwoman'),
        makeSeat(1, 'B', 'empath'),
        makeSeat(2, 'C', 'chef'),
        makeSeat(3, 'D', 'monk', { isDead: true, hasGhostVote: false }),
        makeSeat(4, 'E', 'butcher', { isTraveller: true }),
        makeSeat(5, 'F', 'imp'),
      ],
    };
    butcherState = gameReducer(butcherState, { type: 'LOG_NOMINATION', nominatorIndex: 0, nomineeIndex: 1, voters: [0, 2, 4] }); // 3 votes
    butcherState = gameReducer(butcherState, { type: 'LOG_NOMINATION', nominatorIndex: 1, nomineeIndex: 2, voters: [0, 1, 4, 5] }); // 4 votes (supersedes seat 1)
    butcherState = gameReducer(butcherState, { type: 'EXECUTE_SEAT', seatIndex: 2 }); // Execute seat 2 (4 alive left -> need 2)
    butcherState = gameReducer(butcherState, { type: 'LOG_NOMINATION', nominatorIndex: 4, nomineeIndex: 0, voters: [0, 4] }); // 2 votes (< old 3)
    expect(butcherState.nominations[butcherState.nominations.length - 1].isOnTheBlock).toBe(true);
    // Re-executing already-dead Seat 3 with spent ghost vote must keep hasGhostVote: false
    butcherState = gameReducer(butcherState, { type: 'EXECUTE_SEAT', seatIndex: 3, survives: false });
    expect(butcherState.seats[3].hasGhostVote).toBe(false);
    expect(butcherState.executedDiedToday).toBe(false);

    // 4. Failed only-evil Legion vote does NOT block lower valid Good+Evil vote
    let legionState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'day',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'L1', 'legion'),
        makeSeat(1, 'L2', 'legion'),
        makeSeat(2, 'L3', 'legion'),
        makeSeat(3, 'L4', 'legion'),
        makeSeat(4, 'G1', 'washerwoman'),
        makeSeat(5, 'G2', 'empath'),
      ],
    };
    legionState = gameReducer(legionState, { type: 'LOG_NOMINATION', nominatorIndex: 0, nomineeIndex: 4, voters: [0, 1, 2, 3] }); // 4 evil -> fails
    expect(legionState.nominations[0].isOnTheBlock).toBe(false);
    expect(legionState.nominations[0].failedByLegion).toBe(true);
    legionState = gameReducer(legionState, { type: 'LOG_NOMINATION', nominatorIndex: 4, nomineeIndex: 0, voters: [4, 5, 1] }); // 3 votes (2 Good + 1 Evil) -> succeeds!
    expect(legionState.nominations[1].isOnTheBlock).toBe(true);

    // 5. Toymaker 5p toggle populates 3 bluffs ON and clears bluffs OFF
    let setup5 = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    setup5 = gameReducer(setup5, { type: 'SET_PLAYER_COUNT', count: 5 });
    setup5 = gameReducer(setup5, { type: 'AUTO_BUILD_BAG' });
    expect(setup5.demonBluffs).toHaveLength(0);
    setup5 = gameReducer(setup5, { type: 'TOGGLE_FABLED', id: 'toymaker' });
    expect(setup5.demonBluffs).toHaveLength(3);
    setup5 = gameReducer(setup5, { type: 'TOGGLE_FABLED', id: 'toymaker' });
    expect(setup5.demonBluffs).toHaveLength(0);

    // 6. sanitizeGameState handles corrupted activeScript subfields & out-of-bounds nominations safely
    const sanitized = sanitizeGameState({
      schemaVersion: 1,
      phase: 'grimoire',
      activeScript: {
        id: 'tb',
        name: 'TB',
        characterIds: ['washerwoman', 'imp'],
        customCharacters: 'not-an-array',
        bootleggerRules: 123,
      },
      seats: [makeSeat(0, 'Alice', 'washerwoman'), makeSeat(1, 'Bob', 'imp')],
      bag: [{ characterId: 'washerwoman', count: 1 }],
      nominations: [
        { id: 'bad', day: 1, nominatorIndex: 0, nomineeIndex: 99, voters: [0], voteCount: 1, votesNeeded: 1, isOnTheBlock: true },
      ],
    });
    expect(sanitized).not.toBeNull();
    expect(sanitized?.activeScript?.customCharacters).toBeUndefined();
    expect(sanitized?.activeScript?.bootleggerRules).toBeUndefined();
    expect(sanitized?.nominations).toHaveLength(0);
  });
});
