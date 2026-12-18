import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameProvider } from '../../../state/GameContext';
import { createInitialState } from '../../../state/gameReducer';
import { CURATED_SCRIPTS } from '../../../data/catalog';
import { computeRingLayout } from '../TownSquareRing';
import { GrimoireScreen } from '../GrimoireScreen';
import type { Seat } from '../../../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, alignment: 'good' | 'evil'): Seat => ({
  index,
  name,
  characterId,
  alignment,
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
});

describe('GrimoireScreen & TownSquareRing', () => {
  it('computes non-overlapping finite ring coordinates for 20 seats on a 375px phone viewport', () => {
    const layout = computeRingLayout(20, 375, 520);
    expect(layout.positions).toHaveLength(20);
    expect(layout.tokenSize).toBeGreaterThanOrEqual(42);
    expect(layout.tokenSize).toBeLessThanOrEqual(84);

    for (const pos of layout.positions) {
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.y)).toBe(true);
      expect(pos.x).toBeGreaterThanOrEqual(layout.tokenSize / 2 - 2);
      expect(pos.x).toBeLessThanOrEqual(375 - layout.tokenSize / 2 + 2);
      expect(pos.y).toBeGreaterThanOrEqual(layout.tokenSize / 2 - 2);
      expect(pos.y).toBeLessThanOrEqual(520 - layout.tokenSize / 2 + 2);
    }

    // Check adjacent seats do not overlap heavily
    for (let i = 0; i < layout.positions.length; i++) {
      const a = layout.positions[i];
      const b = layout.positions[(i + 1) % layout.positions.length];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      expect(dist).toBeGreaterThanOrEqual(layout.tokenSize * 0.85);
    }
  });

  it('toggles Dead shroud, attaches Poisoned reminder, changes character, and reverts with Undo', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman', 'good'),
        makeSeat(1, 'Bob', 'empath', 'good'),
        makeSeat(2, 'Carol', 'chef', 'good'),
        makeSeat(3, 'Dave', 'poisoner', 'evil'),
        makeSeat(4, 'Eve', 'imp', 'evil'),
      ],
      demonBluffs: ['monk', 'soldier', 'mayor'],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    expect(screen.getByTestId('alive-count')).toHaveTextContent('5 / 5');

    // Tap Alice's seat
    fireEvent.click(screen.getByRole('button', { name: /Alice.*Washerwoman/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Mark Dead
    fireEvent.click(screen.getByRole('button', { name: /Mark Dead/i }));
    expect(screen.getByTestId('alive-count')).toHaveTextContent('4 / 5');

    // Attach Poisoned reminder
    fireEvent.click(screen.getByRole('button', { name: /^\+ Poisoned$/i }));
    expect(screen.getAllByText('Poisoned').length).toBeGreaterThanOrEqual(1);

    // Change character to Monk
    fireEvent.click(screen.getByRole('button', { name: /Change Character/i }));
    fireEvent.click(screen.getByRole('button', { name: /Monk/i }));
    expect(screen.getAllByText('Monk').length).toBeGreaterThanOrEqual(1);

    // Close inspector and Undo -> reverts Monk back to Washerwoman
    fireEvent.click(screen.getByRole('button', { name: /Close/i }));
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getByRole('button', { name: /Alice.*Washerwoman/i })).toBeInTheDocument();

    // Undo -> removes Poisoned, Alive still 4/5
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getByTestId('alive-count')).toHaveTextContent('4 / 5');

    // Undo again -> Alice alive again (5/5)
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getByTestId('alive-count')).toHaveTextContent('5 / 5');
  });

  it('shows Marionette warning banner when both Demon neighbors drew Evil Minions', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      hasPendingMarionette: true,
      seats: [
        makeSeat(0, 'Eve', 'imp', 'evil'),
        makeSeat(1, 'Dave', 'poisoner', 'evil'),
        makeSeat(2, 'Alice', 'washerwoman', 'good'),
        makeSeat(3, 'Bob', 'empath', 'good'),
        makeSeat(4, 'Mallory', 'spy', 'evil'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    expect(screen.getByText(/Both of the Demon's neighbors drew Evil roles/i)).toBeInTheDocument();
  });
});
