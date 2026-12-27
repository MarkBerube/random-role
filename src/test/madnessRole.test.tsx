import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider, useGame } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { StorytellerStatsModal } from '../components/grimoire/StorytellerStatsModal';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;

const pixieCerenovusScript: ScriptDefinition = {
  id: 'test_madness',
  name: 'Madness Test Script',
  description: 'Test script with Pixie, Cerenovus, Goblin, and Townsfolk',
  editionTag: 'Custom',
  characterIds: [
    'pixie',
    'empath',
    'savant',
    'clockmaker',
    'mutant',
    'cerenovus',
    'goblin',
    'fanggu',
  ],
};

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['cerenovus', 'goblin', 'fanggu', 'imp', 'poisoner'].includes(characterId) ? 'evil' : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

function MadProbe() {
  const { state } = useGame();
  return (
    <div>
      <span data-testid="seat0-mad">{state.seats[0]?.madCharacterId ?? ''}</span>
      <span data-testid="seat1-mad">{state.seats[1]?.madCharacterId ?? ''}</span>
    </div>
  );
}

describe('Madness Role Tracking & Silent Role Picker (Pixie & Cerenovus)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sets, clears, undoes, and persists madCharacterId independently of perceivedCharacterId', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'drunk', { perceivedCharacterId: 'clockmaker' }),
        makeSeat(1, 'Bob', 'pixie'),
      ],
    };

    // Drunk who thinks they are Clockmaker can ALSO be made Cerenovus-mad as Savant
    state = gameReducer(state, {
      type: 'SET_MAD_ROLE',
      seatIndex: 0,
      madCharacterId: 'savant',
    });
    expect(state.seats[0].madCharacterId).toBe('savant');
    expect(state.seats[0].perceivedCharacterId).toBe('clockmaker');

    // Persists through sanitizeGameState
    const sanitized = sanitizeGameState(JSON.parse(JSON.stringify(state)));
    expect(sanitized?.seats[0].madCharacterId).toBe('savant');
    expect(sanitized?.seats[0].perceivedCharacterId).toBe('clockmaker');

    // Empty / invalid madCharacterId is stripped on sanitize
    const dirty = JSON.parse(JSON.stringify(state));
    dirty.seats[0].madCharacterId = '   ';
    expect(sanitizeGameState(dirty)?.seats[0].madCharacterId).toBeUndefined();

    // Clearing mad role leaves perceivedCharacterId intact
    state = gameReducer(state, {
      type: 'SET_MAD_ROLE',
      seatIndex: 0,
      madCharacterId: undefined,
    });
    expect(state.seats[0].madCharacterId).toBeUndefined();
    expect(state.seats[0].perceivedCharacterId).toBe('clockmaker');

    // Undo restores previous madCharacterId
    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].madCharacterId).toBe('savant');
  });

  it('displays Mad role badge on Town Square medallion and lets ST pick & clear it in Seat Inspector (with in-play Townsfolk prioritized for Pixie)', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      seats: [
        makeSeat(0, 'Alice', 'pixie'),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'Cara', 'cerenovus'),
        makeSeat(3, 'Dave', 'fanggu'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
        <MadProbe />
      </GameProvider>
    );

    // Open Pixie's Seat Inspector
    fireEvent.click(screen.getByRole('button', { name: /Alice, Pixie/i }));
    fireEvent.click(screen.getByRole('button', { name: /Set Mad Role/i }));

    // In-play Townsfolk (Empath) is highlighted as "In play" for Pixie
    const empathOption = screen.getByRole('button', { name: /Empath.*In play/i });
    fireEvent.click(empathOption);

    expect(screen.getByTestId('seat0-mad')).toHaveTextContent('empath');
    // Visible both in inspector header and on the medallion
    expect(screen.getAllByText(/Mad:\s*Empath/i).length).toBeGreaterThanOrEqual(2);

    // Clear mad role from Seat Inspector
    fireEvent.click(screen.getByRole('button', { name: /Clear mad role/i }));
    expect(screen.getByTestId('seat0-mad')).toHaveTextContent('');
  });

  it('removes stray Pick button on Pixie, adds ST Ref hints for Pixie & Dusk madness cleanup, and launches Pixie mad-role Card', () => {
    const seats = [
      makeSeat(0, 'Alice', 'pixie', { madCharacterId: 'empath' }),
      makeSeat(1, 'Bob', 'empath', { madCharacterId: 'savant' }),
      makeSeat(2, 'Cara', 'cerenovus'),
      makeSeat(3, 'Dave', 'fanggu'),
    ];

    // Engine: Night 1 Pixie ST Ref includes mad role
    const firstSteps = buildNightSteps('first', pixieCerenovusScript.characterIds, seats, [], [], true, {
      dayNumber: 1,
    });
    const pixieStep = firstSteps.find((s) => s.id === 'pixie');
    expect(pixieStep?.warnings.some((w) => /Mad as Empath/i.test(w))).toBe(true);

    // Engine: Night 1 Pixie without madCharacterId suggests in-play Townsfolk
    const unsetSeats = [makeSeat(0, 'Alice', 'pixie'), makeSeat(1, 'Bob', 'empath')];
    const unsetSteps = buildNightSteps('first', pixieCerenovusScript.characterIds, unsetSeats, [], [], true, {
      dayNumber: 1,
    });
    expect(unsetSteps.find((s) => s.id === 'pixie')?.warnings.some((w) => /Empath/i.test(w))).toBe(true);

    // Engine: Other Nights Dusk reminds ST to check non-Pixie madness (Bob mad as Savant) but NOT Pixie's permanent madness
    const otherSteps = buildNightSteps('other', pixieCerenovusScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
    });
    const duskWarnings = otherSteps.find((s) => s.id === 'dusk')?.warnings ?? [];
    expect(duskWarnings.some((w) => /Bob.*Mad as Savant/i.test(w))).toBe(true);
    expect(duskWarnings.some((w) => /Alice.*Mad as Empath/i.test(w))).toBe(false);

    // NightOrderDrawer UI: Pixie has NO Pick button; Card launches Empath token; Cerenovus Pick includes good chars + Goblin jinx
    const launched: FlashCardPayload[] = [];
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats,
    };

    render(
      <GameProvider initialStateOverride={state}>
        <NightOrderDrawer
          open={true}
          onClose={() => {}}
          onLaunchFlashCard={(payload) => launched.push(payload)}
        />
      </GameProvider>
    );

    expect(screen.queryByRole('button', { name: /Pick target for Pixie/i })).not.toBeInTheDocument();

    // Cerenovus Pick launches player + character picker with good roles + Goblin (jinx) and NOT Fang Gu
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Cerenovus/i }));
    expect(launched).toHaveLength(1);
    expect(launched[0].preset).toBe('pick_player');
    expect(launched[0].pickerPickCharacter).toBe(true);
    expect(launched[0].pickerCharacterIds).toContain('savant');
    expect(launched[0].pickerCharacterIds).toContain('goblin');
    expect(launched[0].pickerCharacterIds).not.toContain('fanggu');

    // Pixie Card shows Empath token (the mad role)
    const pixieRow = screen.getByText('Pixie').closest('li')!;
    const cardBtn = Array.from(pixieRow.querySelectorAll('button')).find((b) =>
      /Card/i.test(b.textContent ?? '')
    )!;
    fireEvent.click(cardBtn);
    expect(launched).toHaveLength(2);
    expect(launched[1].characterIds).toEqual(['empath']);
  });

  it('runs full spoiler-free Cerenovus player + character silent picker, one-tap Set Mad Role, and Show Card to target', () => {
    vi.useFakeTimers();
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'Bob', 'clockmaker'),
        makeSeat(2, 'Cara', 'cerenovus'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a good character',
            pickerMax: 1,
            pickerSourceCharacterId: 'cerenovus',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'savant', 'clockmaker', 'mutant', 'goblin'],
          }}
          onClose={() => {}}
        />
        <MadProbe />
      </GameProvider>
    );

    const confirmBtn = screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i });
    expect(confirmBtn).toBeDisabled();

    // Selecting only a player keeps Confirm disabled until a character is also chosen
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    expect(confirmBtn).toBeDisabled();

    // Select Savant as the madness character
    fireEvent.click(screen.getByRole('button', { name: 'Savant' }));
    expect(confirmBtn).not.toBeDisabled();

    // Confirm -> Locked -> Unlock
    fireEvent.click(confirmBtn);
    expect(screen.getByText('Selection Recorded')).toBeInTheDocument();
    const holdBtn = screen.getByRole('button', { name: /Hold to View Selection/i });
    fireEvent.pointerDown(holdBtn);
    act(() => {
      vi.advanceTimersByTime(1050);
    });

    // Storyteller Result shows Bob + Savant and offers one-tap Set Mad as Savant
    expect(screen.getByText('Cerenovus chose:')).toBeInTheDocument();
    expect(screen.getByText(/Character:\s*Savant/i)).toBeInTheDocument();

    const setMadBtn = screen.getByRole('button', { name: /Set Mad as Savant/i });
    fireEvent.click(setMadBtn);
    expect(screen.getByTestId('seat1-mad')).toHaveTextContent('savant');
    expect(screen.getByRole('button', { name: /Mad as Savant Set/i })).toBeDisabled();

    // One-tap Show Card to Bob launches silent night flash card with Cerenovus + Savant
    fireEvent.click(screen.getByRole('button', { name: /Show Card to Bob/i }));
    expect(screen.getByText('This character selected you')).toBeInTheDocument();
    expect(screen.getByText('Cerenovus')).toBeInTheDocument();
    expect(screen.getByText('Savant')).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('clears both player and character selections when Skip is pressed in character picker mode', () => {
    vi.useFakeTimers();
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      seats: [makeSeat(0, 'Alice', 'empath'), makeSeat(1, 'Bob', 'cerenovus')],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a good character',
            pickerMax: 1,
            pickerSourceCharacterId: 'cerenovus',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Savant' }));
    fireEvent.click(screen.getByRole('button', { name: /Skip \/ Choose No One/i }));

    const holdBtn = screen.getByRole('button', { name: /Hold to View Selection/i });
    fireEvent.pointerDown(holdBtn);
    act(() => {
      vi.advanceTimersByTime(1050);
    });

    expect(screen.getByText(/No player selected/i)).toBeInTheDocument();
    expect(screen.queryByText(/Character:\s*Savant/i)).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('surfaces active Mad roles in StorytellerStatsModal', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      seats: [
        makeSeat(0, 'Alice', 'pixie', { madCharacterId: 'empath' }),
        makeSeat(1, 'Bob', 'empath'),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <StorytellerStatsModal open={true} onClose={() => {}} onSelectSeat={() => {}} />
      </GameProvider>
    );

    expect(screen.getByText(/Mad as Empath/i)).toBeInTheDocument();
  });

  it('shows Mad role badge and quick clear inside SeatInspectorSheet even when seat also has perceivedCharacterId', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: pixieCerenovusScript,
      seats: [
        makeSeat(0, 'Alice', 'drunk', {
          perceivedCharacterId: 'empath',
          madCharacterId: 'savant',
        }),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <SeatInspectorSheet seatIndex={0} onClose={() => {}} />
      </GameProvider>
    );

    expect(screen.getByText(/thinks:\s*Empath/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Mad:\s*Savant/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: /Clear mad role/i })).toBeInTheDocument();
  });
});
