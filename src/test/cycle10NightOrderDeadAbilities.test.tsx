import { describe, it, expect } from 'vitest';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import type { Seat } from '../types/botc';

const allIds = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);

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

describe('Cycle 10 Night Order, Dead-Ability Triggers & ST Refs + 50-Round Playtests', () => {
  it('1. Seats with a "No Ability" reminder show a clear No Ability warning in Night Order', () => {
    const seats = [
      makeSeat(0, 'Seam', 'seamstress', {
        reminders: [{ id: 'na1', sourceCharacterId: 'seamstress', label: 'No Ability' }],
      }),
      makeSeat(1, 'Pois', 'poisoner', {
        reminders: [{ id: 'na2', sourceCharacterId: 'preacher', label: 'No Ability' }],
      }),
      makeSeat(2, 'Imp', 'imp'),
    ];
    const n2 = buildNightSteps('other', allIds, seats, [], [], true, { dayNumber: 2 });
    expect(n2.find((s) => s.id === 'seamstress')!.warnings.some((w) => /No Ability/i.test(w))).toBe(true);
    expect(n2.find((s) => s.id === 'poisoner')!.warnings.some((w) => /No Ability/i.test(w))).toBe(true);
  });

  it('2. On-death roles (Ravenkeeper, Sage, Barber, Hatter, Poppy Grower, etc.) show helpful on-death ST Ref instead of generic red "is Dead"', () => {
    const seats = [
      makeSeat(0, 'RK', 'ravenkeeper', { isDead: true }),
      makeSeat(1, 'PGAlive', 'poppygrower', { isDead: false }),
      makeSeat(2, 'Barb', 'barber', { isDead: true }),
      makeSeat(3, 'Imp', 'imp'),
    ];
    const n2 = buildNightSteps('other', allIds, seats, [], [], true, { dayNumber: 2 });
    const rkStep = n2.find((s) => s.id === 'ravenkeeper')!;
    expect(rkStep.warnings.some((w) => /ST Ref:.*on-death trigger/i.test(w))).toBe(true);
    expect(rkStep.warnings).not.toContain('RK is Dead');

    const pgAliveStep = n2.find((s) => s.id === 'poppygrower')!;
    expect(pgAliveStep.warnings.some((w) => /still alive.*only wakes on the night they die/i.test(w))).toBe(true);

    // Now test dead Poppy Grower
    const deadPgSeats = [makeSeat(0, 'PGDead', 'poppygrower', { isDead: true }), makeSeat(1, 'Imp', 'imp')];
    const n2DeadPg = buildNightSteps('other', allIds, deadPgSeats, [], [], true, { dayNumber: 2 });
    expect(
      n2DeadPg.find((s) => s.id === 'poppygrower')!.warnings.some((w) => /wake Evil players to learn each other/i.test(w))
    ).toBe(true);
  });

  it('3. Choirboy, Grandmother, and Bounty Hunter compute live Other-Night ST Refs', () => {
    const seats = [
      makeSeat(0, 'Choir', 'choirboy'),
      makeSeat(1, 'KingSeat', 'king', { isDead: true }),
      makeSeat(2, 'Grandma', 'grandmother'),
      makeSeat(3, 'Kid', 'chef', {
        isDead: true,
        reminders: [{ id: 'g1', sourceCharacterId: 'grandmother', label: 'Grandchild' }],
      }),
      makeSeat(4, 'BH', 'bountyhunter'),
      makeSeat(5, 'EvilKnown', 'poisoner', {
        isDead: false,
        reminders: [{ id: 'k1', sourceCharacterId: 'bountyhunter', label: 'Known' }],
      }),
      makeSeat(6, 'DemonSeat', 'imp'),
    ];
    const n2 = buildNightSteps('other', allIds, seats, [], [], true, { dayNumber: 2 });

    const choirWarnings = n2.find((s) => s.id === 'choirboy')!.warnings;
    expect(choirWarnings.some((w) => /King.*dead/i.test(w) && /DemonSeat/i.test(w))).toBe(true);

    const gmWarnings = n2.find((s) => s.id === 'grandmother')!.warnings;
    expect(gmWarnings.some((w) => /Grandchild.*Kid/i.test(w) && /Dead/i.test(w))).toBe(true);

    const bhWarnings = n2.find((s) => s.id === 'bountyhunter')!.warnings;
    expect(bhWarnings.some((w) => /Known.*EvilKnown.*still alive/i.test(w))).toBe(true);

    // If Known evil player is dead, Bounty Hunter wakes!
    const seatsDeadKnown = seats.map((s) => (s.index === 5 ? { ...s, isDead: true } : s));
    const n3 = buildNightSteps('other', allIds, seatsDeadKnown, [], [], true, { dayNumber: 3 });
    expect(
      n3.find((s) => s.id === 'bountyhunter')!.warnings.some((w) => /Known.*dead.*wakes/i.test(w))
    ).toBe(true);
  });

  it('4. Juggler Night 3+ notice & Vigormortis dead-Minion Townsfolk neighbor helper', () => {
    const seats = [
      makeSeat(0, 'Jug', 'juggler'),
      makeSeat(1, 'ChefN', 'chef'),
      makeSeat(2, 'DeadPois', 'poisoner', {
        isDead: true,
        reminders: [{ id: 'v1', sourceCharacterId: 'vigormortis', label: 'Has Ability' }],
      }),
      makeSeat(3, 'EmpathN', 'empath'),
      makeSeat(4, 'Vigo', 'vigormortis'),
    ];
    const n3 = buildNightSteps('other', allIds, seats, [], [], true, { dayNumber: 3 });
    expect(
      n3.find((s) => s.id === 'juggler')!.warnings.some((w) => /only wakes on Night 2/i.test(w))
    ).toBe(true);
    expect(
      n3.find((s) => s.id === 'vigormortis')!.warnings.some(
        (w) => /DeadPois/i.test(w) && /ChefN/i.test(w) && /EmpathN/i.test(w)
      )
    ).toBe(true);
  });

  it('5. 50-round Cycle 10 Night Order & Dead-Ability stress fuzz', () => {
    const onDeathRoles = ['ravenkeeper', 'sage', 'farmer', 'banshee', 'barber', 'hatter', 'sweetheart', 'plaguedoctor', 'poppygrower', 'moonchild'];
    const infoRoles = ['choirboy', 'grandmother', 'bountyhunter', 'juggler', 'seamstress', 'empath', 'oracle'];

    for (let round = 0; round < 50; round++) {
      const seats = [
        makeSeat(0, 'P1', onDeathRoles[round % onDeathRoles.length], { isDead: round % 2 === 0 }),
        makeSeat(1, 'P2', infoRoles[round % infoRoles.length], {
          reminders:
            round % 4 === 0
              ? [{ id: 'na', sourceCharacterId: 'preacher', label: 'No Ability' }]
              : [],
        }),
        makeSeat(2, 'P3', 'king', { isDead: round % 3 === 0 }),
        makeSeat(3, 'P4', 'chef', {
          isDead: round % 5 === 0,
          reminders:
            round % 2 === 1
              ? [{ id: 'gc', sourceCharacterId: 'grandmother', label: 'Grandchild' }]
              : [],
        }),
        makeSeat(4, 'P5', 'poisoner', {
          isDead: round % 2 === 0,
          reminders:
            round % 2 === 0
              ? [{ id: 'vh', sourceCharacterId: 'vigormortis', label: 'Has Ability' }]
              : [],
        }),
        makeSeat(5, 'P6', round % 2 === 0 ? 'vigormortis' : 'imp'),
      ];
      const n1 = buildNightSteps('first', allIds, seats, [], [], true, { dayNumber: 1 });
      const nOther = buildNightSteps('other', allIds, seats, [], [], true, {
        dayNumber: 2 + (round % 4),
      });
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');
      expect(nOther[0].id).toBe('dusk');
      expect(nOther[nOther.length - 1].id).toBe('dawn');
    }
  });
});
