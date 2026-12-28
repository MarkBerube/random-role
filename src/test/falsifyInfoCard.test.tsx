import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import type { GameState } from '../types/botc';

function unlockPicker(label = /Hold to View Selection/i) {
  vi.useFakeTimers();
  const btn = screen.getByRole('button', { name: label });
  fireEvent.pointerDown(btn);
  act(() => {
    vi.advanceTimersByTime(1300);
  });
  vi.useRealTimers();
}

describe('Falsifying Info Cards for Drunk / Poisoned / Vortox / Misregistration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('alerts ST when Ravenkeeper is the Drunk and lets ST pick & show a false character card, then returns to Night Order', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let state: GameState = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
    // Ensure no random seat collided with ravenkeeper; Seat 0 is Drunk (thinks Ravenkeeper), Seat 1 is Imp
    for (const seat of state.seats) {
      if (seat.index >= 2 && seat.characterId === 'ravenkeeper') {
        state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: seat.index, characterId: 'chef' });
      }
    }
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'drunk' });
    state = gameReducer(state, {
      type: 'SET_PERCEIVED_ROLE',
      seatIndex: 0,
      perceivedCharacterId: 'ravenkeeper',
    });
    state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: 0 });
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 1, characterId: 'imp' });
    state = gameReducer(state, { type: 'SET_PHASE_DAY_NIGHT', dayPhase: 'night', dayNumber: 2 });

    render(
      <GameProvider initialStateOverride={state}>
        <GrimoireScreen />
      </GameProvider>
    );

    // Open Night Order (Other Nights) -> click Pick for Ravenkeeper
    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Ravenkeeper/i }));

    // Player picks #2 Player 2 (who is truly Imp) and confirms
    const pickerDialog = screen.getByRole('dialog');
    fireEvent.click(within(pickerDialog).getByRole('button', { name: /#2 Player 2/i }));
    fireEvent.click(within(pickerDialog).getByRole('button', { name: /Confirm Selection/i }));

    // Storyteller unlocks result
    unlockPicker();

    // Must warn ST that Player 1 is the Drunk (give false/arbitrary info)
    expect(screen.getByText(/Player 1 is the Drunk/i)).toBeInTheDocument();

    // Click "Show False / Other Character" and choose Washerwoman instead of Imp
    fireEvent.click(screen.getByRole('button', { name: /Show False \/ Other Character/i }));
    const revealDialog = screen.getByRole('dialog');
    fireEvent.click(within(revealDialog).getByRole('button', { name: /Washerwoman/i }));

    // Full-screen card now displays Washerwoman (NOT Imp!)
    const flashDialog = screen.getByRole('dialog', { name: /Storyteller flash card/i });
    expect(within(flashDialog).getByText('This player is')).toBeInTheDocument();
    expect(within(flashDialog).getByText('Washerwoman')).toBeInTheDocument();
    expect(within(flashDialog).queryByText('Imp')).not.toBeInTheDocument();

    // Dismissing returns to Night Order and marks Ravenkeeper done
    fireEvent.click(within(flashDialog).getByRole('button', { name: /Tap anywhere to return to Night Order/i }));
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();
    const rkCheck = screen.getByRole('button', { name: /Mark Ravenkeeper done/i });
    expect(rkCheck.className).toContain('bg-[#2E9E6B]');
  });

  it('lets Dreamer ST pick any 2 characters (including 2 false roles when Vortox or Poisoned) and flash both', () => {
    const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
    let state: GameState = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: snv });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'dreamer' });
    state = gameReducer(state, {
      type: 'ADD_REMINDER',
      seatIndex: 0,
      label: 'Poisoned',
      sourceCharacterId: 'no_dashii',
    });
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 1, characterId: 'vortox' });

    render(
      <GameProvider initialStateOverride={state}>
        <GrimoireScreen />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Dreamer/i }));

    const pickerDialog = screen.getByRole('dialog');
    fireEvent.click(within(pickerDialog).getByRole('button', { name: /#2 Player 2/i }));
    fireEvent.click(within(pickerDialog).getByRole('button', { name: /Confirm Selection/i }));
    unlockPicker();

    // Alerts ST about Poisoned / Vortox
    const revealDialog = screen.getByRole('dialog');
    expect(within(revealDialog).getByText(/Poisoned/i)).toBeInTheDocument();
    expect(within(revealDialog).getByText(/Vortox in play/i)).toBeInTheDocument();

    // Open Dreamer 2-role picker, select 2 false roles (Clockmaker & Witch), and show card
    fireEvent.click(within(revealDialog).getByRole('button', { name: /Show Dreamer Card/i }));
    fireEvent.click(within(revealDialog).getByRole('button', { name: /Clockmaker/i }));
    fireEvent.click(within(revealDialog).getByRole('button', { name: /Witch/i }));
    fireEvent.click(within(revealDialog).getByRole('button', { name: /Show 2-Role Card/i }));

    const flashDialog = screen.getByRole('dialog', { name: /Storyteller flash card/i });
    expect(within(flashDialog).getByText('Clockmaker')).toBeInTheDocument();
    expect(within(flashDialog).getByText('Witch')).toBeInTheDocument();
  });
});
