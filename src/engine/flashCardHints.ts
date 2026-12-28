import type { Character, FlashCardPreset, Seat } from '../types/botc';
import { resolveCharacter } from '../data/catalog';
import { isSeatDroisoned } from '../state/gameReducer';

export const FLASH_CARD_PRESETS: { id: FlashCardPreset; label: string; headline: string }[] = [
  { id: 'pick_player', label: 'Silent Player Picker (Pass to Pick)', headline: 'Choose who dies tonight' },
  { id: 'minions', label: 'These are your Minions', headline: 'These are your Minions' },
  { id: 'demon', label: 'This is the Demon', headline: 'This is the Demon' },
  { id: 'bluffs', label: 'These characters are not in play', headline: 'These characters are not in play' },
  { id: 'selected_you', label: 'This character selected you', headline: 'This character selected you' },
  { id: 'you_are', label: 'You are...', headline: 'You are' },
  { id: 'this_player_is', label: 'This player is...', headline: 'This player is' },
  { id: 'make_choice', label: 'Make your choice', headline: 'Make your choice' },
  { id: 'use_ability', label: 'Use your ability?', headline: 'Use your ability?' },
  { id: 'did_nominate', label: 'Did you nominate today?', headline: 'Did you nominate today?' },
  { id: 'did_vote', label: 'Did you vote today?', headline: 'Did you vote today?' },
  { id: 'custom', label: 'Custom text card', headline: '' },
];

export const NON_PICKER_PRESETS = new Set<FlashCardPreset>([
  'use_ability',
  'did_nominate',
  'did_vote',
]);

export const LETHAL_PICKER_ROLES = new Set([
  'imp',
  'zombuul',
  'pukka',
  'shabaloth',
  'po',
  'fanggu',
  'vigormortis',
  'nodashii',
  'vortox',
  'lleech',
  'alhadikhia',
  'kazali',
  'lordoftyphon',
  'assassin',
  'godfather',
  'gossip',
  'gambler',
  'lycanthrope',
  'moonchild',
  'grandmother',
]);

export const NON_LETHAL_NIGHT_1_ROLES = new Set(['lleech', 'kazali', 'pukka']);

export const ONCE_PER_GAME_PICKER_ROLES = new Set([
  'seamstress',
  'assassin',
  'professor',
  'huntsman',
  'nightwatchman',
  'courtier',
  'philosopher',
  'engineer',
  'bonecollector',
]);

export const PICK_ORDINALS = ['1st', '2nd', '3rd'];

export function isLethalPickerRole(characterId: string, dayNumber: number): boolean {
  return (
    LETHAL_PICKER_ROLES.has(characterId) &&
    !(dayNumber === 1 && NON_LETHAL_NIGHT_1_ROLES.has(characterId))
  );
}

export function isOncePerGamePickerRole(characterId: string): boolean {
  return ONCE_PER_GAME_PICKER_ROLES.has(characterId);
}

/**
 * Computes Minion and Demon seat lists for First-Night evil info Flash Cards:
 * - Excludes Marionette from Minions (Marionette doesn't know they're evil)
 * - Includes Lil' Monsta babysitter ("Is the Demon") in Demons
 * - Includes alive sober Magician in both lists unless Vizier is in play (Magician+Vizier jinx)
 */
export function computeMagicianAwareEvilSeats(
  seats: Seat[],
  customChars: Character[]
): { minionSeats: Seat[]; demonSeats: Seat[] } {
  const vizierInPlay = seats.some((s) => s.characterId === 'vizier');
  const magicianSeats = vizierInPlay
    ? []
    : seats.filter((s) => s.characterId === 'magician' && !s.isDead && !isSeatDroisoned(s));

  const minionSeats = Array.from(
    new Set([
      ...seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'minion' &&
          s.characterId !== 'marionette'
      ),
      ...magicianSeats,
    ])
  );

  const demonSeats = Array.from(
    new Set([
      ...seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      ),
      ...magicianSeats,
    ])
  );

  return { minionSeats, demonSeats };
}
