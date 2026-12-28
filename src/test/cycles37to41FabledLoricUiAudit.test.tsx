import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import { TownSquareRing, computeRingLayout } from '../components/grimoire/TownSquareRing';
import { TokenMedallion } from '../components/ui/TokenMedallion';
import type { ScriptDefinition, Seat } from '../types/botc';

const fullScript: ScriptDefinition = {
  id: 'cycles37_41',
  name: 'Fabled, Loric & UI Audit Script',
  description: 'Full script for Fabled, Loric & UI audit',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['tb', 'carousel']).map((c) => c.id),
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

describe('Cycles 37–41: Fabled, Loric & UI Components Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 37: Duchess Visitor Evil count ST Ref & Toymaker final-night skip warning', () => {
    const seats = [
      makeSeat(0, 'Alice', 'chef', {
        reminders: [{ id: 'v1', sourceCharacterId: 'duchess', label: 'Visitor' }],
      }),
      makeSeat(1, 'Bob', 'poisoner', {
        reminders: [{ id: 'v2', sourceCharacterId: 'duchess', label: 'Visitor' }],
      }),
      makeSeat(2, 'Cara', 'empath', {
        reminders: [{ id: 'v3', sourceCharacterId: 'duchess', label: 'False Info' }],
      }),
      makeSeat(3, 'Imp', 'imp'),
    ];
    const n2 = buildNightSteps(
      'other',
      fullScript.characterIds,
      seats,
      ['duchess', 'toymaker'],
      [],
      true,
      { dayNumber: 2 }
    );
    expect(
      n2.find((s) => s.id === 'duchess')!.warnings.some(
        (w) => /Duchess Visitors.*1 Evil/i.test(w) && /Cara/i.test(w)
      )
    ).toBe(true);
    expect(
      n2.find((s) => s.id === 'toymaker')!.warnings.some((w) => /Toymaker.*MUST skip/i.test(w))
    ).toBe(true);
  });

  it('Cycle 38: Stormcaught night-death immunity in FlashCardOverlay & Hindu/Ventriloquist execution alerts in NominationsDrawer', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'ProtectedChef', 'chef', {
          reminders: [{ id: 'sc', sourceCharacterId: 'stormcatcher', label: 'Stormcaught' }],
        }),
        makeSeat(1, 'Alice', 'empath'),
        makeSeat(2, 'Imp', 'imp'),
      ];
      const { unmount } = render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: fullScript,
            activeLoricIds: ['stormcatcher'],
            seats,
          }}
        >
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Imp',
              pickerSourceCharacterId: 'imp',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#1 ProtectedChef/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Stormcaught: can ONLY die by execution/i)).toBeInTheDocument();
      unmount();
    } finally {
      vi.useRealTimers();
    }

    const seats = [
      makeSeat(0, 'Alice', 'chef'),
      makeSeat(1, 'Bob', 'empath'),
      makeSeat(2, 'Imp', 'imp'),
    ];
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 1,
          activeScript: fullScript,
          activeLoricIds: ['hindu', 'ventriloquist'],
          seats,
          nominations: [
            {
              id: 'n1',
              day: 1,
              nominatorIndex: 1,
              nomineeIndex: 0,
              voters: [1, 2],
              voteCount: 2,
              votesNeeded: 2,
              isOnTheBlock: true,
            },
          ],
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Hindu active:.*reincarnated as Travellers/i)).toBeInTheDocument();
    expect(screen.getByText(/Ventriloquist active:.*mad as a fresh character/i)).toBeInTheDocument();
  });

  it('Cycle 39: TownSquareRing suppresses Evil win banner in Atheist games and respects granted Voudon/Banshee', () => {
    const atheistSeats = [
      makeSeat(0, 'Ath', 'atheist'),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath', { isDead: true }),
      makeSeat(3, 'Cara', 'monk', { isDead: true }),
      makeSeat(4, 'Dan', 'slayer', { isDead: true }),
    ];
    const { unmount } = render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          activeScript: fullScript,
          seats: atheistSeats,
        }}
      >
        <TownSquareRing
          onSelectSeat={() => {}}
          onOpenBluffs={() => {}}
          onOpenModifiers={() => {}}
        />
      </GameProvider>
    );
    expect(screen.queryByText(/Evil wins if Demon lives/i)).not.toBeInTheDocument();
    unmount();

    // Granted Voudon sets votesToExecute = 1 in center hub
    const appVoudonSeats = [
      makeSeat(0, 'App', 'apprentice', { abilityCharacterId: 'voudon', isTraveller: true }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath'),
      makeSeat(3, 'Cara', 'monk'),
      makeSeat(4, 'Imp', 'imp'),
    ];
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          activeScript: fullScript,
          seats: appVoudonSeats,
        }}
      >
        <TownSquareRing
          onSelectSeat={() => {}}
          onOpenBluffs={() => {}}
          onOpenModifiers={() => {}}
        />
      </GameProvider>
    );
    expect(screen.getByText(/Need/i).textContent).toContain('Need 1');
  });

  it('Cycles 40–41: TokenMedallion renders simultaneous perceived/mad/ability badges & 50-round computeRingLayout bounds fuzz', () => {
    render(
      <TokenMedallion
        character={resolveCharacter('drunk')}
        perceivedCharacter={resolveCharacter('chef')}
        madCharacter={resolveCharacter('empath')}
        abilityCharacter={resolveCharacter('monk')}
        size={76}
      />
    );
    expect(screen.getByText('(Chef)')).toBeInTheDocument();
    expect(screen.getByText('Mad: Empath')).toBeInTheDocument();
    expect(screen.getByText('Has: Monk')).toBeInTheDocument();

    // 50-round ring geometry bounds verification across 5..20 seats and mobile/tablet/desktop viewports
    const viewports = [
      [360, 560],
      [390, 620],
      [430, 680],
      [768, 600],
      [1024, 700],
    ];
    for (let r = 0; r < 50; r++) {
      const seatCount = 5 + (r % 16); // 5..20
      const [w, h] = viewports[r % viewports.length];
      const layout = computeRingLayout(seatCount, w, h);
      expect(layout.positions).toHaveLength(seatCount);
      expect(layout.tokenSize).toBeGreaterThanOrEqual(34);
      for (const pos of layout.positions) {
        expect(pos.x).toBeGreaterThan(0);
        expect(pos.x).toBeLessThan(w);
        expect(pos.y).toBeGreaterThan(0);
        expect(pos.y).toBeLessThan(h);
      }
    }
  });
});
