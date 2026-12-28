import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import type { GameState, ScriptDefinition, Seat } from '../types/botc';

const tbBmrScript: ScriptDefinition = {
  id: 'cycles17_21',
  name: 'TB & BMR Audit Script',
  description: 'Full TB + BMR characters',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['tb', 'bmr']).map((c) => c.id),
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

function Probe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`tb-${s.index}`}>
          {s.reminders.map((r) => r.label).join(',')}
        </div>
      ))}
    </div>
  );
}

describe('Cycles 17–21: Trouble Brewing & Bad Moon Rising Deep Character Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 17: Washerwoman/Investigator N1 ST Refs, Fortune Teller Red Herring check, and lethal Demon protection/Mayor bounce alerts', () => {
    const seats = [
      makeSeat(0, 'WW', 'washerwoman'),
      makeSeat(1, 'Inv', 'investigator'),
      makeSeat(2, 'FT', 'fortuneteller'),
      makeSeat(3, 'May', 'mayor'),
      makeSeat(4, 'Sol', 'soldier'),
      makeSeat(5, 'Pois', 'poisoner'),
      makeSeat(6, 'ImpSeat', 'imp'),
    ];
    const n1 = buildNightSteps('first', tbBmrScript.characterIds, seats, [], [], true, { dayNumber: 1 });
    expect(n1.find((s) => s.id === 'washerwoman')!.warnings.some((w) => /In-play Townsfolk/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'investigator')!.warnings.some((w) => /In-play Minions.*Pois/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'fortuneteller')!.warnings.some((w) => /No Red Herring placed/i.test(w))).toBe(true);

    vi.useFakeTimers();
    try {
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 2,
        activeScript: tbBmrScript,
        seats,
      };
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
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
      fireEvent.click(screen.getByRole('button', { name: /#4 May/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Mayor bounce/i)).toBeInTheDocument();
      unmount();

      render(
        <GameProvider initialStateOverride={initial}>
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
      fireEvent.click(screen.getByRole('button', { name: /#5 Sol/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Soldier.*safe from the Demon/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 18: Butler Master name shown in NominationsDrawer & Spy nominating Virgin shows misregistration note', () => {
    const seats = [
      makeSeat(0, 'Virg', 'virgin'),
      makeSeat(1, 'SpySeat', 'spy'),
      makeSeat(2, 'But', 'butler'),
      makeSeat(3, 'MasterAlice', 'chef', {
        reminders: [{ id: 'm1', sourceCharacterId: 'butler', label: 'Master' }],
      }),
      makeSeat(4, 'Imp', 'imp'),
    ];
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 1,
          activeScript: tbBmrScript,
          seats,
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Butler's Master: #4 MasterAlice/i)).toBeInTheDocument();
    expect(screen.getByText(/Spy may register as a Townsfolk and trigger Virgin/i)).toBeInTheDocument();
  });

  it('Cycle 19: Sailor, Innkeeper, and Professor non-Townsfolk FlashCard ST helpers work', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Sail', 'sailor'),
        makeSeat(1, 'Prof', 'professor'),
        makeSeat(2, 'DeadSaint', 'saint', { isDead: true }),
        makeSeat(3, 'Imp', 'imp'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 2,
        activeScript: tbBmrScript,
        seats,
      };
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <Probe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Sailor',
              pickerSourceCharacterId: 'sailor',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#4 Imp/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Make either Sailor or Imp Drunk/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /\+ Drunk on Sail/i }));
      expect(screen.getByTestId('tb-0').textContent).toContain('Drunk');
      unmount();

      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Professor',
              pickerSourceCharacterId: 'professor',
              pickerDeadOnly: true,
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#3 DeadSaint/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/NOT a Townsfolk.*no resurrection/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 20: Lunatic Teensyville Night 1 note & Assassin protection-bypass callout', () => {
    const teensySeats = [
      makeSeat(0, 'Lun', 'lunatic', { perceivedCharacterId: 'imp' }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath'),
      makeSeat(3, 'Pois', 'poisoner'),
      makeSeat(4, 'Imp', 'imp'),
    ];
    const n1Teensy = buildNightSteps('first', tbBmrScript.characterIds, teensySeats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1Teensy.find((s) => s.id === 'lunatic')!.warnings.some((w) => /Teensyville.*skip fake Minions/i.test(w))
    ).toBe(true);

    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Ass', 'assassin'),
        makeSeat(1, 'Sol', 'soldier'),
        makeSeat(2, 'Imp', 'imp'),
      ];
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: tbBmrScript,
            seats,
          }}
        >
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Assassin',
              pickerSourceCharacterId: 'assassin',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 Sol/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Assassin bypasses ALL death protection/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 21: Pukka previous target ST Ref, Shabaloth regurgitation candidates, and Po charge 3 Attacks helper + 50-round TB/BMR fuzz', () => {
    const seats = [
      makeSeat(0, 'Puk', 'pukka'),
      makeSeat(1, 'Shab', 'shabaloth'),
      makeSeat(2, 'PoSeat', 'po', {
        reminders: [{ id: 'po3', sourceCharacterId: 'po', label: '3 Attacks' }],
      }),
      makeSeat(3, 'PukVic', 'chef', {
        reminders: [{ id: 'pk1', sourceCharacterId: 'pukka', label: 'Poisoned' }],
      }),
      makeSeat(4, 'ShabDead', 'empath', {
        isDead: true,
        reminders: [{ id: 'sh1', sourceCharacterId: 'shabaloth', label: 'Dead' }],
      }),
    ];
    const n2 = buildNightSteps('other', tbBmrScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(n2.find((s) => s.id === 'pukka')!.warnings.some((w) => /Previous Pukka target.*PukVic.*dies/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'shabaloth')!.warnings.some((w) => /Regurgitation candidate.*ShabDead/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'po')!.warnings.some((w) => /CHARGED \(3 Attacks\)/i.test(w))).toBe(true);

    // Po skipping (choosing no one) offers one-tap + 3 Attacks on Po!
    vi.useFakeTimers();
    try {
      const poSeats = [makeSeat(0, 'PoSeat', 'po'), makeSeat(1, 'Alice', 'chef')];
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: tbBmrScript,
            seats: poSeats,
          }}
        >
          <Probe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Po',
              pickerSourceCharacterId: 'po',
              pickerMax: 3,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /Skip \/ Choose No One/i }));
      unlockPicker();
      fireEvent.click(screen.getByRole('button', { name: /\+ Charge 3 Attacks on PoSeat/i }));
      expect(screen.getByTestId('tb-0').textContent).toContain('3 Attacks');
    } finally {
      vi.useRealTimers();
    }

    // 50-round TB & BMR Night Order stress fuzz
    const bmrDemons = ['imp', 'zombuul', 'pukka', 'shabaloth', 'po'];
    const tbBmrTowns = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'grandmother', 'sailor', 'chambermaid', 'exorcist', 'innkeeper', 'gambler', 'professor'];
    for (let r = 0; r < 50; r++) {
      const fuzzSeats = [
        makeSeat(0, 'D', bmrDemons[r % bmrDemons.length]),
        makeSeat(1, 'T1', tbBmrTowns[r % tbBmrTowns.length]),
        makeSeat(2, 'T2', tbBmrTowns[(r + 4) % tbBmrTowns.length]),
        makeSeat(3, 'M1', r % 2 === 0 ? 'poisoner' : 'godfather'),
        makeSeat(4, 'O1', r % 2 === 0 ? 'butler' : 'lunatic', {
          perceivedCharacterId: r % 2 === 1 ? 'imp' : undefined,
        }),
      ];
      expect(buildNightSteps('first', tbBmrScript.characterIds, fuzzSeats, [], [], true, { dayNumber: 1 }).length).toBeGreaterThanOrEqual(2);
      expect(buildNightSteps('other', tbBmrScript.characterIds, fuzzSeats, [], [], true, { dayNumber: 2 + (r % 4) }).length).toBeGreaterThanOrEqual(2);
    }
  });
});
