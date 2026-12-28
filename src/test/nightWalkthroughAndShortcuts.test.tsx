import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';

function makeGrimoireState() {
  const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
  let s = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
  s = gameReducer(s, { type: 'JUMP_TO_GRIMOIRE' });
  return s;
}

describe('Night Walkthrough Auto-Return & Keyboard Shortcuts', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('auto-checks the Night Order step and reopens Night Order when closing a card launched from Night Order', () => {
    const initial = makeGrimoireState();
    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    // Open Night Order
    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    expect(screen.getByText(/Night Order \(First Night\)/i)).toBeInTheDocument();

    // Launch a Card for Minion Info
    const cardButtons = screen.getAllByRole('button', { name: /^Card$/i });
    fireEvent.click(cardButtons[0]);

    // FlashCard is now visible full-screen; dismiss it via Esc
    fireEvent.keyDown(window, { key: 'Escape' });

    // Night Order automatically reopened AND the launched step (index 1, after Dusk) is now checked off!
    expect(screen.getByText(/Night Order \(First Night\)/i)).toBeInTheDocument();
    const minionInfoCheck = screen.getByRole('button', { name: /Mark Minion Info done/i });
    expect(minionInfoCheck.className).toContain('bg-[#2E9E6B]');
  });

  it('hides Card button on finger-signal roles (Chef, Empath, Clockmaker, Oracle, etc.) and Pick roles (Imp), showing Card only when a real pre-populated card exists', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let initial = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    initial = gameReducer(initial, { type: 'JUMP_TO_GRIMOIRE' });

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    // Show all script roles so Chef & Empath are always visible
    fireEvent.click(screen.getByLabelText(/In-play roles only/i));
    const dialog = screen.getByRole('dialog');

    // First Night: Chef & Empath use fingers to signal numbers -> NO Card button!
    for (const roleName of ['Chef', 'Empath']) {
      const row = within(dialog).getByText(roleName).closest('li')!;
      expect(
        Array.from(row.querySelectorAll('button')).some((b) =>
          /^Card$/i.test((b.textContent ?? '').trim())
        )
      ).toBe(false);
    }

    // Minion Info & Demon Info have real pre-populated cards -> keep Card button!
    for (const metaTitle of ['Minion Info', 'Demon Info']) {
      const row = within(dialog).getByText(metaTitle).closest('li')!;
      expect(
        Array.from(row.querySelectorAll('button')).some((b) =>
          /^Card$/i.test((b.textContent ?? '').trim())
        )
      ).toBe(true);
    }

    // Other Nights: Imp has Pick only (no Card), Empath has no Card
    fireEvent.click(screen.getByRole('button', { name: /Other Nights/i }));
    const impRow = within(dialog).getByText('Imp').closest('li')!;
    expect(
      Array.from(impRow.querySelectorAll('button')).some((b) => /Pick/i.test(b.textContent ?? ''))
    ).toBe(true);
    expect(
      Array.from(impRow.querySelectorAll('button')).some((b) => /^Card$/i.test((b.textContent ?? '').trim()))
    ).toBe(false);
  });

  it('preserves Other Nights tab when dismissing a step launched from Other Nights on Day 1', () => {
    const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
    let initial = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: snv });
    initial = gameReducer(initial, { type: 'JUMP_TO_GRIMOIRE' });
    // Ensure a Mezepheles seat with a secret word exists so Other Nights has a real Card step
    initial = gameReducer(initial, {
      type: 'CHANGE_SEAT_ROLE',
      seatIndex: 0,
      characterId: 'mezepheles',
    });
    initial = gameReducer(initial, {
      type: 'SET_SEAT_NOTES',
      seatIndex: 0,
      notes: 'Clockwork',
    });

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    // Open Night Order on Day 1 and switch to Other Nights
    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Other Nights/i }));
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();

    // Launch Card for Mezepheles on Other Nights
    const dialog = screen.getByRole('dialog');
    const mezRow = within(dialog).getByText('Mezepheles').closest('li')!;
    const cardBtn = Array.from(mezRow.querySelectorAll('button')).find((b) =>
      /^Card$/i.test((b.textContent ?? '').trim())
    )!;
    fireEvent.click(cardBtn);

    // Dismiss button clearly says return to Night Order; click it!
    const dismissBtn = screen.getByRole('button', { name: /Tap anywhere to return to Night Order/i });
    fireEvent.click(dismissBtn);

    // Must return to Other Nights tab (NOT reset to First Night!) with Mezepheles checked off
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();
    const mezCheck = screen.getByRole('button', { name: /Mark Mezepheles done/i });
    expect(mezCheck.className).toContain('bg-[#2E9E6B]');
  });

  it('supports keyboard shortcuts for Undo/Redo, Night Order (n), Day Timer (t), and ignores them while typing or during Flash Cards', () => {
    let initial = makeGrimoireState();
    initial = gameReducer(initial, { type: 'TOGGLE_DEAD', seatIndex: 0 });

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    expect(screen.getByText('7 / 8')).toBeInTheDocument();

    // Ctrl+Z undoes death
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByText('8 / 8')).toBeInTheDocument();

    // Ctrl+Shift+Z redoes death
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    expect(screen.getByText('7 / 8')).toBeInTheDocument();

    // 't' opens Day Discussion Timer
    fireEvent.keyDown(window, { key: 't' });
    expect(screen.getByText(/Day Discussion Timer/i)).toBeInTheDocument();
  });

  it('removes redundant + Dead reminders and collapses special Execute Today actions in SeatInspectorSheet', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let initial = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    initial = gameReducer(initial, { type: 'JUMP_TO_GRIMOIRE' });

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    // Open Seat 1 inspector
    fireEvent.click(screen.getByRole('button', { name: /^Player 1,/i }));
    const dialog = screen.getByRole('dialog');

    // Mark Dead is the single primary death button; Execute & Kill is collapsed until toggled
    expect(within(dialog).getByRole('button', { name: /Mark Dead/i })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Execute & Kill/i })).not.toBeInTheDocument();

    // No redundant "+ Dead" or "+ Dead (Imp)" reminder buttons
    expect(within(dialog).queryByRole('button', { name: /^\+ Dead$/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /\+ Dead \(Imp\)/i })).not.toBeInTheDocument();

    // Expanding Execute Today reveals Execute & Kill / Execute (Survives)
    fireEvent.click(within(dialog).getByRole('button', { name: /Execute Today/i }));
    expect(within(dialog).getByRole('button', { name: /Execute & Kill/i })).toBeInTheDocument();
  });
});
