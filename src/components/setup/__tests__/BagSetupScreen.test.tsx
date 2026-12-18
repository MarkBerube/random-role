import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameProvider, useGame } from '../../../state/GameContext';
import { createInitialState } from '../../../state/gameReducer';
import { CURATED_SCRIPTS } from '../../../data/catalog';
import { BagSetupScreen } from '../BagSetupScreen';

function PhaseProbe() {
  const { state } = useGame();
  return <div data-testid="phase-probe">{state.phase}</div>;
}

describe('BagSetupScreen', () => {
  const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

  it('displays official role targets, auto-builds balanced bag, flags Teensyville, and starts role draw', () => {
    const initial = {
      ...createInitialState(),
      phase: 'setup' as const,
      activeScript: tb,
      playerCount: 8,
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <BagSetupScreen />
        <PhaseProbe />
      </GameProvider>
    );

    // 8 players -> 5T, 1O, 1M, 1D
    expect(screen.getByTestId('target-townsfolk')).toHaveTextContent('5');
    expect(screen.getByTestId('target-outsider')).toHaveTextContent('1');
    expect(screen.getByTestId('target-minion')).toHaveTextContent('1');
    expect(screen.getByTestId('target-demon')).toHaveTextContent('1');

    // Auto-build balanced bag
    fireEvent.click(screen.getByRole('button', { name: /Auto-Build Balanced Bag/i }));
    expect(screen.getByTestId('bag-total')).toHaveTextContent('8 / 8');

    // Decrement to 5 players -> 5–6 player core rule banner + Toymaker toggle + Re-balance CTA appear
    const minusBtn = screen.getByRole('button', { name: /Decrease players/i });
    fireEvent.click(minusBtn);
    fireEvent.click(minusBtn);
    fireEvent.click(minusBtn);
    expect(screen.getByText(/5–6 player core rule/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Toymaker/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Re-balance for 5 players/i })).toBeInTheDocument();

    // Auto-build for 5 players and start pass-around draw
    fireEvent.click(screen.getByRole('button', { name: /Auto-Build Balanced Bag/i }));
    fireEvent.click(screen.getByRole('button', { name: /Start Pass-Around Role Draw/i }));
    expect(screen.getByTestId('phase-probe')).toHaveTextContent('draw');
  });
});
