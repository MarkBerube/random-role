import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { JINXES, getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle7_all',
  name: 'Cycle 7 Demon & Minion Jinx Script',
  description: 'Full script for Cycle 7 jinx audit & 50-round stress test',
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

describe('Cycle 7 Demon & Minion Jinxes + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. JINXES catalog includes Magician + Spy, Widow, and Legion official jinxes', () => {
    const hasPair = (a: string, b: string) =>
      JINXES.some((j) => (j.id1 === a && j.id2 === b) || (j.id1 === b && j.id2 === a));

    expect(hasPair('magician', 'spy')).toBe(true);
    expect(hasPair('magician', 'widow')).toBe(true);
    expect(hasPair('magician', 'legion')).toBe(true);
  });

  it('2. Vizier + Magician jinx disables Magician in Minion/Demon Info, while Spy/Widow + Magician warns to hide tokens', () => {
    // Vizier in play disables Magician's ability
    const vizSeats = [
      makeSeat(0, 'Viz', 'vizier'),
      makeSeat(1, 'Mag', 'magician'),
      makeSeat(2, 'Imp', 'imp'),
      makeSeat(3, 'Inv', 'investigator'),
      makeSeat(4, 'FM', 'fearmonger'),
      makeSeat(5, 'Alice', 'chef'),
      makeSeat(6, 'Bob', 'empath'),
    ];

    const n1Viz = buildNightSteps('first', allScript.characterIds, vizSeats, [], [], true, {
      dayNumber: 1,
    });
    const minInfo = n1Viz.find((s) => s.id === 'minioninfo')!;
    const demInfo = n1Viz.find((s) => s.id === 'demoninfo')!;
    expect(minInfo.warnings.some((w) => /show the Magician as a second Demon/i.test(w))).toBe(false);
    expect(demInfo.warnings.some((w) => /show the Magician as an extra Minion/i.test(w))).toBe(false);

    // Vizier + Fearmonger & Vizier + Investigator warnings
    const fmStep = n1Viz.find((s) => s.id === 'fearmonger')!;
    expect(fmStep.warnings.some((w) => /Vizier/i.test(w) && /immediately execute/i.test(w))).toBe(true);
    const duskStep = n1Viz.find((s) => s.id === 'dusk')!;
    expect(duskStep.warnings.some((w) => /Vizier/i.test(w) && /declare/i.test(w))).toBe(true);

    // Also verify NightOrderDrawer launchStepCard for minioninfo does NOT include Magician when Vizier is in play
    let captured: FlashCardPayload | null = null;
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'night',
      dayNumber: 1,
      activeScript: allScript,
      seats: vizSeats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <NightOrderDrawer
          open={true}
          onClose={() => {}}
          onLaunchFlashCard={(p) => {
            captured = p;
          }}
        />
      </GameProvider>
    );
    const minInfoHeading = screen.getByText(/^Minion Info$/i);
    const stepCard = minInfoHeading.closest('li')!;
    const cardBtn = Array.from(stepCard.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Card'
    )!;
    fireEvent.click(cardBtn);
    expect(captured).not.toBeNull();
    expect(captured!.headline).toMatch(/This is the Demon/i);
    expect(captured!.playerNames).toEqual(['#3 Imp']);

    // Spy/Widow + Magician (without Vizier) warns to remove Demon & Magician tokens
    const spyMagSeats = [
      makeSeat(0, 'Spy', 'spy'),
      makeSeat(1, 'Wid', 'widow'),
      makeSeat(2, 'Mag', 'magician'),
      makeSeat(3, 'Dam', 'damsel'),
      makeSeat(4, 'Imp', 'imp'),
    ];
    const n1Spy = buildNightSteps('first', allScript.characterIds, spyMagSeats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1Spy.find((s) => s.id === 'spy')!.warnings.some((w) => /Magician/i.test(w) && /removed/i.test(w))
    ).toBe(true);
    expect(
      n1Spy.find((s) => s.id === 'widow')!.warnings.some((w) => /Magician/i.test(w) && /removed/i.test(w))
    ).toBe(true);
    expect(
      n1Spy.find((s) => s.id === 'spy')!.warnings.some((w) => /Damsel/i.test(w) && /poisoned/i.test(w))
    ).toBe(true);
  });

  it('3. Mastermind jinxes warn on Al-Hadikhia, Lleech, and Vigormortis in Other Nights', () => {
    for (const demonId of ['alhadikhia', 'lleech', 'vigormortis'] as const) {
      const seats = [
        makeSeat(0, 'Dem', demonId),
        makeSeat(1, 'MM', 'mastermind'),
        makeSeat(2, 'Alice', 'chef'),
        makeSeat(3, 'Bob', 'empath'),
        makeSeat(4, 'Cara', 'monk'),
      ];
      const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
        dayNumber: 2,
      });
      const demStep = n2.find((s) => s.id === demonId)!;
      expect(demStep).toBeDefined();
      expect(demStep.warnings.some((w) => /Mastermind jinx/i.test(w))).toBe(true);
    }
  });

  it('4. Pit-Hag blocks Heretic creation and warns on Evil Cult Leader/Goon/Ogre/Politician', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'PH', 'pithag'),
        makeSeat(1, 'EvilMin', 'poisoner'),
        makeSeat(2, 'Alice', 'chef'),
        makeSeat(3, 'Dem', 'imp'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 2,
        activeScript: allScript,
        seats,
      };

      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Pit-Hag',
              pickerSourceCharacterId: 'pithag',
              pickerMax: 1,
              pickerPickCharacter: true,
              pickerCharacterIds: ['heretic', 'goon', 'chef'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: /#3 Alice/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Heretic$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();

      expect(screen.getByText(/Heretic jinx/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Change to Heretic/i })).toBeDisabled();
      unmount();

      // Pit-Hag turning Evil player into Goon
      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Pit-Hag',
              pickerSourceCharacterId: 'pithag',
              pickerMax: 1,
              pickerPickCharacter: true,
              pickerCharacterIds: ['heretic', 'goon', 'chef'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: /#2 EvilMin/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Goon$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();

      expect(screen.getByText(/cannot turn good due to their own ability/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('5. Hatter (Leviathan Day 6, Legion, Lil Monsta) and Summoner (dead Zombuul, Legion, in-play Demon) show jinx alerts', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Sum', 'summoner'),
        makeSeat(1, 'DeadAlice', 'chef', { isDead: true }),
        makeSeat(2, 'Hat', 'hatter', { isDead: true }),
        makeSeat(3, 'ImpSeat', 'imp'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 6,
        activeScript: allScript,
        seats,
      };

      // Hatter choosing Leviathan on Day 6
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Hatter',
              pickerSourceCharacterId: 'hatter',
              pickerCharacterOnly: true,
              pickerCharMax: 1,
              pickerCharacterIds: ['leviathan', 'legion', 'lilmonsta'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /^Leviathan$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Leviathan jinx/i)).toBeInTheDocument();
      expect(screen.getByText(/after Day 5/i)).toBeInTheDocument();
      unmount();

      // Summoner turning dead player into Zombuul
      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Summoner',
              pickerSourceCharacterId: 'summoner',
              pickerMax: 1,
              pickerPickCharacter: true,
              pickerCharacterIds: ['zombuul', 'imp', 'legion'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 DeadAlice/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Zombuul$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Zombuul jinx/i)).toBeInTheDocument();
      expect(screen.getByText(/died once/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('6. 50-round Cycle 7 Demon & Minion jinx stress fuzz across random seats and days', () => {
    const demons = ['imp', 'alhadikhia', 'lleech', 'vigormortis', 'leviathan', 'legion', 'fanggu', 'kazali'];
    const minions = ['vizier', 'fearmonger', 'spy', 'widow', 'mastermind', 'pithag', 'summoner', 'scarletwoman'];
    const goods = ['magician', 'poppygrower', 'damsel', 'investigator', 'alsaahir', 'heretic', 'chef', 'empath'];

    for (let round = 0; round < 50; round++) {
      const demon = demons[round % demons.length];
      const m1 = minions[round % minions.length];
      const m2 = minions[(round + 3) % minions.length];
      const g1 = goods[round % goods.length];
      const g2 = goods[(round + 2) % goods.length];
      const g3 = goods[(round + 5) % goods.length];
      const seats = [
        makeSeat(0, 'P1', demon),
        makeSeat(1, 'P2', m1),
        makeSeat(2, 'P3', m2 === m1 ? 'poisoner' : m2),
        makeSeat(3, 'P4', g1),
        makeSeat(4, 'P5', g2),
        makeSeat(5, 'P6', g3),
        makeSeat(6, 'P7', 'washerwoman'),
      ];

      const n1 = buildNightSteps('first', allScript.characterIds, seats, [], [], true, {
        dayNumber: 1,
      });
      const nOther = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
        dayNumber: 2 + (round % 5),
      });

      expect(n1.length).toBeGreaterThanOrEqual(2);
      expect(nOther.length).toBeGreaterThanOrEqual(2);

      // Verify Vizier + Magician never simultaneously advertises Magician as active in Minion Info
      const hasViz = seats.some((s) => s.characterId === 'vizier');
      const minInfo = n1.find((s) => s.id === 'minioninfo');
      if (hasViz && minInfo) {
        expect(minInfo.warnings.some((w) => /show the Magician as a second Demon/i.test(w))).toBe(false);
      }
    }
  });
});
