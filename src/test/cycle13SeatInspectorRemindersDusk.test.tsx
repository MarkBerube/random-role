import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import type { GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle13_all',
  name: 'Cycle 13 Seat Inspector & Dusk Script',
  description: 'Full script for Cycle 13 audit',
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

describe('Cycle 13 Seat Inspector, Reminders & Dusk Cleanup + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. SeatInspectorSheet includes granted ability (abilityCharacterId) reminders in inPlayReminderOptions', () => {
    const seats = [
      makeSeat(0, 'Philo', 'philosopher', { abilityCharacterId: 'fortuneteller' }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Imp', 'imp'),
    ];
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'night',
      dayNumber: 2,
      activeScript: allScript,
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <SeatInspectorSheet seatIndex={1} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /\+ Red Herring \(Fortune Teller\)/i })).toBeInTheDocument();
  });

  it('2. SeatInspectorSheet warns on Spirit of Ivory when flipping another Good player Evil would exceed 1 extra Evil', () => {
    // 7-player base: 1 Minion + 1 Demon = 2 base Evil; +1 extra Evil already exists (seat 3 Evil Chef) -> flipping seat 4 warns!
    const seats = [
      makeSeat(0, 'Imp', 'imp'),
      makeSeat(1, 'Pois', 'poisoner'),
      makeSeat(2, 'EvilChef', 'chef', { alignment: 'evil' }),
      makeSeat(3, 'GoodEmpath', 'empath', { alignment: 'good' }),
      makeSeat(4, 'Monk', 'monk'),
      makeSeat(5, 'Slayer', 'slayer'),
      makeSeat(6, 'Mayor', 'mayor'),
    ];
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      activeFabledIds: ['spiritofivory'],
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <SeatInspectorSheet seatIndex={3} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Spirit of Ivory limit reached/i)).toBeInTheDocument();
  });

  it('3. CHANGE_SEAT_ROLE clears stale Pixie madCharacterId and old non-Preacher No Ability reminders', () => {
    const seats = [
      makeSeat(0, 'Pix', 'pixie', {
        madCharacterId: 'washerwoman',
        abilityCharacterId: 'washerwoman',
      }),
      makeSeat(1, 'Seam', 'seamstress', {
        reminders: [
          { id: 'na1', sourceCharacterId: 'seamstress', label: 'No Ability' },
          { id: 'p1', sourceCharacterId: 'poisoner', label: 'Poisoned' },
        ],
      }),
    ];
    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats,
    };

    st = gameReducer(st, {
      type: 'CHANGE_SEAT_ROLE',
      seatIndex: 0,
      characterId: 'monk',
      resetAlignment: false,
    });
    expect(st.seats[0].characterId).toBe('monk');
    expect(st.seats[0].madCharacterId).toBeUndefined();
    expect(st.seats[0].abilityCharacterId).toBeUndefined();

    st = gameReducer(st, {
      type: 'CHANGE_SEAT_ROLE',
      seatIndex: 1,
      characterId: 'slayer',
      resetAlignment: false,
    });
    expect(st.seats[1].reminders.some((r) => r.label === 'No Ability')).toBe(false);
    // Still keeps active Poisoned reminder!
    expect(st.seats[1].reminders.some((r) => r.label === 'Poisoned')).toBe(true);
  });

  it('4. Dusk cleanup flags dead Fearmonger Fear reminder and dead Boffin lingering Demon granted ability', () => {
    const seats = [
      makeSeat(0, 'DeadFM', 'fearmonger', { isDead: true }),
      makeSeat(1, 'Alice', 'chef', {
        reminders: [{ id: 'f1', sourceCharacterId: 'fearmonger', label: 'Fear' }],
      }),
      makeSeat(2, 'DeadBof', 'boffin', { isDead: true }),
      makeSeat(3, 'ImpSeat', 'imp', { abilityCharacterId: 'empath' }),
    ];
    const n2 = buildNightSteps('other', allScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
    });
    const dusk = n2.find((s) => s.id === 'dusk')!;
    expect(
      dusk.warnings.some((w) => /Dead source \(Fearmonger\): clear lingering Fear on Alice/i.test(w))
    ).toBe(true);
    expect(
      dusk.warnings.some((w) => /Dead source \(Boffin\): clear lingering granted ability \(Empath\) on ImpSeat/i.test(w))
    ).toBe(true);
  });

  it('5. 50-round Cycle 13 role-change, reminder, madness, granted-ability & Undo invariants fuzz', () => {
    const roles = ['pixie', 'seamstress', 'philosopher', 'alchemist', 'drunk', 'snakecharmer', 'monk', 'empath', 'imp'];
    for (let round = 0; round < 50; round++) {
      let st: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        activeScript: allScript,
        seats: [
          makeSeat(0, 'P1', roles[round % roles.length], {
            madCharacterId: round % 2 === 0 ? 'chef' : undefined,
            abilityCharacterId: round % 3 === 0 ? 'empath' : undefined,
            reminders: [
              { id: 'r1', sourceCharacterId: roles[round % roles.length], label: 'No Ability' },
            ],
          }),
          makeSeat(1, 'P2', 'imp'),
          makeSeat(2, 'P3', 'poisoner'),
        ],
      };

      const nextRole = roles[(round + 3) % roles.length];
      st = gameReducer(st, {
        type: 'CHANGE_SEAT_ROLE',
        seatIndex: 0,
        characterId: nextRole,
        resetAlignment: round % 2 === 0,
      });
      expect(st.seats[0].characterId).toBe(nextRole);
      if (nextRole !== roles[round % roles.length]) {
        expect(st.seats[0].reminders.some((r) => r.label === 'No Ability')).toBe(false);
      }

      const undone = gameReducer(st, { type: 'UNDO' });
      expect(undone.seats[0].characterId).toBe(roles[round % roles.length]);
    }
  });
});
