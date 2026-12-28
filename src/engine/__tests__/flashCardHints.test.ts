import { describe, expect, it } from 'vitest';
import type { Seat } from '../../types/botc';
import {
  computeMagicianAwareEvilSeats,
  FLASH_CARD_PRESETS,
  isLethalPickerRole,
  isOncePerGamePickerRole,
} from '../flashCardHints';

function makeSeat(index: number, characterId: string, overrides: Partial<Seat> = {}): Seat {
  return {
    index,
    name: `Player ${index + 1}`,
    characterId,
    alignment: 'good',
    isDead: false,
    hasGhostVote: true,
    isTraveller: false,
    reminders: [],
    notes: '',
    ...overrides,
  };
}

describe('flashCardHints engine module', () => {
  it('exposes presets and role capability classifiers', () => {
    expect(FLASH_CARD_PRESETS.some((p) => p.id === 'pick_player')).toBe(true);
    expect(isLethalPickerRole('imp', 2)).toBe(true);
    expect(isLethalPickerRole('pukka', 1)).toBe(false);
    expect(isLethalPickerRole('pukka', 2)).toBe(true);
    expect(isOncePerGamePickerRole('seamstress')).toBe(true);
    expect(isOncePerGamePickerRole('monk')).toBe(false);
  });

  it('includes alive sober Magician in both Minion and Demon lists, excludes Marionette, and disables Magician when Vizier is in play', () => {
    const seatsWithMagician = [
      makeSeat(0, 'imp', { alignment: 'evil' }),
      makeSeat(1, 'poisoner', { alignment: 'evil' }),
      makeSeat(2, 'marionette', { alignment: 'evil' }),
      makeSeat(3, 'magician', { alignment: 'good' }),
    ];
    const res1 = computeMagicianAwareEvilSeats(seatsWithMagician, []);
    expect(res1.minionSeats.map((s) => s.characterId)).toEqual(['poisoner', 'magician']);
    expect(res1.demonSeats.map((s) => s.characterId)).toEqual(['imp', 'magician']);

    const seatsWithVizier = [
      ...seatsWithMagician,
      makeSeat(4, 'vizier', { alignment: 'evil' }),
    ];
    const res2 = computeMagicianAwareEvilSeats(seatsWithVizier, []);
    expect(res2.minionSeats.map((s) => s.characterId)).toEqual(['poisoner', 'vizier']);
    expect(res2.demonSeats.map((s) => s.characterId)).toEqual(['imp']);
  });
});
