import type { Character, Edition, ScriptDefinition, Team } from '../types/botc';
import { normalizeCharacterId } from '../types/botc';
import { CHARACTERS_BY_ID, getCharactersByEditions } from '../data/catalog';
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
      if (known.team === 'fabled') fabledIds.push(known.id);
      else if (known.team === 'loric') loricIds.push(known.id);
      else if (!characterIds.includes(known.id)) characterIds.push(known.id);
      continue;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      if (obj.id === '_meta') {
        if (typeof obj.name === 'string' && obj.name.trim()) name = obj.name.trim();
        if (typeof obj.author === 'string' && obj.author.trim()) {
          description = `Custom script by ${obj.author.trim()}.`;
        }
        continue;
      }

      if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
      const normalized = normalizeCharacterId(obj.id);
      const known = CHARACTERS_BY_ID[normalized];

      if (known && typeof obj.ability !== 'string') {
        if (known.team === 'fabled') fabledIds.push(known.id);
        else if (known.team === 'loric') loricIds.push(known.id);
        else if (!characterIds.includes(known.id)) characterIds.push(known.id);
        continue;
      }

      // Inline homebrew character definition
      if (typeof obj.name === 'string' && typeof obj.ability === 'string') {
        const rawTeam = typeof obj.team === 'string' ? (obj.team.toLowerCase() as Team) : 'townsfolk';
        const team: Team = VALID_TEAMS.has(rawTeam) ? rawTeam : 'townsfolk';
        const custom: Character = {
          id: normalized,
          name: obj.name.trim(),
          team,
          edition: 'custom',
          ability: obj.ability.trim(),
          firstNight: typeof obj.firstNight === 'number' ? obj.firstNight : 0,
          firstNightReminder: typeof obj.firstNightReminder === 'string' ? obj.firstNightReminder : '',
          otherNight: typeof obj.otherNight === 'number' ? obj.otherNight : 0,
          otherNightReminder: typeof obj.otherNightReminder === 'string' ? obj.otherNightReminder : '',
          reminders: Array.isArray(obj.reminders)
            ? obj.reminders.filter((r): r is string => typeof r === 'string')
            : [],
          setup: Boolean(obj.setup),
        };
        customCharacters.push(custom);
        if (team === 'fabled') fabledIds.push(custom.id);
        else if (team === 'loric') loricIds.push(custom.id);
        else if (!characterIds.includes(custom.id)) characterIds.push(custom.id);
      } else if (known) {
        if (!characterIds.includes(known.id)) characterIds.push(known.id);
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
      isBuiltIn: false,
    },
    unknownIds,
  };
}

export function exportScriptJson(script: ScriptDefinition): string {
  const customMap = new Map((script.customCharacters ?? []).map((c) => [c.id, c]));
  const output: unknown[] = [{ id: '_meta', name: script.name }];

  for (const id of script.characterIds) {
    const normalized = normalizeCharacterId(id);
    const custom = customMap.get(normalized);
    if (custom) {
      output.push({
        id: custom.id,
        name: custom.name,
        team: custom.team,
        ability: custom.ability,
        firstNight: custom.firstNight,
        firstNightReminder: custom.firstNightReminder,
        otherNight: custom.otherNight,
        otherNightReminder: custom.otherNightReminder,
        reminders: custom.reminders,
      });
    } else {
      output.push(normalized);
    }
  }

  for (const fid of script.fabledIds ?? []) {
    output.push(normalizeCharacterId(fid));
  }
  for (const lid of script.loricIds ?? []) {
    output.push(normalizeCharacterId(lid));
  }

  return JSON.stringify(output, null, 2);
}

export function rollRandom25Script(
  editions: Edition[],
  name = 'Random 25-Role Mix'
): ScriptDefinition {
  const pool = getCharactersByEditions(editions.length ? editions : ['tb', 'bmr', 'snv', 'carousel']);
  const towns = secureShuffle(pool.filter((c) => c.team === 'townsfolk')).slice(0, 13);
  const outsiders = secureShuffle(pool.filter((c) => c.team === 'outsider')).slice(0, 4);
  const minions = secureShuffle(pool.filter((c) => c.team === 'minion')).slice(0, 4);
  const demons = secureShuffle(pool.filter((c) => c.team === 'demon')).slice(0, 4);

  return {
    id: `rolled_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: `Balanced 25-role script rolled from ${editions.join(', ').toUpperCase()}.`,
    editionTag: 'Generated Mix',
    characterIds: [
      ...towns.map((c) => c.id),
      ...outsiders.map((c) => c.id),
      ...minions.map((c) => c.id),
      ...demons.map((c) => c.id),
    ],
    isBuiltIn: false,
  };
}
