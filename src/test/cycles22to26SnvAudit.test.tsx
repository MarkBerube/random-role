import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import type { ScriptDefinition, Seat } from '../types/botc';

const snvScript: ScriptDefinition = {
  id: 'cycles22_26',
  name: 'S&V Audit Script',
  description: 'Full S&V + Carousel jinx audit',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['snv', 'carousel']).map((c) => c.id),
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

describe('Cycles 22–26: Sects & Violets Deep Character Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 22: Mathematician Abnormal counter + Drunk/Lunatic/Marionette jinxes & Dreamer misregistration alert', () => {
    const seats = [
      makeSeat(0, 'Math', 'mathematician'),
      makeSeat(1, 'DrunkSeat', 'drunk', {
        perceivedCharacterId: 'clockmaker',
        reminders: [{ id: 'a1', sourceCharacterId: 'mathematician', label: 'Abnormal' }],
      }),
      makeSeat(2, 'Alice', 'dreamer', {
        reminders: [{ id: 'a2', sourceCharacterId: 'mathematician', label: 'Abnormal' }],
      }),
      makeSeat(3, 'SpySeat', 'spy'),
      makeSeat(4, 'Fang', 'fanggu'),
    ];
    const n2 = buildNightSteps('other', snvScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    const mathWarnings = n2.find((s) => s.id === 'mathematician')!.warnings;
    expect(mathWarnings.some((w) => /2 Abnormal/i.test(w))).toBe(true);
    expect(mathWarnings.some((w) => /Mathematician jinx.*Drunk/i.test(w))).toBe(true);

    vi.useFakeTimers();
    try {
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: snvScript,
            seats,
          }}
        >
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Dreamer',
              pickerSourceCharacterId: 'dreamer',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#4 SpySeat/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Misregistration.*Spy/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 23: Sage Demon ST Ref, Juggler Correct counter, and Philosopher + Bounty Hunter jinx', () => {
    const seats = [
      makeSeat(0, 'SageSeat', 'sage', { isDead: true }),
      makeSeat(1, 'Jug', 'juggler'),
      makeSeat(2, 'Alice', 'clockmaker', {
        reminders: [
          { id: 'c1', sourceCharacterId: 'juggler', label: 'Correct' },
          { id: 'c2', sourceCharacterId: 'juggler', label: 'Correct' },
        ],
      }),
      makeSeat(3, 'Philo', 'philosopher'),
      makeSeat(4, 'Vort', 'vortox'),
    ];
    const n2 = buildNightSteps('other', snvScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(n2.find((s) => s.id === 'sage')!.warnings.some((w) => /Demon is.*#5 Vort/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'juggler')!.warnings.some((w) => /2.*Correct/i.test(w))).toBe(true);

    vi.useFakeTimers();
    try {
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 1,
            activeScript: snvScript,
            seats,
          }}
        >
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Philosopher',
              pickerSourceCharacterId: 'philosopher',
              pickerCharacterOnly: true,
              pickerCharMax: 1,
              pickerCharacterIds: ['bountyhunter', 'clockmaker'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /^Bounty Hunter$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Bounty Hunter jinx.*Townsfolk might turn evil/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 24: Dead Sweetheart missing-Drunk warning & Alive Barber still-alive ST Ref', () => {
    const seats = [
      makeSeat(0, 'Sweet', 'sweetheart', { isDead: true }),
      makeSeat(1, 'Barb', 'barber', { isDead: false }),
      makeSeat(2, 'Vort', 'vortox'),
    ];
    const n2 = buildNightSteps('other', snvScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(
      n2.find((s) => s.id === 'sweetheart')!.warnings.some((w) => /NO Sweetheart Drunk token placed/i.test(w))
    ).toBe(true);
    expect(
      n2.find((s) => s.id === 'barber')!.warnings.some((w) => /still alive.*only triggers if/i.test(w))
    ).toBe(true);
  });

  it('Cycle 25: Evil Twin Night 1 Twin check, Deviant exile protection note, and Harlot Show Card helper', () => {
    const seats = [
      makeSeat(0, 'ET', 'eviltwin'),
      makeSeat(1, 'Dev', 'deviant', { isTraveller: true }),
      makeSeat(2, 'Harl', 'harlot', { isTraveller: true }),
      makeSeat(3, 'Alice', 'clockmaker'),
      makeSeat(4, 'Vort', 'vortox'),
    ];
    const n1 = buildNightSteps('first', snvScript.characterIds, seats, [], [], true, { dayNumber: 1 });
    expect(
      n1.find((s) => s.id === 'eviltwin')!.warnings.some((w) => /No Good Twin marked/i.test(w))
    ).toBe(true);

    // Deviant exile protection alert in NominationsDrawer
    const { unmount } = render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 1,
          activeScript: snvScript,
          seats,
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Exile Traveller/i }));
    expect(screen.getByText(/Deviant rule:.*cannot die by exile/i)).toBeInTheDocument();
    unmount();

    // Harlot one-tap Show Card to Harlot
    vi.useFakeTimers();
    try {
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: snvScript,
            seats,
          }}
        >
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Harlot',
              pickerSourceCharacterId: 'harlot',
              pickerAliveOnly: true,
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#4 Alice/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      fireEvent.click(screen.getByRole('button', { name: /Show "Clockmaker" to Harlot/i }));
      expect(screen.getByText(/This player is/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 26: Vigormortis skips non-Townsfolk neighbors, No Dashii Other-Night ST Ref, and Vortox + Banshee jinx + 50-round S&V fuzz', () => {
    // Seat 0: Clockmaker (TF), Seat 1: Mutant (Outsider), Seat 2: Dead Witch (Vigo Minion), Seat 3: Sweetheart (Outsider), Seat 4: Dreamer (TF), Seat 5: Vigormortis
    const vigoSeats = [
      makeSeat(0, 'TF1', 'clockmaker'),
      makeSeat(1, 'Out1', 'mutant'),
      makeSeat(2, 'DeadWitch', 'witch', {
        isDead: true,
        reminders: [{ id: 'vh', sourceCharacterId: 'vigormortis', label: 'Has Ability' }],
      }),
      makeSeat(3, 'Out2', 'sweetheart'),
      makeSeat(4, 'TF2', 'dreamer'),
      makeSeat(5, 'Vigo', 'vigormortis'),
    ];
    const n2Vigo = buildNightSteps('other', snvScript.characterIds, vigoSeats, [], [], true, {
      dayNumber: 2,
    });
    const vigoWarn = n2Vigo.find((s) => s.id === 'vigormortis')!.warnings;
    expect(vigoWarn.some((w) => /TF1/i.test(w) && /TF2/i.test(w))).toBe(true);

    // No Dashii Other-Night Townsfolk neighbors + Vortox + Banshee jinx
    const ndSeats = [
      makeSeat(0, 'TF_A', 'clockmaker'),
      makeSeat(1, 'ND', 'nodashii'),
      makeSeat(2, 'Out_B', 'mutant'),
      makeSeat(3, 'TF_C', 'oracle'),
      makeSeat(4, 'Vort', 'vortox'),
      makeSeat(5, 'Ban', 'banshee'),
    ];
    const n2Nd = buildNightSteps('other', snvScript.characterIds, ndSeats, [], [], true, {
      dayNumber: 2,
    });
    expect(
      n2Nd.find((s) => s.id === 'nodashii')!.warnings.some((w) => /TF_A/i.test(w) && /TF_C/i.test(w))
    ).toBe(true);
    expect(
      n2Nd.find((s) => s.id === 'vortox')!.warnings.some((w) => /Banshee jinx/i.test(w))
    ).toBe(true);

    // 50-round S&V fuzz
    const demons = ['fanggu', 'vigormortis', 'nodashii', 'vortox'];
    const minions = ['eviltwin', 'witch', 'cerenovus', 'pithag'];
    const towns = ['clockmaker', 'dreamer', 'snakecharmer', 'mathematician', 'flowergirl', 'towncrier', 'oracle', 'seamstress', 'philosopher', 'juggler', 'sage'];
    for (let r = 0; r < 50; r++) {
      const fSeats = [
        makeSeat(0, 'D', demons[r % demons.length]),
        makeSeat(1, 'M', minions[r % minions.length], { isDead: r % 3 === 0 }),
        makeSeat(2, 'T1', towns[r % towns.length]),
        makeSeat(3, 'T2', towns[(r + 5) % towns.length]),
        makeSeat(4, 'O', r % 2 === 0 ? 'sweetheart' : 'barber', { isDead: r % 2 === 0 }),
      ];
      expect(buildNightSteps('first', snvScript.characterIds, fSeats, [], [], true, { dayNumber: 1 }).length).toBeGreaterThanOrEqual(2);
      expect(buildNightSteps('other', snvScript.characterIds, fSeats, [], [], true, { dayNumber: 2 + (r % 4) }).length).toBeGreaterThanOrEqual(2);
    }
  });
});
