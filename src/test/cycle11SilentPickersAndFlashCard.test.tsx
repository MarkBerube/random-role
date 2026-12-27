import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle11_all',
  name: 'Cycle 11 Pickers & FlashCard Script',
  description: 'Full script for Cycle 11 pickers & FlashCard audit',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id),
};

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

function unlockPicker() {
  fireEvent.pointerDown(screen.getByRole('button', { name: /Hold to View Selection/i }));
  act(() => {
    vi.advanceTimersByTime(1050);
  });
}

function StateProbe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`c11-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.isDead}|${s.reminders.map((r) => r.label).join(',')}`}
        </div>
      ))}
    </div>
  );
}

describe('Cycle 11 Silent Pickers & FlashCardOverlay Audit + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Night 1 Lleech, Kazali, and Pukka pickers do NOT show Mark Dead Now or + Dead Reminder', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Dem', 'lleech'),
        makeSeat(1, 'Alice', 'chef'),
        makeSeat(2, 'Bob', 'empath'),
      ];
      for (const roleId of ['lleech', 'kazali', 'pukka'] as const) {
        const initial: GameState = {
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'night',
          dayNumber: 1,
          activeScript: allScript,
          seats: seats.map((s, idx) => (idx === 0 ? { ...s, characterId: roleId } : s)),
        };
        const { unmount } = render(
          <GameProvider initialStateOverride={initial}>
            <FlashCardOverlay
              open={true}
              initialPayload={{
                preset: 'pick_player',
                headline: `Night 1 ${roleId}`,
                pickerSourceCharacterId: roleId,
                pickerMax: 1,
              }}
              onClose={() => {}}
            />
          </GameProvider>
        );
        fireEvent.click(screen.getByRole('button', { name: /#2 Alice/i }));
        fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
        unlockPicker();

        expect(screen.queryByRole('button', { name: /Mark Dead Now/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /\+ Dead Reminder/i })).not.toBeInTheDocument();
        unmount();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('2. Imp self-kill triggers atomic undoable Imp Starpass with Scarlet Woman priority when 5+ alive', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'ImpSeat', 'imp'),
        makeSeat(1, 'SW', 'scarletwoman'),
        makeSeat(2, 'Pois', 'poisoner'),
        makeSeat(3, 'Alice', 'chef'),
        makeSeat(4, 'Bob', 'empath'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 2,
        activeScript: allScript,
        seats,
      };
      render(
        <GameProvider initialStateOverride={initial}>
          <StateProbe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Choose who dies tonight',
              pickerSourceCharacterId: 'imp',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: /#1 ImpSeat/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();

      expect(screen.getByText(/Imp Starpass/i)).toBeInTheDocument();
      expect(screen.getByText(/Scarlet Woman MUST receive the Imp/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Starpass Imp to SW/i }));
      expect(screen.getByTestId('c11-0').textContent).toContain('imp|evil|true');
      expect(screen.getByTestId('c11-1').textContent).toContain('imp|evil|false');

      // Direct reducer Undo check
      const jumped = gameReducer(initial, {
        type: 'IMP_STARPASS',
        oldDemonIndex: 0,
        newDemonIndex: 1,
      });
      expect(jumped.seats[0].isDead).toBe(true);
      expect(jumped.seats[1].characterId).toBe('imp');
      const undone = gameReducer(jumped, { type: 'UNDO' });
      expect(undone.seats[0].isDead).toBe(false);
      expect(undone.seats[1].characterId).toBe('scarletwoman');
    } finally {
      vi.useRealTimers();
    }
  });

  it('3. Nightwatchman shows one-tap Show Card button & once-per-game pickers offer Mark No Ability', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'NW', 'nightwatchman'),
        makeSeat(1, 'Alice', 'chef'),
        makeSeat(2, 'Imp', 'imp'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 1,
        activeScript: allScript,
        seats,
      };
      render(
        <GameProvider initialStateOverride={initial}>
          <StateProbe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Choose a player',
              pickerSourceCharacterId: 'nightwatchman',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: /#2 Alice/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();

      // One-tap Mark NW No Ability
      fireEvent.click(screen.getByRole('button', { name: /Mark NW No Ability/i }));
      expect(screen.getByTestId('c11-0').textContent).toContain('No Ability');

      // One-tap Show Nightwatchman Card to target
      fireEvent.click(screen.getByRole('button', { name: /Show Nightwatchman Card to Alice/i }));
      expect(screen.getByText(/This player is/i)).toBeInTheDocument();
      expect(screen.getByText(/#1 NW/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('4. Harlot enforces Not-Yourself + Alive-Only in NightOrderDrawer Pick', () => {
    const seats = [
      makeSeat(0, 'Harl', 'harlot', { isTraveller: true }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Imp', 'imp'),
    ];
    let captured: FlashCardPayload | null = null;
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'night',
          dayNumber: 2,
          activeScript: allScript,
          seats,
        }}
      >
        <NightOrderDrawer
          open={true}
          onClose={() => {}}
          onLaunchFlashCard={(p) => {
            captured = p;
          }}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Harlot/i }));
    expect(captured).not.toBeNull();
    expect(captured!.pickerAliveOnly).toBe(true);
    expect(captured!.pickerExcludeSeatIndices).toEqual([0]);
  });

  it('5. 50-round Cycle 11 Imp Starpass & Undo invariants fuzz', () => {
    for (let round = 0; round < 50; round++) {
      const seats = [
        makeSeat(0, 'Imp', 'imp'),
        makeSeat(1, 'Min1', round % 2 === 0 ? 'scarletwoman' : 'baron', {
          abilityCharacterId: round % 3 === 0 ? 'chef' : undefined,
          perceivedCharacterId: round % 4 === 0 ? 'empath' : undefined,
        }),
        makeSeat(2, 'Min2', 'poisoner'),
        makeSeat(3, 'G1', 'chef'),
        makeSeat(4, 'G2', 'empath'),
      ];
      const st: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 2 + (round % 4),
        activeScript: allScript,
        seats,
      };
      const target = 1 + (round % 2);
      const passed = gameReducer(st, {
        type: 'IMP_STARPASS',
        oldDemonIndex: 0,
        newDemonIndex: target,
      });
      expect(passed.seats[0].isDead).toBe(true);
      expect(passed.seats[target].characterId).toBe('imp');
      expect(passed.seats[target].alignment).toBe('evil');
      expect(passed.seats[target].abilityCharacterId).toBeUndefined();
      expect(passed.seats[target].perceivedCharacterId).toBeUndefined();

      const reverted = gameReducer(passed, { type: 'UNDO' });
      expect(reverted.seats[0].isDead).toBe(false);
      expect(reverted.seats[target].characterId).toBe(seats[target].characterId);
    }
  });
});
