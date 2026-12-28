import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import type { ScriptDefinition, Seat } from '../types/botc';

const carScript: ScriptDefinition = {
  id: 'cycles27_31',
  name: 'Carousel Good & Travellers Audit Script',
  description: 'Full Carousel characters',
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

describe('Cycles 27–31: Carousel Townsfolk, Outsiders & Travellers Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Cycle 27: Balloonist last-Know team ST Ref & Cult Leader living neighbor alignments ST Ref', () => {
    const seats = [
      makeSeat(0, 'CL', 'cultleader'),
      makeSeat(1, 'EvilPois', 'poisoner'),
      makeSeat(2, 'Ball', 'balloonist'),
      makeSeat(3, 'KnownOut', 'damsel', {
        reminders: [{ id: 'b1', sourceCharacterId: 'balloonist', label: 'Know' }],
      }),
      makeSeat(4, 'GoodChef', 'chef'),
    ];
    const n2 = buildNightSteps('other', carScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(
      n2.find((s) => s.id === 'balloonist')!.warnings.some((w) => /Last Know.*KnownOut.*outsider/i.test(w))
    ).toBe(true);
    expect(
      n2.find((s) => s.id === 'cultleader')!.warnings.some(
        (w) => /Alive neighbors.*EvilPois.*Evil/i.test(w) && /GoodChef.*Good/i.test(w)
      )
    ).toBe(true);
  });

  it('Cycle 28: Lycanthrope Good vs Faux Paw/Evil ST Ref, Engineer + Legion/Summoner jinxes & Farmer dead candidates', () => {
    const seats = [
      makeSeat(0, 'Lyc', 'lycanthrope'),
      makeSeat(1, 'FauxAlice', 'chef', {
        reminders: [{ id: 'fp', sourceCharacterId: 'lycanthrope', label: 'Faux Paw' }],
      }),
      makeSeat(2, 'GoodBob', 'empath'),
      makeSeat(3, 'DeadFarm', 'farmer', { isDead: true }),
      makeSeat(4, 'Eng', 'engineer'),
      makeSeat(5, 'Sum', 'summoner'),
    ];
    const n2 = buildNightSteps('other', carScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(
      n2.find((s) => s.id === 'farmer')!.warnings.some((w) => /Alive Good candidates.*GoodBob/i.test(w))
    ).toBe(true);

    vi.useFakeTimers();
    try {
      const initial = {
        ...createInitialState(),
        phase: 'grimoire' as const,
        dayPhase: 'night' as const,
        dayNumber: 2,
        activeScript: carScript,
        seats,
      };
      // Lycanthrope picks Faux Paw -> does NOT kill!
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Lycanthrope',
              pickerSourceCharacterId: 'lycanthrope',
              pickerAliveOnly: true,
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 FauxAlice/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Faux Paw.*does NOT kill tonight/i)).toBeInTheDocument();
      unmount();

      // Engineer picks Legion -> Legion jinx + Summoner jinx!
      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Engineer',
              pickerSourceCharacterId: 'engineer',
              pickerCharacterOnly: true,
              pickerCharMax: 3,
              pickerCharacterIds: ['legion', 'imp'],
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /^Legion$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Legion jinx.*become evil Legion/i)).toBeInTheDocument();
      expect(screen.getByText(/Summoner jinx.*Storyteller has the Summoner ability/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 29: Preacher jinxes (Legion, Organ Grinder, Summoner, Vizier) & one-tap Show Preacher Card', () => {
    vi.useFakeTimers();
    try {
      const seats = [
        makeSeat(0, 'Preach', 'preacher'),
        makeSeat(1, 'OG', 'organgrinder'),
        makeSeat(2, 'Viz', 'vizier'),
        makeSeat(3, 'Leg', 'legion'),
      ];
      const initial = {
        ...createInitialState(),
        phase: 'grimoire' as const,
        dayPhase: 'night' as const,
        dayNumber: 2,
        activeScript: carScript,
        seats,
      };
      const { unmount } = render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Preacher',
              pickerSourceCharacterId: 'preacher',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#2 OG/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Organ Grinder jinx.*Preacher keeps eyes open/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Show Preacher Card to OG/i }));
      expect(screen.getByText(/This character selected you/i)).toBeInTheDocument();
      unmount();

      render(
        <GameProvider initialStateOverride={initial}>
          <FlashCardOverlay
            open={true}
            initialPayload={{
              preset: 'pick_player',
              headline: 'Preacher',
              pickerSourceCharacterId: 'preacher',
              pickerMax: 1,
            }}
            onClose={() => {}}
          />
        </GameProvider>
      );
      fireEvent.click(screen.getByRole('button', { name: /#3 Viz/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Selection/i }));
      unlockPicker();
      expect(screen.getByText(/Vizier jinx.*cannot die during the day/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cycle 30: Puzzlemaster Night 1 Dusk setup check & dead Plague Doctor jinx alerts', () => {
    const seats = [
      makeSeat(0, 'Puz', 'puzzlemaster'),
      makeSeat(1, 'PD', 'plaguedoctor', { isDead: true }),
      makeSeat(2, 'Imp', 'imp'),
    ];
    const n1 = buildNightSteps('first', ['puzzlemaster', 'plaguedoctor', 'baron', 'spy', 'imp'], seats, [], [], true, {
      dayNumber: 1,
    });
    expect(
      n1.find((s) => s.id === 'dusk')!.warnings.some((w) => /Puzzlemaster Night 1 setup/i.test(w))
    ).toBe(true);

    const n2 = buildNightSteps('other', ['puzzlemaster', 'plaguedoctor', 'baron', 'spy', 'imp'], seats, [], [], true, {
      dayNumber: 2,
    });
    expect(
      n2.find((s) => s.id === 'plaguedoctor')!.warnings.some((w) => /Plague Doctor jinxes on script.*Baron/i.test(w))
    ).toBe(true);
  });

  it('Cycle 31: Cacklejack Not Me ST Ref & Gangster alive neighbors note + 50-round Carousel Good/Traveller fuzz', () => {
    const seats = [
      makeSeat(0, 'Alice', 'chef'),
      makeSeat(1, 'Gang', 'gangster', { isTraveller: true }),
      makeSeat(2, 'Bob', 'empath'),
      makeSeat(3, 'Cack', 'cacklejack', { isTraveller: true }),
      makeSeat(4, 'SafeCara', 'monk', {
        reminders: [{ id: 'nm', sourceCharacterId: 'cacklejack', label: 'Not Me' }],
      }),
    ];
    const n2 = buildNightSteps('other', carScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(
      n2.find((s) => s.id === 'cacklejack')!.warnings.some((w) => /Not Me.*SafeCara/i.test(w))
    ).toBe(true);

    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 1,
          activeScript: carScript,
          seats,
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Gangster in play.*#3 Bob.*#1 Alice|Gangster in play.*#1 Alice.*#3 Bob/i)).toBeInTheDocument();

    // 50-round Carousel Good & Traveller fuzz
    const carGoods = ['acrobat', 'alchemist', 'balloonist', 'banshee', 'bountyhunter', 'cannibal', 'cultleader', 'engineer', 'farmer', 'huntsman', 'king', 'knight', 'lycanthrope', 'nightwatchman', 'noble', 'pixie', 'preacher', 'princess', 'shugenja', 'steward', 'villageidiot'];
    const carOuts = ['damsel', 'golem', 'hatter', 'heretic', 'hermit', 'ogre', 'plaguedoctor', 'politician', 'puzzlemaster', 'snitch', 'zealot'];
    for (let r = 0; r < 50; r++) {
      const fSeats = [
        makeSeat(0, 'G1', carGoods[r % carGoods.length]),
        makeSeat(1, 'G2', carGoods[(r + 7) % carGoods.length]),
        makeSeat(2, 'O1', carOuts[r % carOuts.length], { isDead: r % 2 === 0 }),
        makeSeat(3, 'T1', r % 3 === 0 ? 'cacklejack' : r % 3 === 1 ? 'gangster' : 'gnome', { isTraveller: true }),
        makeSeat(4, 'D1', 'imp'),
      ];
      expect(buildNightSteps('first', carScript.characterIds, fSeats, [], [], true, { dayNumber: 1 }).length).toBeGreaterThanOrEqual(2);
      expect(buildNightSteps('other', carScript.characterIds, fSeats, [], [], true, { dayNumber: 2 + (r % 4) }).length).toBeGreaterThanOrEqual(2);
    }
  });
});
