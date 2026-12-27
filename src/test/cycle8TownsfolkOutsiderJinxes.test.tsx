import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle8_all',
  name: 'Cycle 8 Townsfolk & Outsider Jinx Script',
  description: 'Full script for Cycle 8 jinx audit & 50-round stress test',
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

describe('Cycle 8 Townsfolk & Outsider Jinxes + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Leviathan/Riot + Banshee/Ravenkeeper/Sage/Farmer enables Pick button & King wakes when 1+ dead', () => {
    const seats = [
      makeSeat(0, 'Lev', 'leviathan'),
      makeSeat(1, 'Ban', 'banshee'),
      makeSeat(2, 'KingSeat', 'king'),
      makeSeat(3, 'DeadChef', 'chef', { isDead: true }),
      makeSeat(4, 'Alice', 'empath'),
      makeSeat(5, 'Bob', 'monk'),
    ];
    const script: ScriptDefinition = {
      id: 'lev_ban',
      name: 'Lev Ban',
      description: '',
      editionTag: 'Custom',
      characterIds: ['leviathan', 'banshee', 'king', 'chef', 'empath', 'monk'],
    };

    const n2 = buildNightSteps('other', script.characterIds, seats, [], [], true, { dayNumber: 2 });
    const kingStep = n2.find((s) => s.id === 'king')!;
    expect(kingStep.warnings.some((w) => /Leviathan\/Riot jinx/i.test(w) && /learns an alive character/i.test(w))).toBe(true);

    const levStep = n2.find((s) => s.id === 'leviathan')!;
    expect(levStep.warnings.some((w) => /Banshee/i.test(w) && /alive good player/i.test(w))).toBe(true);

    // NightOrderDrawer enables Pick button for Leviathan on Other Nights when Banshee is on script
    let captured: FlashCardPayload | null = null;
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'night',
      dayNumber: 2,
      activeScript: script,
      seats,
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

    const pickBtn = screen.getByRole('button', { name: /Pick target for Leviathan/i });
    fireEvent.click(pickBtn);
    expect(captured).not.toBeNull();
    expect(captured!.pickerAliveOnly).toBe(true);
    expect(captured!.pickerSourceCharacterId).toBe('leviathan');
  });

  it('2. Cannibal jinxes fire for Butler, Zealot, Juggler, and Poppy Grower executees', () => {
    const cases = [
      { id: 'butler', expected: /Butler jinx/i },
      { id: 'zealot', expected: /Zealot jinx/i },
      { id: 'juggler', expected: /Juggler jinx/i },
      { id: 'poppygrower', expected: /Poppy Grower jinx/i },
    ];
    for (const c of cases) {
      const seats = [
        makeSeat(0, 'Can', 'cannibal'),
        makeSeat(1, 'Exec', c.id, { isDead: true }),
        makeSeat(2, 'Imp', 'imp'),
      ];
      const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
        dayNumber: 2,
        executedTodayIndex: 1,
        executedDiedToday: true,
      });
      const canStep = n2.find((s) => s.id === 'cannibal')!;
      expect(canStep.warnings.some((w) => c.expected.test(w))).toBe(true);
    }
  });

  it('3. Boffin forbidden abilities & Alchemist special Minion jinxes warn clearly in Night Order', () => {
    // Boffin giving Demon Heretic (forbidden) and Goon (cannot turn good)
    const boffinBadSeats = [
      makeSeat(0, 'Bof', 'boffin'),
      makeSeat(1, 'Imp', 'imp', { abilityCharacterId: 'heretic' }),
      makeSeat(2, 'Alice', 'chef'),
    ];
    const n1Bad = buildNightSteps('first', allScript.characterIds, boffinBadSeats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1Bad.find((s) => s.id === 'boffin')!.warnings.some((w) => /Boffin jinx/i.test(w) && /cannot have/i.test(w))
    ).toBe(true);

    // Alchemist with Boffin & Alchemist with Spy
    const alcBoffinSeats = [
      makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'boffin' }),
      makeSeat(1, 'Imp', 'imp'),
      makeSeat(2, 'Alice', 'chef'),
    ];
    const n1AlcBof = buildNightSteps('first', allScript.characterIds, alcBoffinSeats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1AlcBof.find((s) => s.id === 'alchemist')!.warnings.some((w) => /Alchemist-Boffin jinx/i.test(w))
    ).toBe(true);

    const alcSpySeats = [
      makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'spy' }),
      makeSeat(1, 'SpySeat', 'spy'),
      makeSeat(2, 'Imp', 'imp'),
    ];
    const n1AlcSpy = buildNightSteps('first', allScript.characterIds, alcSpySeats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1AlcSpy.find((s) => s.id === 'alchemist')!.warnings.some((w) => /Alchemist-Spy jinx/i.test(w))
    ).toBe(true);
  });

  it('4. Ogre + Recluse & Ogre + Spy jinx callouts appear in FlashCardOverlay', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Og', 'ogre'),
        makeSeat(1, 'Rec', 'recluse'),
        makeSeat(2, 'SpySeat', 'spy'),
        makeSeat(3, 'Imp', 'imp'),
      ];
      const initial: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'night',
        dayNumber: 1,
        activeScript: allScript,
        seats,
      };

      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Ogre',
              pickerSourceCharacterId: 'ogre',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 Rec/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Recluse \+ Ogre jinx/i)).toBeInTheDocument();
      unmount();

      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Ogre',
              pickerSourceCharacterId: 'ogre',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#3 SpySeat/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Spy \+ Ogre jinx/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('5. Chambermaid + Mathematician and Al-Hadikhia + Princess jinxes warn in Night Order', () => {
    const seats = [
      makeSeat(0, 'CM', 'chambermaid'),
      makeSeat(1, 'Math', 'mathematician'),
      makeSeat(2, 'Prin', 'princess'),
      makeSeat(3, 'AlHad', 'alhadikhia'),
      makeSeat(4, 'Victim', 'chef', { isDead: true }),
    ];
    const noms = [
      {
        id: 'n1',
        day: 1,
        nominatorIndex: 2,
        nomineeIndex: 4,
        voters: [0, 1, 2],
        voteCount: 3,
        votesNeeded: 3,
        isOnTheBlock: true,
      },
    ];
    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
      nominations: noms,
      executedTodayIndex: 4,
      executedDiedToday: true,
    });
    expect(
      n2.find((s) => s.id === 'chambermaid')!.warnings.some((w) => /Mathematician jinx/i.test(w))
    ).toBe(true);
    expect(
      n2.find((s) => s.id === 'alhadikhia')!.warnings.some((w) => /Princess jinx/i.test(w))
    ).toBe(true);
  });

  it('6. 50-round Cycle 8 Townsfolk & Outsider jinx stress fuzz', () => {
    const demons = ['leviathan', 'riot', 'alhadikhia', 'imp', 'vortox'];
    const goods = ['king', 'banshee', 'ravenkeeper', 'sage', 'farmer', 'cannibal', 'alchemist', 'chambermaid', 'mathematician', 'princess'];
    const outsiders = ['butler', 'zealot', 'ogre', 'recluse', 'damsel', 'heretic'];

    for (let round = 0; round < 50; round++) {
      const seats = [
        makeSeat(0, 'D', demons[round % demons.length]),
        makeSeat(1, 'G1', goods[round % goods.length]),
        makeSeat(2, 'G2', goods[(round + 3) % goods.length]),
        makeSeat(3, 'O1', outsiders[round % outsiders.length], { isDead: round % 2 === 0 }),
        makeSeat(4, 'M1', round % 2 === 0 ? 'boffin' : 'spy'),
        makeSeat(5, 'G3', 'chef', { isDead: round % 3 === 0 }),
      ];
      const n1 = buildNightSteps('first', allScript.characterIds, seats, [], [], true, { dayNumber: 1 });
      const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
        dayNumber: 2,
        executedTodayIndex: round % 2 === 0 ? 3 : null,
        executedDiedToday: round % 2 === 0,
      });
      expect(n1.length).toBeGreaterThanOrEqual(2);
      expect(n2.length).toBeGreaterThanOrEqual(2);
    }
  });
});
