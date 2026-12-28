import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { loadGameHistory } from '../state/storage';
import { GameProvider } from '../state/GameContext';
import { GrimRevealModal } from '../components/grimoire/GrimRevealModal';
import { GameHistoryModal } from '../components/grimoire/GameHistoryModal';

describe('Past Game History Archive', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('archives a finished game from GrimRevealModal and displays it in GameHistoryModal with win stats & delete', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    let s = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    s = gameReducer(s, { type: 'JUMP_TO_GRIMOIRE' });
    s = gameReducer(s, { type: 'TOGGLE_DEAD', seatIndex: 0 });

    const { rerender } = render(
      <GameProvider initialStateOverride={s}>
        <GrimRevealModal open={true} onClose={() => {}} />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Good Wins/i }));
    fireEvent.click(screen.getByRole('button', { name: /Archive to History/i }));
    expect(screen.getByText(/Archived to History/i)).toBeInTheDocument();

    const stored = loadGameHistory();
    expect(stored).toHaveLength(1);
    expect(stored[0].scriptName).toBe('Trouble Brewing');
    expect(stored[0].winner).toBe('good');
    expect(stored[0].seats).toHaveLength(8);
    expect(stored[0].gameLog.length).toBeGreaterThan(0);

    // Render GameHistoryModal and verify it shows the archived game, full details, and delete
    rerender(
      <GameProvider initialStateOverride={s}>
        <GameHistoryModal open={true} onClose={() => {}} />
      </GameProvider>
    );

    expect(screen.getByText('Trouble Brewing')).toBeInTheDocument();
    expect(screen.getAllByText(/Good Wins/i).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: /View Reveal & Log/i }));
    expect(screen.getByText(/Player 1 died/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to list/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete archived game/i }));
    expect(screen.getByText(/No archived games yet/i)).toBeInTheDocument();
  });
});
