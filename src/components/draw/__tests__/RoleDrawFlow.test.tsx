import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GameProvider, useGame } from '../../../state/GameContext';
import { createInitialState } from '../../../state/gameReducer';
import { CURATED_SCRIPTS } from '../../../data/catalog';
import { RoleDrawFlow } from '../RoleDrawFlow';

function PhaseProbe() {
  const { state } = useGame();
  return <div data-testid="phase-probe">{state.phase}</div>;
}

describe('RoleDrawFlow', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows perceived role for Drunk without leaking true role, then gates Grimoire behind GM Unlock', () => {
    vi.useFakeTimers();
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    const initial = {
      ...createInitialState(),
      phase: 'draw' as const,
      activeScript: tb,
      playerCount: 2,
      seatNames: ['Alice', 'Bob'],
      drawDeck: [
        { trueCharacterId: 'drunk', shownCharacterId: 'washerwoman', alignment: 'good' as const },
        { trueCharacterId: 'imp', shownCharacterId: 'imp', alignment: 'evil' as const },
      ],
      drawCursor: 0,
      drawRevealed: false,
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <RoleDrawFlow />
        <PhaseProbe />
      </GameProvider>
    );

    // Seat 1 privacy interstitial
    expect(screen.getByText(/Player 1 of 2/i)).toBeInTheDocument();
    expect(screen.queryByText(/Washerwoman/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Imp/i)).not.toBeInTheDocument();

    // Seat 1 draws Drunk -> sees Washerwoman, NEVER "Drunk"
    fireEvent.click(screen.getByRole('button', { name: /Tap to Draw Your Role/i }));
    expect(screen.getByText('Washerwoman')).toBeInTheDocument();
    expect(screen.queryByText(/Drunk/i)).not.toBeInTheDocument();

    // Hide and pass to Seat 2
    fireEvent.click(screen.getByRole('button', { name: /I Remember My Role/i }));
    expect(screen.getByText(/Player 2 of 2/i)).toBeInTheDocument();

    // Seat 2 draws Imp
    fireEvent.click(screen.getByRole('button', { name: /Tap to Draw Your Role/i }));
    expect(screen.getByText('Imp')).toBeInTheDocument();

    // Hide and finish -> MUST enter unlock gate, NOT grimoire
    fireEvent.click(screen.getByRole('button', { name: /I Remember My Role/i }));
    expect(screen.getByTestId('phase-probe')).toHaveTextContent('unlock');
    expect(screen.getByText(/Return Device to Storyteller/i)).toBeInTheDocument();

    // Hold-to-unlock opens Grimoire
    const unlockBtn = screen.getByRole('button', { name: /Hold to Open Grimoire/i });
    fireEvent.pointerDown(unlockBtn);
    act(() => {
      vi.advanceTimersByTime(1550);
    });
    expect(screen.getByTestId('phase-probe')).toHaveTextContent('grimoire');
  });
});
