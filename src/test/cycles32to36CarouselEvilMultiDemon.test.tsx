import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import type { ScriptDefinition, Seat } from '../types/botc';

const carEvilScript: ScriptDefinition = {
  id: 'cycles32_36',
  name: 'Carousel Evil & Multi-Demon Script',
  description: 'Full Carousel + TB audit',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['carousel', 'tb']).map((c) => c.id),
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

function ReminderProbe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`ce-${s.index}`}>
          {s.reminders.map((r) => r.label).join(',')}
        </div>
      ))}
    </div>
  );
}

describe('Cycles 32–36: Carousel Minions, Demons & Multi-Demon Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 32: Fearmonger detects NEW vs SAME Fear target & offers one-tap Clear previous Fear', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'FM', 'fearmonger'),
        makeSeat(1, 'OldAlice', 'chef', {
          reminders: [{ id: 'f1', sourceCharacterId: 'fearmonger', label: 'Fear' }],
        }),
        makeSeat(2, 'NewBob', 'empath'),
        makeSeat(3, 'Imp', 'imp'),
      ];
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            activeScript: carEvilScript,
            seats,
          }}
        >
          <ReminderProbe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Fearmonger',
              pickerSourceCharacterId: 'fearmonger',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#3 NewBob/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/NEW Fear target.*announce at dawn/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Clear old Fear \(OldAlice\)/i }));
      expect(screen.getByTestId('ce-1').textContent).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 33: Mezepheles Turns Evil ST Ref, Widow Knows reminder, Organ Grinder Drunk status, and Wraith + Magician jinx', () => {
    const seats = [
      makeSeat(0, 'Mez', 'mezepheles'),
      makeSeat(1, 'TurnAlice', 'chef', {
        reminders: [{ id: 'te', sourceCharacterId: 'mezepheles', label: 'Turns Evil' }],
      }),
      makeSeat(2, 'Wid', 'widow'),
      makeSeat(3, 'OG', 'organgrinder', {
        reminders: [{ id: 'ogd', sourceCharacterId: 'organgrinder', label: 'Drunk' }],
      }),
      makeSeat(4, 'Wr', 'wraith'),
      makeSeat(5, 'Mag', 'magician'),
      makeSeat(6, 'Imp', 'imp'),
    ];
    const n1 = buildNightSteps('first', carEvilScript.characterIds, seats, [], [], true, { dayNumber: 1 });
    expect(n1.find((s) => s.id === 'widow')!.warnings.some((w) => /Good player.*Knows/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'wraith')!.warnings.some((w) => /Magician jinx/i.test(w))).toBe(true);

    const n2 = buildNightSteps('other', carEvilScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(n2.find((s) => s.id === 'mezepheles')!.warnings.some((w) => /TurnAlice.*Turns Evil/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'organgrinder')!.warnings.some((w) => /currently Drunk.*eyes-open/i.test(w))).toBe(true);
  });

  it('Cycle 34: Kazali Night 1 jinxes (Choirboy+King, Huntsman+Damsel, Bounty Hunter) & Al-Hadikhia 3-player silence helper', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Kaz', 'kazali'),
        makeSeat(1, 'KingSeat', 'king'),
        makeSeat(2, 'Choir', 'choirboy'),
        makeSeat(3, 'Dam', 'damsel'),
        makeSeat(4, 'Hunts', 'huntsman'),
        makeSeat(5, 'AlHad', 'alhadikhia'),
      ];
      const initial = {
        ...createInitialState(),
        phase: 'grimoire' as const,
        dayPhase: 'night' as const,
        dayNumber: 1,
        activeScript: carEvilScript,
        seats,
      };
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Kazali',
              pickerSourceCharacterId: 'kazali',
              pickerMax: 2,
              pickerExact: true,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 KingSeat/i }));
      fireEvent.click(screen.getByRole('button', { name: /#4 Dam/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Choirboy jinx.*CANNOT choose the King/i)).toBeInTheDocument();
      expect(screen.getByText(/Huntsman jinx.*good player becomes the Damsel/i)).toBeInTheDocument();
      unmount();

      render(
        <GameProvider initialStateOverride={{ ...initial, dayNumber: 2 }}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Al-Hadikhia',
              pickerSourceCharacterId: 'alhadikhia',
              pickerMax: 3,
              pickerExact: true,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 KingSeat/i }));
      fireEvent.click(screen.getByRole('button', { name: /#3 Choir/i }));
      fireEvent.click(screen.getByRole('button', { name: /#4 Dam/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Al-Hadikhia.*absolute silence.*if all 3 choose live/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 35: Lleech Host ST Ref & Lil Monsta one-tap Move Is the Demon from previous babysitter', () => {
    const seats = [
      makeSeat(0, 'Ll', 'lleech'),
      makeSeat(1, 'HostAlice', 'chef', {
        reminders: [{ id: 'lh', sourceCharacterId: 'lleech', label: 'Poisoned' }],
      }),
      makeSeat(2, 'OldBaby', 'poisoner', {
        reminders: [{ id: 'lm1', sourceCharacterId: 'lilmonsta', label: 'Is the Demon' }],
      }),
      makeSeat(3, 'NewBaby', 'spy'),
    ];
    const n2 = buildNightSteps('other', carEvilScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
      hasLilMonsta: true,
    });
    expect(n2.find((s) => s.id === 'lleech')!.warnings.some((w) => /Lleech Host.*HostAlice/i.test(w))).toBe(true);

    vi.useFakeTimers();
    try {
      render(
        <GameProvider
          initialStateOverride={{
            ...createInitialState(),
            phase: 'grimoire',
            dayPhase: 'night',
            dayNumber: 2,
            hasLilMonsta: true,
            activeScript: carEvilScript,
            seats,
          }}
        >
          <ReminderProbe />
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: "Lil' Monsta",
              pickerSourceCharacterId: 'lilmonsta',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#4 NewBaby/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      fireEvent.click(screen.getByRole('button', { name: /Move "Is the Demon" to NewBaby/i }));
      expect(screen.getByTestId('ce-2').textContent).toBe('');
      expect(screen.getByTestId('ce-3').textContent).toContain('Is the Demon');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 36: Two living Al-Hadikhias Scarlet Woman jinx & 50-round Carousel Evil / Multi-Demon fuzz', () => {
    const seats = [
      makeSeat(0, 'AH1', 'alhadikhia'),
      makeSeat(1, 'AH2', 'alhadikhia'),
      makeSeat(2, 'Alice', 'chef'),
      makeSeat(3, 'Bob', 'empath'),
    ];
    const n2 = buildNightSteps('other', carEvilScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(
      n2.find((s) => s.id === 'alhadikhia')!.warnings.some((w) => /Scarlet Woman jinx.*two living Al-Hadikhias/i.test(w))
    ).toBe(true);

    // 50-round Carousel Evil & Multi-Demon fuzz
    const evilDemons = ['alhadikhia', 'kazali', 'legion', 'leviathan', 'lleech', 'lordoftyphon', 'ojo', 'riot', 'yaggababble'];
    const evilMinions = ['boffin', 'boomdandy', 'fearmonger', 'goblin', 'harpy', 'marionette', 'mezepheles', 'organgrinder', 'psychopath', 'summoner', 'vizier', 'widow', 'wizard', 'wraith', 'xaan'];
    for (let r = 0; r < 50; r++) {
      const fSeats = [
        makeSeat(0, 'D1', evilDemons[r % evilDemons.length]),
        makeSeat(1, 'D2', evilDemons[(r + 3) % evilDemons.length]),
        makeSeat(2, 'M1', evilMinions[r % evilMinions.length]),
        makeSeat(3, 'M2', evilMinions[(r + 5) % evilMinions.length]),
        makeSeat(4, 'G1', 'chef'),
      ];
      expect(buildNightSteps('first', carEvilScript.characterIds, fSeats, [], [], true, { dayNumber: 1 }).length).toBeGreaterThanOrEqual(2);
      expect(buildNightSteps('other', carEvilScript.characterIds, fSeats, [], [], true, { dayNumber: 2 + (r % 4) }).length).toBeGreaterThanOrEqual(2);
    }
  });
});
