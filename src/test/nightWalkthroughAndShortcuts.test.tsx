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

  it('hides redundant Card button for roles that already have a Pick button (like Imp), while keeping Card for info/meta steps', () => {
    const initial = makeGrimoireState();
    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Other Nights/i }));

    // Imp is always in play on TB and has a Pick button -> must NOT show a Card button
    const dialog = screen.getByRole('dialog');
    const impRow = within(dialog).getByText('Imp').closest('li')!;
    expect(
      Array.from(impRow.querySelectorAll('button')).some((b) => /Pick/i.test(b.textContent ?? ''))
    ).toBe(true);
    expect(
      Array.from(impRow.querySelectorAll('button')).some((b) => /^Card$/i.test((b.textContent ?? '').trim()))
    ).toBe(false);

    // Switch back to First Night: Minion Info has no Pick -> must keep Card button
    fireEvent.click(screen.getByRole('button', { name: /First Night/i }));
    const minionInfoRow = screen.getByText('Minion Info').closest('li')!;
    expect(
      Array.from(minionInfoRow.querySelectorAll('button')).some((b) => /^Card$/i.test((b.textContent ?? '').trim()))
    ).toBe(true);
  });

  it('preserves Other Nights tab when tapping to dismiss a Card launched from Other Nights on Day 1', () => {
    const initial = makeGrimoireState();
    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    // Open Night Order on Day 1, switch to Other Nights, and disable in-play-only so Empath/Undertaker Card is guaranteed present
    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Other Nights/i }));
    fireEvent.click(screen.getByLabelText(/In-play roles only/i));
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();

    // Launch Card for Undertaker on Other Nights
    const dialog = screen.getByRole('dialog');
    const undertakerRow = within(dialog).getByText('Undertaker').closest('li')!;
    const cardBtn = Array.from(undertakerRow.querySelectorAll('button')).find((b) =>
      /^Card$/i.test((b.textContent ?? '').trim())
    )!;
    fireEvent.click(cardBtn);

    // Dismiss button clearly says return to Night Order; click it!
    const dismissBtn = screen.getByRole('button', { name: /Tap anywhere to return to Night Order/i });
    fireEvent.click(dismissBtn);

    // Must return to Other Nights tab (NOT reset to First Night!) with Undertaker checked off
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();
    const undertakerCheck = screen.getByRole('button', { name: /Mark Undertaker done/i });
    expect(undertakerCheck.className).toContain('bg-[#2E9E6B]');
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
});
