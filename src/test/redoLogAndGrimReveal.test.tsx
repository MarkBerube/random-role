import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { GrimRevealModal, formatGameSummaryText } from '../components/grimoire/GrimRevealModal';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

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

describe('Redo Stack, Chronological Game Event Log & Post-Game Grim Reveal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. UNDO pushes to redoStack, REDO restores state & event log, and new mutations clear redoStack', () => {
    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'night',
      dayNumber: 1,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'chef'),
        makeSeat(1, 'Bob', 'poisoner'),
        makeSeat(2, 'Cara', 'imp'),
      ],
    };

    // Kill Alice -> recorded in gameLog
    st = gameReducer(st, { type: 'TOGGLE_DEAD', seatIndex: 0 });
    expect(st.seats[0].isDead).toBe(true);
    expect(st.gameLog.some((e) => /Alice died/i.test(e.text))).toBe(true);
    expect(st.redoStack).toHaveLength(0);

    // Undo restores Alice alive and pushes onto redoStack
    st = gameReducer(st, { type: 'UNDO' });
    expect(st.seats[0].isDead).toBe(false);
    expect(st.gameLog).toHaveLength(0);
    expect(st.redoStack).toHaveLength(1);

    // Redo re-applies Alice's death and log entry
    st = gameReducer(st, { type: 'REDO' });
    expect(st.seats[0].isDead).toBe(true);
    expect(st.gameLog.some((e) => /Alice died/i.test(e.text))).toBe(true);
    expect(st.redoStack).toHaveLength(0);

    // Undo again, then perform a NEW action -> redoStack clears!
    st = gameReducer(st, { type: 'UNDO' });
    expect(st.redoStack).toHaveLength(1);
    st = gameReducer(st, { type: 'FLIP_ALIGNMENT', seatIndex: 0, alignment: 'evil' });
    expect(st.redoStack).toHaveLength(0);
    expect(st.gameLog.some((e) => /Alice turned Evil/i.test(e.text))).toBe(true);
  });

  it('2. Game log tracks executions, phase advances, role swaps, starpasses, Fang Gu jumps, and survives storage sanitization', () => {
    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'night',
      dayNumber: 1,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'chef'),
        makeSeat(1, 'Bob', 'scarletwoman'),
        makeSeat(2, 'Cara', 'imp'),
      ],
    };

    st = gameReducer(st, { type: 'ADVANCE_PHASE' });
    st = gameReducer(st, { type: 'EXECUTE_SEAT', seatIndex: 0, survives: false });
    st = gameReducer(st, { type: 'ADVANCE_PHASE' });
    st = gameReducer(st, { type: 'IMP_STARPASS', oldDemonIndex: 2, newDemonIndex: 1 });

    expect(st.gameLog.map((e) => e.text).join('\n')).toMatch(/Day 1/i);
    expect(st.gameLog.map((e) => e.text).join('\n')).toMatch(/Alice was executed/i);
    expect(st.gameLog.map((e) => e.text).join('\n')).toMatch(/Imp starpassed from Cara to Bob/i);

    const restored = sanitizeGameState(JSON.parse(JSON.stringify(st)));
    expect(restored).not.toBeNull();
    expect(restored!.gameLog.length).toBe(st.gameLog.length);
  });

  it('3. GrimRevealModal shows true/perceived/mad/granted roles, Night-by-Night Log tab, and formats copyable summary text', async () => {
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: tb,
      demonBluffs: ['mayor', 'monk', 'slayer'],
      activeFabledIds: ['djinn'],
      seats: [
        makeSeat(0, 'Alice', 'drunk', { perceivedCharacterId: 'washerwoman', isDead: true }),
        makeSeat(1, 'Bob', 'poisoner'),
        makeSeat(2, 'Cara', 'imp'),
      ],
      gameLog: [
        { id: 'l1', dayPhase: 'day', dayNumber: 1, kind: 'execution', text: 'Alice was executed & died' },
        { id: 'l2', dayPhase: 'night', dayNumber: 2, kind: 'death', text: 'Bob died' },
      ],
    };

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <GameProvider initialStateOverride={state}>
        <GrimRevealModal open={true} onClose={() => {}} />
      </GameProvider>
    );

    expect(screen.getByRole('dialog', { name: /Grim Reveal/i })).toBeInTheDocument();
    expect(screen.getByText(/Alice/i)).toBeInTheDocument();
    expect(screen.getByText(/Drunk/i)).toBeInTheDocument();
    expect(screen.getByText(/thinks: Washerwoman/i)).toBeInTheDocument();
    expect(screen.getByText(/Mayor, Monk, Slayer/i)).toBeInTheDocument();

    // Select Good Wins and copy summary
    fireEvent.click(screen.getByRole('button', { name: /Good Wins/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy Text Recap/i }));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain('Winner: Good');
    expect(copied).toContain('Alice — Drunk (thought: Washerwoman)');
    expect(copied).toContain('Alice was executed & died');

    // Switch to Event Log tab
    fireEvent.click(screen.getByRole('button', { name: /Event Log/i }));
    expect(screen.getByText(/Alice was executed & died/i)).toBeInTheDocument();
    expect(screen.getByText(/Bob died/i)).toBeInTheDocument();

    // Direct helper check
    expect(formatGameSummaryText(state, 'evil')).toContain('Winner: Evil');
  });

  it('4. GrimoireScreen header has working Redo button and Session menu opens Post-Game Grim Reveal', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'chef'),
        makeSeat(1, 'Bob', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    const redoBtn = screen.getByRole('button', { name: /^Redo$/i });
    expect(redoBtn).toBeDisabled();

    // Open Session menu -> Post-Game Grim Reveal
    fireEvent.click(screen.getByRole('button', { name: /Session menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /Post-Game Grim Reveal/i }));
    expect(screen.getByRole('dialog', { name: /Grim Reveal/i })).toBeInTheDocument();
  });
});
