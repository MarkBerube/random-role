import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GameProvider, useGame } from '../../../state/GameContext';
import { createInitialState } from '../../../state/gameReducer';
import { CURATED_SCRIPTS, getCharactersByEditions } from '../../../data/catalog';
import { NightOrderDrawer } from '../NightOrderDrawer';
import { FlashCardOverlay } from '../FlashCardOverlay';
import { NominationsDrawer } from '../NominationsDrawer';
import { PlayerScriptSheet } from '../PlayerScriptSheet';
import type { Seat } from '../../../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['imp', 'poisoner'].includes(characterId) ? 'evil' : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

function StateProbe() {
  const { state } = useGame();
  return (
    <div>
      <span data-testid="phase-probe">{state.phase}</span>
      <span data-testid="seat0-dead">{String(state.seats[0]?.isDead)}</span>
    </div>
  );
}

describe('Grimoire tools', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('NightOrderDrawer suppresses evil info in 5p Teensyville and shows Poisoned warning', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman', {
          reminders: [{ id: 'r1', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
        }),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'Carol', 'chef'),
        makeSeat(3, 'Dave', 'poisoner'),
        makeSeat(4, 'Eve', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <NightOrderDrawer open onClose={() => {}} onLaunchFlashCard={() => {}} />
      </GameProvider>
    );

    expect(screen.queryByText('Minion Info')).not.toBeInTheDocument();
    expect(screen.queryByText('Demon Info')).not.toBeInTheDocument();
    expect(screen.getByText(/Alice is Poisoned/i)).toBeInTheDocument();
  });

  it('FlashCardOverlay renders the 3 Demon Bluff characters in full-screen high-contrast mode', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      demonBluffs: ['monk', 'soldier', 'mayor'],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'bluffs',
            headline: 'These characters are not in play',
            characterIds: ['monk', 'soldier', 'mayor'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );

    expect(screen.getByText('These characters are not in play')).toBeInTheDocument();
    expect(screen.getByText('Monk')).toBeInTheDocument();
    expect(screen.getByText('Soldier')).toBeInTheDocument();
    expect(screen.getByText('Mayor')).toBeInTheDocument();
  });

  it('NominationsDrawer computes majority for 7 alive players, marks On the Block, and Executes seat', () => {
    const seats = [
      makeSeat(0, 'Alice', 'washerwoman'),
      makeSeat(1, 'Bob', 'librarian'),
      makeSeat(2, 'Carol', 'empath'),
      makeSeat(3, 'Dave', 'chef'),
      makeSeat(4, 'Erin', 'monk'),
      makeSeat(5, 'Frank', 'poisoner'),
      makeSeat(6, 'Grace', 'imp'),
    ];
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      dayPhase: 'day' as const,
      activeScript: tb,
      seats,
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <NominationsDrawer open onClose={() => {}} />
        <StateProbe />
      </GameProvider>
    );

    expect(screen.getByText(/Votes to execute: 4/i)).toBeInTheDocument();

    // Select 4 voters (Bob, Carol, Dave, Erin) to nominate Alice (seat 0)
    fireEvent.click(screen.getByRole('button', { name: /Vote: Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Carol/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Dave/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Erin/i }));

    fireEvent.click(screen.getByRole('button', { name: /Record Nomination/i }));
    expect(screen.getAllByText(/On the Block/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Execute Alice/i }));
    expect(screen.getByTestId('seat0-dead')).toHaveTextContent('true');
  });

  it('PlayerScriptSheet scopes jinxes on >30-role Mix Editions pool and locks return behind GM Unlock Gate', () => {
    vi.useFakeTimers();
    const allIds = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);
    const bigMix = {
      id: 'mix_all',
      name: 'All Editions Mix',
      description: 'Huge pool',
      editionTag: 'Edition Mix',
      characterIds: allIds,
    };

    const initial = {
      ...createInitialState(),
      phase: 'player-script' as const,
      activeScript: bigMix,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <PlayerScriptSheet />
        <StateProbe />
      </GameProvider>
    );

    // Search filter works across >130 roles
    const searchInput = screen.getByPlaceholderText(/Search script/i);
    fireEvent.change(searchInput, { target: { value: 'Al-Hadikhia' } });
    expect(screen.getByText('Al-Hadikhia')).toBeInTheDocument();
    expect(screen.queryByText('Washerwoman')).not.toBeInTheDocument();

    // Jinxes are collapsed on >30-role pools without leaking secret in-play roles
    expect(screen.getByRole('button', { name: /Show all \d+ pool jinxes/i })).toBeInTheDocument();
    expect(screen.queryByText(/Showing jinxes for in-play roles/i)).not.toBeInTheDocument();

    // Clicking "Return to Grimoire" MUST open GM Unlock Gate rather than switching immediately
    fireEvent.click(screen.getByRole('button', { name: /Return to Grimoire/i }));
    expect(screen.getByTestId('phase-probe')).toHaveTextContent('player-script');

    // Holding unlock button unlocks Grimoire
    const holdBtn = screen.getByRole('button', { name: /Hold to Return to Grimoire/i });
    fireEvent.pointerDown(holdBtn);
    act(() => {
      vi.advanceTimersByTime(1550);
    });
    expect(screen.getByTestId('phase-probe')).toHaveTextContent('grimoire');
  });
});
