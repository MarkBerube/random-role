import { describe, it, expect } from 'vitest';
import { buildNightSteps } from '../nightOrder';
import type { Seat } from '../../types/botc';

const makeSeat = (index: number, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name: `Seat ${index + 1}`,
  characterId,
  alignment: ['imp', 'poisoner'].includes(characterId) ? 'evil' : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

describe('nightOrder engine', () => {
  it('suppresses Minion Info and Demon Info in 5-6p Teensyville unless Toymaker is active', () => {
    const seats5 = [
      makeSeat(0, 'washerwoman'),
      makeSeat(1, 'empath'),
      makeSeat(2, 'chef'),
      makeSeat(3, 'poisoner'),
      makeSeat(4, 'imp'),
    ];
    const scriptIds = ['washerwoman', 'empath', 'chef', 'poisoner', 'imp'];

    const teensySteps = buildNightSteps('first', scriptIds, seats5, [], [], true);
    expect(teensySteps.some((s) => s.id === 'minioninfo')).toBe(false);
    expect(teensySteps.some((s) => s.id === 'demoninfo')).toBe(false);

    const toymakerSteps = buildNightSteps('first', scriptIds, seats5, ['toymaker'], [], true);
    expect(toymakerSteps.some((s) => s.id === 'minioninfo')).toBe(true);
    expect(toymakerSteps.some((s) => s.id === 'demoninfo')).toBe(true);
  });

  it('binds multiple Village Idiot seats into one NightStep and flags Poisoned/Dead seats', () => {
    const seats = [
      makeSeat(0, 'villageidiot'),
      makeSeat(1, 'villageidiot', {
        reminders: [{ id: 'r1', label: 'Drunk', sourceCharacterId: 'villageidiot' }],
      }),
      makeSeat(2, 'washerwoman', {
        reminders: [{ id: 'r2', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
      }),
      makeSeat(3, 'empath', { isDead: true }),
      makeSeat(4, 'chef'),
      makeSeat(5, 'poisoner'),
      makeSeat(6, 'imp'),
    ];
    const scriptIds = ['villageidiot', 'washerwoman', 'empath', 'chef', 'poisoner', 'imp'];
    const steps = buildNightSteps('first', scriptIds, seats, [], [], true);

    const viStep = steps.find((s) => s.id === 'villageidiot');
    expect(viStep?.seats).toHaveLength(2);
    expect(viStep?.warnings.some((w) => w.toLowerCase().includes('drunk'))).toBe(true);

    const wwStep = steps.find((s) => s.id === 'washerwoman');
    expect(wwStep?.warnings.some((w) => w.toLowerCase().includes('poisoned'))).toBe(true);

    const empathStep = steps.find((s) => s.id === 'empath');
    expect(empathStep?.warnings.some((w) => w.toLowerCase().includes('dead'))).toBe(true);
  });
});
