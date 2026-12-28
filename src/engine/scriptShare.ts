import type { ScriptDefinition } from '../types/botc';
import { normalizeCharacterId } from '../types/botc';
import {
  CURATED_SCRIPTS,
  FABLED_CHARACTERS,
  LORIC_CHARACTERS,
  resolveCharacter,
} from '../data/catalog';

export interface SharedScriptData {
  script: ScriptDefinition;
  fabledIds: string[];
  loricIds: string[];
}

const FABLED_ID_SET = new Set(FABLED_CHARACTERS.map((c) => c.id));
const LORIC_ID_SET = new Set(LORIC_CHARACTERS.map((c) => c.id));

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(encoded: string): string | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function splitModifiers(ids: string[]): { fabledIds: string[]; loricIds: string[] } {
  const fabledIds: string[] = [];
  const loricIds: string[] = [];
  for (const raw of ids) {
    const id = normalizeCharacterId(raw);
    if (FABLED_ID_SET.has(id) && !fabledIds.includes(id)) fabledIds.push(id);
    else if (LORIC_ID_SET.has(id) && !loricIds.includes(id)) loricIds.push(id);
  }
  return { fabledIds, loricIds };
}

/**
 * Builds a 100% spoiler-free share URL for players' phones (never includes seats, bluffs, or alignments).
 */
export function buildShareScriptUrl(
  script: ScriptDefinition,
  activeModifiers?: { fabledIds?: string[]; loricIds?: string[] },
  originOverride?: string
): string {
  const origin =
    originOverride ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://random-role.vercel.app');

  const modIds = [
    ...(activeModifiers?.fabledIds ?? []),
    ...(activeModifiers?.loricIds ?? []),
  ].filter(Boolean);

  const curated = CURATED_SCRIPTS.find((s) => s.id === script.id);
  const isUnmodifiedCurated =
    Boolean(curated) &&
    script.isBuiltIn !== false &&
    (!script.customCharacters || script.customCharacters.length === 0) &&
    (!script.bootleggerRules || script.bootleggerRules.length === 0);

  if (isUnmodifiedCurated && curated) {
    const modParam =
      modIds.length > 0 ? `&mod=${modIds.map((m) => encodeURIComponent(m)).join(',')}` : '';
    return `${origin}/?script=${encodeURIComponent(curated.id)}${modParam}`;
  }

  const payload: {
    n: string;
    c: string[];
    m?: string[];
    b?: string[];
  } = {
    n: script.name.slice(0, 80),
    c: script.characterIds,
  };
  if (modIds.length > 0) payload.m = modIds;
  if (script.bootleggerRules && script.bootleggerRules.length > 0) {
    payload.b = script.bootleggerRules.slice(0, 12);
  }

  const encoded = encodeBase64Url(JSON.stringify(payload));
  return `${origin}/?script=custom:${encoded}`;
}

export function parseShareScriptUrl(search: string): SharedScriptData | null {
  try {
    const params = new URLSearchParams(search);
    const rawScript = params.get('script');
    if (!rawScript) return null;

    if (!rawScript.startsWith('custom:')) {
      const curated = CURATED_SCRIPTS.find((s) => s.id === rawScript);
      if (!curated) return null;
      const rawMods = (params.get('mod') ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const { fabledIds, loricIds } = splitModifiers(rawMods);
      return { script: curated, fabledIds, loricIds };
    }

    const encoded = rawScript.slice('custom:'.length);
    if (!encoded || encoded.length > 8000) return null;
    const decoded = decodeBase64Url(encoded);
    if (!decoded) return null;

    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.c)) return null;

    const characterIds: string[] = [];
    for (const rawId of parsed.c) {
      if (typeof rawId !== 'string') continue;
      const norm = normalizeCharacterId(rawId);
      if (resolveCharacter(norm) && !characterIds.includes(norm)) {
        characterIds.push(norm);
      }
    }
    if (characterIds.length === 0) return null;

    const name =
      typeof parsed.n === 'string' && parsed.n.trim()
        ? parsed.n.trim().slice(0, 80)
        : 'Shared Custom Script';
    const bootleggerRules = Array.isArray(parsed.b)
      ? parsed.b.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : undefined;
    const modList = Array.isArray(parsed.m)
      ? parsed.m.filter((x): x is string => typeof x === 'string')
      : [];
    const { fabledIds, loricIds } = splitModifiers(modList);

    return {
      script: {
        id: `shared_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name,
        description: 'Shared player reference script.',
        editionTag: 'Custom',
        isBuiltIn: false,
        characterIds,
        bootleggerRules: bootleggerRules && bootleggerRules.length > 0 ? bootleggerRules : undefined,
      },
      fabledIds,
      loricIds,
    };
  } catch {
    return null;
  }
}
