import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['imp', 'poisoner', 'scarletwoman'].includes(characterId) ? 'evil' : 'good',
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

describe('First Night Check Persistence, Storyteller Live Stats, & Silent Target Picker', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves First Night checkmarks across Day 2, Night 2, Day 3, and Night 3 while resetting Other Night checks each night', () => {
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

    // Check off Night 1 steps
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:dusk' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:poisoner' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:washerwoman' });

    // Night 1 -> Day 1 -> Night 2
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('day');
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('night');
    expect(state.dayNumber).toBe(2);

    // First Night checks MUST still be saved on Night 2!
    expect(state.checkedNightIds).toContain('first:dusk');
    expect(state.checkedNightIds).toContain('first:poisoner');
    expect(state.checkedNightIds).toContain('first:washerwoman');

    // Check off Night 2 ("other:*") steps
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'other:poisoner' });
    state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'other:imp' });
    expect(state.checkedNightIds).toContain('other:imp');

    // Night 2 -> Day 2 -> Night 3
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayNumber).toBe(3);

    // First Night checks remain preserved on Day 3/Night 3, while Other Night checks reset for Night 3
    expect(state.checkedNightIds).toContain('first:dusk');
    expect(state.checkedNightIds).toContain('first:poisoner');
    expect(state.checkedNightIds).toContain('first:washerwoman');
    expect(state.checkedNightIds).not.toContain('other:poisoner');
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

    // Center Town Square hub shows ghost votes readout (1 / 2)
    expect(screen.getByText(/Ghost votes:/i)).toBeInTheDocument();

    // Open Storyteller Stats modal from top bar
    fireEvent.click(screen.getByRole('button', { name: /Storyteller stats/i }));
    expect(screen.getByText('Storyteller Live Stats')).toBeInTheDocument();
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('1 / 2 dead');

    // Shows Ghost Votes Tracker with Cara available and Dave spent
    expect(screen.getByText(/Ghost Votes Tracker \(1 available\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Droisoned & Disguised \(1\)/i)).toBeInTheDocument();

    // Tapping Cara in Available toggles her ghost vote to spent (0 available)
    fireEvent.click(screen.getByRole('button', { name: /#3 Cara/i }));
    expect(screen.getByTestId('seat2-ghost')).toHaveTextContent('false');
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('0 / 2 dead');

    // Restore All Ghost Votes brings both Cara and Dave back (2 / 2)
    fireEvent.click(screen.getByRole('button', { name: /Restore All Ghost Votes/i }));
    expect(screen.getByTestId('stats-ghost-votes')).toHaveTextContent('2 / 2 dead');
  });

  it('runs spoiler-free Silent Player Target Picker from FlashCardOverlay and lets Storyteller apply Dead reminder in one tap', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'night',
      dayNumber: 2,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'monk'),
        makeSeat(2, 'Eve', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose who dies tonight',
            pickerMax: 1,
            pickerSourceCharacterId: 'imp',
          }}
          onClose={() => {}}
        />
        <SeatsProbe />
      </GameProvider>
    );

    // Player view shows ONLY seat names — zero character names or alignments leaked!
    expect(screen.getByText('Choose who dies tonight')).toBeInTheDocument();
    expect(screen.queryByText(/Washerwoman/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Monk/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bImp\b/i)).not.toBeInTheDocument();

    // Demon taps #1 Alice and confirms -> hides behind Storyteller return screen
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    expect(screen.getByText('Selection Recorded')).toBeInTheDocument();
    expect(screen.queryByText(/#1 Alice/i)).not.toBeInTheDocument();

    // Storyteller unlocks result screen -> sees Imp chose #1 Alice (Washerwoman)
    fireEvent.click(screen.getByRole('button', { name: /Storyteller: View Selection/i }));
    expect(screen.getByText('Imp chose:')).toBeInTheDocument();
    expect(screen.getByText('#1 Alice')).toBeInTheDocument();

    // One-tap "+ Dead Reminder" attaches Dead reminder to seat 0
    fireEvent.click(screen.getByRole('button', { name: /\+ Dead Reminder/i }));
    expect(screen.getByTestId('seat0-reminders')).toHaveTextContent('Dead');
  });
});
