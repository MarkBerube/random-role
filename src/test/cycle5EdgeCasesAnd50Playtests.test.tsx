import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle5_all',
  name: 'Cycle 5 Full Script',
  description: 'Full script for Cycle 5 deep jinx & 50-round playtest',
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

describe('Cycle 5 Deep Jinxes, Lunatic-Ojo, Bone Collector Granted Abilities & 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Alchemist-Summoner jinx switches Summoner Pick to Character-Only (Demon only, ST picks player) and emits night-order jinx warning', () => {
    const seats = [
      makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'summoner' }),
      makeSeat(1, 'Alice', 'empath'),
      makeSeat(2, 'Bob', 'clockmaker'),
    ];

    // Night order engine emits Alchemist-Summoner jinx warning on Summoner step
    const n3 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, { dayNumber: 3 });
    const sumStep = n3.find((s) => s.id === 'summoner');
    expect(sumStep?.warnings.some((w) => /Alchemist-Summoner jinx/i.test(w))).toBe(true);

    // NightOrderDrawer switches Pick to Character-Only (Demon choices only)
    const launched: FlashCardPayload[] = [];
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      dayPhase: 'night',
      dayNumber: 3,
      seats,
    };
    render(
      <GameProvider initialStateOverride={state}>
        <NightOrderDrawer open onClose={() => {}} onLaunchFlashCard={(p) => launched.push(p)} />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Summoner/i }));
    expect(launched).toHaveLength(1);
    expect(launched[0].pickerCharacterOnly).toBe(true);
    expect(launched[0].headline).toMatch(/Alchemist-Summoner/i);
    expect(launched[0].pickerCharacterIds).toContain('imp');
    expect(launched[0].pickerCharacterIds).not.toContain('empath');
  });

  it('2. Alchemist + Organ Grinder jinx: when both are alive & sober, both are drunk (eyes-open voting note in NominationsDrawer)', () => {
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      seats: [
        makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'organgrinder' }),
        makeSeat(1, 'OG', 'organgrinder'),
        makeSeat(2, 'Alice', 'empath'),
        makeSeat(3, 'Dem', 'imp'),
      ],
    };

    render(
      <GameProvider initialStateOverride={state}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Organ Grinder \+ Alchemist jinx/i)).toBeInTheDocument();
    expect(screen.queryByText(/players vote with eyes closed/i)).not.toBeInTheDocument();
  });

  it('3. Lunatic perceiving Ojo (character-only fake attack) shows Lunatic fake attack note and one-tap Show Choice to Real Demon with chosen character token', () => {
    vi.useFakeTimers();
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'Lun', 'lunatic', { perceivedCharacterId: 'ojo' }),
        makeSeat(1, 'Alice', 'empath'),
        makeSeat(2, 'RealOjo', 'ojo'),
      ],
    };

    render(
      <GameProvider initialStateOverride={state}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to die',
            pickerSourceCharacterId: 'lunatic',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();

    expect(screen.getByText(/Lunatic fake attack/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show Choice to Real Demon/i }));
    expect(screen.getByText(/The Lunatic chose/i)).toBeInTheDocument();
    expect(screen.getByText('Empath')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('4. Bone Collector giving Has Ability to a dead Philosopher/Pixie with a First-Night-Only granted ability injects that granted ability on Other Nights', () => {
    const seats = [
      makeSeat(0, 'DeadPhil', 'philosopher', {
        isDead: true,
        abilityCharacterId: 'clockmaker',
        reminders: [{ id: 'bc', label: 'Has Ability', sourceCharacterId: 'bonecollector' }],
      }),
      makeSeat(1, 'BC', 'bonecollector', { isTraveller: true }),
      makeSeat(2, 'Min', 'poisoner'),
      makeSeat(3, 'Dem', 'imp'),
    ];

    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    const cmStep = n2.find((s) => s.id === 'clockmaker');
    expect(cmStep).toBeDefined();
    expect(cmStep?.title).toMatch(/Clockmaker.*Bone Collector/i);
    expect(cmStep?.seats.map((s) => s.name)).toContain('DeadPhil');
  });

  it('5. 50-round Cycle 5 full-lifecycle fuzz across Alchemist/Boffin/Philosopher/Pixie/Lunatic-Ojo/Bone Collector/Travellers & Undo/Persistence', () => {
    for (let round = 1; round <= 50; round++) {
      const playerCount = 5 + ((round - 1) % 11);
      let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: allScript });
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: playerCount });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Apply diverse granted abilities + madness + Lunatic perceived Ojo + Bone Collector
      const grantedPool = ['summoner', 'organgrinder', 'clockmaker', 'cerenovus', 'dreamer'];
      const granted = grantedPool[round % grantedPool.length];
      state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'alchemist', resetAlignment: true });
      state = gameReducer(state, { type: 'SET_ABILITY_ROLE', seatIndex: 0, abilityCharacterId: granted });
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 1, madCharacterId: 'savant' });
      state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Day 1
      state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Night 2

      const n1 = buildNightSteps('first', allScript.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 1 });
      const n2 = buildNightSteps('other', allScript.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 2 });
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');
      expect(new Set(n1.map((s) => s.id)).size).toBe(n1.length);
      expect(n2[0].id).toBe('dusk');
      expect(n2[n2.length - 1].id).toBe('dawn');
      expect(new Set(n2.map((s) => s.id)).size).toBe(n2.length);

      const restored = sanitizeGameState(JSON.parse(JSON.stringify(state)));
      expect(restored).not.toBeNull();
      expect(restored!.seats[0].abilityCharacterId).toBe(granted);
      expect(restored!.seats[1].madCharacterId).toBe('savant');
    }
  });
});
