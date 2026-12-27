import type { Character, Edition, ScriptDefinition, Team } from '../types/botc';
import { normalizeCharacterId } from '../types/botc';
import {
  CHARACTERS_BY_ID,
  getCharactersByEditions,
  resolveCharacter,
  sortCharactersSAO,
} from '../data/catalog';
import { secureShuffle } from './bagBuilder';

export interface ParsedScriptResult {
  script: ScriptDefinition;
  unknownIds: string[];
}

const VALID_TEAMS = new Set<Team>([
  'townsfolk',
  'outsider',
  'minion',
  'demon',
  'traveller',
  'fabled',
  'loric',
]);

function pushUnique(arr: string[], id: string): void {
  if (!arr.includes(id)) arr.push(id);
}

export function parseScriptJson(rawJson: string): ParsedScriptResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax. Please paste a valid BotC script JSON array.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Script JSON must be an array of character IDs or objects.');
  }

  let name = 'Imported Script';
  let description = 'Custom imported Blood on the Clocktower script.';
  let bootleggerRules: string[] | undefined;
  const characterIds: string[] = [];
  const fabledIds: string[] = [];
  const loricIds: string[] = [];
  const customCharacters: Character[] = [];
  const unknownIds: string[] = [];

  for (const entry of parsed) {
    if (typeof entry === 'string') {
      const normalized = normalizeCharacterId(entry);
      const known = CHARACTERS_BY_ID[normalized];
      if (!known) {
        unknownIds.push(entry);
        continue;
      }
      if (known.team === 'fabled') pushUnique(fabledIds, known.id);
      else if (known.team === 'loric') pushUnique(loricIds, known.id);
      else pushUnique(characterIds, known.id);
      continue;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      if (obj.id === '_meta') {
        if (typeof obj.name === 'string' && obj.name.trim()) name = obj.name.trim();
        if (typeof obj.author === 'string' && obj.author.trim()) {
          description = `Custom script by ${obj.author.trim()}.`;
        }
        if (Array.isArray(obj.bootlegger)) {
          const rules = obj.bootlegger
            .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
            .map((r) => r.trim());
          if (rules.length > 0) {
            bootleggerRules = rules;
            pushUnique(loricIds, 'bootlegger');
          }
        }
        continue;
      }

      if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
      const normalized = normalizeCharacterId(obj.id);
      const known = CHARACTERS_BY_ID[normalized];

      if (known && typeof obj.ability !== 'string') {
        if (known.team === 'fabled') pushUnique(fabledIds, known.id);
        else if (known.team === 'loric') pushUnique(loricIds, known.id);
        else pushUnique(characterIds, known.id);
        continue;
      }

      // Inline homebrew or custom-override character definition
      if (typeof obj.name === 'string' && typeof obj.ability === 'string') {
        const rawTeam = typeof obj.team === 'string' ? (obj.team.toLowerCase() as Team) : (known?.team ?? 'townsfolk');
        const team: Team = VALID_TEAMS.has(rawTeam) ? rawTeam : 'townsfolk';
        const baseReminders = Array.isArray(obj.reminders)
          ? obj.reminders.filter((r): r is string => typeof r === 'string')
          : [];
        const globalReminders = Array.isArray(obj.remindersGlobal)
          ? obj.remindersGlobal.filter((r): r is string => typeof r === 'string')
          : [];
        const mergedReminders = Array.from(new Set([...baseReminders, ...globalReminders]));

        const trimmedAbility = obj.ability.trim();
        const trimmedName = obj.name.trim();
        const knownReminders = known
          ? [...known.reminders, ...(known.remindersGlobal ?? [])]
          : [];
        const remindersMatchCatalog =
          mergedReminders.length === 0 ||
          (known !== undefined &&
            mergedReminders.length === knownReminders.length &&
            mergedReminders.every((r) => knownReminders.includes(r)));
        const isIdenticalToCatalog =
          known &&
          known.name === trimmedName &&
          known.team === team &&
          known.ability === trimmedAbility &&
          remindersMatchCatalog &&
          (typeof obj.firstNightReminder !== 'string' ||
            obj.firstNightReminder === known.firstNightReminder) &&
          (typeof obj.otherNightReminder !== 'string' ||
            obj.otherNightReminder === known.otherNightReminder);

        if (!isIdenticalToCatalog) {
          const custom: Character = {
            id: normalized,
            name: trimmedName,
            team,
            edition: 'custom',
            ability: trimmedAbility,
            firstNight:
              typeof obj.firstNight === 'number' ? obj.firstNight : (known?.firstNight ?? 0),
            firstNightReminder:
              typeof obj.firstNightReminder === 'string'
                ? obj.firstNightReminder
                : (known?.firstNightReminder ?? ''),
            otherNight:
              typeof obj.otherNight === 'number' ? obj.otherNight : (known?.otherNight ?? 0),
            otherNightReminder:
              typeof obj.otherNightReminder === 'string'
                ? obj.otherNightReminder
                : (known?.otherNightReminder ?? ''),
            reminders: mergedReminders.length > 0 ? mergedReminders : (known?.reminders ?? []),
            remindersGlobal: globalReminders.length > 0 ? globalReminders : undefined,
            setup: typeof obj.setup === 'boolean' ? obj.setup : Boolean(known?.setup),
          };
          const existingIdx = customCharacters.findIndex((c) => c.id === custom.id);
          if (existingIdx >= 0) customCharacters[existingIdx] = custom;
          else customCharacters.push(custom);
        }

        if (team === 'fabled') pushUnique(fabledIds, normalized);
        else if (team === 'loric') pushUnique(loricIds, normalized);
        else pushUnique(characterIds, normalized);
      } else if (known) {
        if (known.team === 'fabled') pushUnique(fabledIds, known.id);
        else if (known.team === 'loric') pushUnique(loricIds, known.id);
        else pushUnique(characterIds, known.id);
      } else {
        unknownIds.push(obj.id);
      }
    }
  }

  return {
    script: {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      description,
      editionTag: 'Custom Script',
      characterIds,
      fabledIds: fabledIds.length ? fabledIds : undefined,
      loricIds: loricIds.length ? loricIds : undefined,
      customCharacters: customCharacters.length ? customCharacters : undefined,
      bootleggerRules,
      isBuiltIn: false,
    },
    unknownIds,
  };
}

function serializeCustomCharacter(custom: Character): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: custom.id,
    name: custom.name,
    team: custom.team,
    ability: custom.ability,
    firstNight: custom.firstNight,
    firstNightReminder: custom.firstNightReminder,
    otherNight: custom.otherNight,
    otherNightReminder: custom.otherNightReminder,
    reminders: custom.reminders,
  };
  if (custom.remindersGlobal && custom.remindersGlobal.length > 0) {
    payload.remindersGlobal = custom.remindersGlobal;
  }
  if (custom.setup) payload.setup = true;
  return payload;
}

export function exportScriptJson(script: ScriptDefinition): string {
  const customChars = script.customCharacters ?? [];
  const customMap = new Map(customChars.map((c) => [normalizeCharacterId(c.id), c]));
  const meta: Record<string, unknown> = { id: '_meta', name: script.name };
  if (script.bootleggerRules && script.bootleggerRules.length > 0) {
    meta.bootlegger = script.bootleggerRules;
  }
  const output: unknown[] = [meta];

  // Sort playable roles by team then Standard Amy Order (SAO)
  const teamOrder: Team[] = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller'];
  const resolved = script.characterIds
    .map((id) => ({ id: normalizeCharacterId(id), ch: resolveCharacter(id, customChars) }));
  const sortedIds: string[] = [];
  for (const team of teamOrder) {
    const teamChars = resolved
      .filter((r) => r.ch?.team === team)
      .map((r) => r.ch!);
    for (const c of sortCharactersSAO(teamChars)) {
      pushUnique(sortedIds, c.id);
    }
  }
  for (const r of resolved) {
    if (!r.ch) pushUnique(sortedIds, r.id);
  }

  for (const normalized of sortedIds) {
    const custom = customMap.get(normalized);
    if (custom) output.push(serializeCustomCharacter(custom));
    else output.push(normalized);
  }

  for (const fid of script.fabledIds ?? []) {
    const normalized = normalizeCharacterId(fid);
    const custom = customMap.get(normalized);
    if (custom) output.push(serializeCustomCharacter(custom));
    else output.push(normalized);
  }
  for (const lid of script.loricIds ?? []) {
    const normalized = normalizeCharacterId(lid);
    const custom = customMap.get(normalized);
    if (custom) output.push(serializeCustomCharacter(custom));
    else output.push(normalized);
  }

  return JSON.stringify(output, null, 2);
}

export function rollRandom25Script(
  editions: Edition[],
  name = 'Random 25-Role Mix'
): ScriptDefinition {
  const usedEditions: Edition[] = editions.length ? editions : ['tb', 'bmr', 'snv', 'carousel'];
  const pool = getCharactersByEditions(usedEditions);
  const towns = secureShuffle(pool.filter((c) => c.team === 'townsfolk')).slice(0, 13);
  const outsiders = secureShuffle(pool.filter((c) => c.team === 'outsider')).slice(0, 4);
  const minions = secureShuffle(pool.filter((c) => c.team === 'minion')).slice(0, 4);
  const demons = secureShuffle(pool.filter((c) => c.team === 'demon')).slice(0, 4);

  // Auto-pair Huntsman <-> Damsel and Choirboy <-> King when both exist in the selected editions
  const poolById = new Map(pool.map((c) => [c.id, c]));
  const hasHuntsman = towns.some((c) => c.id === 'huntsman');
  const hasDamsel = outsiders.some((c) => c.id === 'damsel');
  if (hasHuntsman && !hasDamsel && poolById.has('damsel') && outsiders.length > 0) {
    outsiders[outsiders.length - 1] = poolById.get('damsel')!;
  }
  const hasChoirboy = towns.some((c) => c.id === 'choirboy');
  const hasKing = towns.some((c) => c.id === 'king');
  if (hasChoirboy && !hasKing && poolById.has('king') && towns.length >= 2) {
    const repIdx = towns.findIndex((c) => c.id !== 'choirboy' && c.id !== 'huntsman');
    if (repIdx >= 0) towns[repIdx] = poolById.get('king')!;
  }

  const orderedIds = [
    ...sortCharactersSAO(towns).map((c) => c.id),
    ...sortCharactersSAO(outsiders).map((c) => c.id),
    ...sortCharactersSAO(minions).map((c) => c.id),
    ...sortCharactersSAO(demons).map((c) => c.id),
  ];

  return {
    id: `rolled_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: `Balanced ${orderedIds.length}-role script rolled from ${usedEditions.join(', ').toUpperCase()}.`,
    editionTag: 'Generated Mix',
    characterIds: orderedIds,
    isBuiltIn: false,
  };
}
