import type { Character, Edition, Jinx } from '../types/botc';
import { normalizeCharacterId } from '../types/botc';
import { TB_CHARACTERS } from './tb';
import { BMR_CHARACTERS } from './bmr';
import { SNV_CHARACTERS } from './snv';
import { CAROUSEL_CHARACTERS } from './carousel';
import { FABLED_AND_LORIC_CHARACTERS } from './fabledLoric';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER } from './nightOrder';
import { JINXES } from './jinxes';
import { CURATED_SCRIPTS } from './scripts';

const firstNightIndex = new Map<string, number>();
FIRST_NIGHT_ORDER.forEach((id, idx) => firstNightIndex.set(id, idx + 1));

const otherNightIndex = new Map<string, number>();
OTHER_NIGHT_ORDER.forEach((id, idx) => otherNightIndex.set(id, idx + 1));

function hydrateNightOrder(char: Character): Character {
  const fn = firstNightIndex.get(char.id) ?? 0;
  const on = otherNightIndex.get(char.id) ?? 0;
  return {
    ...char,
    firstNight: char.firstNightReminder ? (fn || 999) : 0,
    otherNight: char.otherNightReminder ? (on || 999) : 0,
  };
}

export const ALL_CHARACTERS: Character[] = [
  ...TB_CHARACTERS,
  ...BMR_CHARACTERS,
  ...SNV_CHARACTERS,
  ...CAROUSEL_CHARACTERS,
  ...FABLED_AND_LORIC_CHARACTERS,
].map(hydrateNightOrder);

export const CHARACTERS_BY_ID: Record<string, Character> = Object.fromEntries(
  ALL_CHARACTERS.map((c) => [c.id, c])
);

export const TRAVELLERS: Character[] = ALL_CHARACTERS.filter((c) => c.team === 'traveller');
export const FABLED_CHARACTERS: Character[] = ALL_CHARACTERS.filter((c) => c.team === 'fabled');
export const LORIC_CHARACTERS: Character[] = ALL_CHARACTERS.filter((c) => c.team === 'loric');

export function resolveCharacter(
  id: string,
  customChars: Character[] = []
): Character | undefined {
  const normalized = normalizeCharacterId(id);
  const custom = customChars.find((c) => normalizeCharacterId(c.id) === normalized);
  if (custom) return custom;
  return CHARACTERS_BY_ID[normalized];
}

function saoBucket(ability: string): number {
  const text = ability.trim();
  if (/^You start knowing\b/i.test(text)) return 0;
  if (/^Each night(?![*])/i.test(text)) return 1;
  if (/^Each night\*/i.test(text)) return 2;
  if (/^Each day\b/i.test(text)) return 3;
  if (/^Once per game,\s*at night(?![*])/i.test(text)) return 4;
  if (/^Once per game,\s*at night\*/i.test(text)) return 5;
  if (/^Once per game,\s*during the day/i.test(text)) return 6;
  if (/^Once per game\b/i.test(text)) return 7;
  if (/^On your 1st night\b/i.test(text)) return 8;
  if (/^On your 1st day\b/i.test(text)) return 9;
  return 10;
}

/**
 * Official Standard Amy Order (SAO) within a team:
 * You start knowing -> Each night -> Each night* -> Each day ->
 * Once per game (night -> night* -> day -> other) -> On your 1st -> passive/triggered,
 * tie-broken by ability length ascending, then name ascending.
 */
export function sortCharactersSAO(chars: Character[]): Character[] {
  return [...chars].sort((a, b) => {
    const ba = saoBucket(a.ability);
    const bb = saoBucket(b.ability);
    if (ba !== bb) return ba - bb;
    if (a.ability.length !== b.ability.length) return a.ability.length - b.ability.length;
    return a.name.localeCompare(b.name);
  });
}

export function getCharactersByEditions(editions: Edition[]): Character[] {
  const set = new Set(editions);
  return ALL_CHARACTERS.filter(
    (c) => set.has(c.edition) && c.team !== 'traveller' && c.team !== 'fabled' && c.team !== 'loric'
  );
}

export function getActiveJinxes(characterIds: string[]): Jinx[] {
  const activeSet = new Set(characterIds.map(normalizeCharacterId));
  return JINXES.filter((j) => activeSet.has(j.id1) && activeSet.has(j.id2));
}

export { CURATED_SCRIPTS, FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, JINXES };
