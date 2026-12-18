import type {
  BagEntry,
  Character,
  DrawToken,
  Seat,
  SubstitutionConfig,
} from '../types/botc';
import { defaultAlignmentForTeam } from '../types/botc';
import { resolveCharacter } from '../data/catalog';
import { getBaseDistribution, isTeensyville } from './distribution';

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

export function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export interface AutoBagOptions {
  forceRoleIds?: string[];
}

export interface AutoBagResult {
  bag: BagEntry[];
  bluffs: string[];
  substitutions: SubstitutionConfig;
  appliedNotes: string[];
  hasLilMonsta: boolean;
}

export function pickDemonBluffs(
  scriptCharacterIds: string[],
  bag: BagEntry[],
  substitutions: SubstitutionConfig = {},
  customChars: Character[] = [],
  count = 3,
  allowDuplicates = false
): string[] {
  const inPlay = new Set(bag.filter((b) => b.count > 0).map((b) => b.characterId));
  if (substitutions.drunkPerceivedId) inPlay.add(substitutions.drunkPerceivedId);

  const candidates = scriptCharacterIds.filter((id) => {
    if (!allowDuplicates && inPlay.has(id)) return false;
    // Per BotC rules, Drunk is never shown as a Demon bluff (players never draw the Drunk token)
    if (id === 'drunk' || id === 'atheist') return false;
    const ch = resolveCharacter(id, customChars);
    return ch && (ch.team === 'townsfolk' || ch.team === 'outsider');
  });

  return secureShuffle(candidates).slice(0, count);
}

export function autoBuildBalancedBag(
  scriptCharacterIds: string[],
  playerCount: number,
  fabledIds: string[] = [],
  customChars: Character[] = [],
  options: AutoBagOptions = {}
): AutoBagResult {
  const clampedCount = Math.max(5, Math.min(15, Math.round(playerCount)));
  const dist = getBaseDistribution(clampedCount);
  const appliedNotes: string[] = [];

  const uniqueScript = Array.from(new Set(scriptCharacterIds));
  const poolByTeam = {
    townsfolk: [] as string[],
    outsider: [] as string[],
    minion: [] as string[],
    demon: [] as string[],
  };

  for (const id of uniqueScript) {
    const ch = resolveCharacter(id, customChars);
    if (!ch) continue;
    if (ch.team === 'townsfolk') poolByTeam.townsfolk.push(id);
    else if (ch.team === 'outsider') poolByTeam.outsider.push(id);
    else if (ch.team === 'minion') poolByTeam.minion.push(id);
    else if (ch.team === 'demon') poolByTeam.demon.push(id);
  }

  const forced = new Set((options.forceRoleIds ?? []).filter((id) => uniqueScript.includes(id)));

  // Radical template 1: Atheist (0 Evil)
  if (forced.has('atheist')) {
    const bag: BagEntry[] = [{ characterId: 'atheist', count: 1 }];
    const goodOutsiders = secureShuffle(poolByTeam.outsider).slice(0, Math.min(dist.outsider, poolByTeam.outsider.length));
    for (const id of goodOutsiders) bag.push({ characterId: id, count: 1 });
    const needT = clampedCount - bag.length;
    const towns = secureShuffle(poolByTeam.townsfolk.filter((id) => id !== 'atheist')).slice(0, needT);
    for (const id of towns) bag.push({ characterId: id, count: 1 });
    appliedNotes.push('Atheist: 0 Evil characters in bag.');
    const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
    return { bag, bluffs: [], substitutions, appliedNotes, hasLilMonsta: false };
  }

  // Choose Demon(s)
  let chosenDemons: string[] = [];
  const forcedDemons = Array.from(forced).filter((id) => poolByTeam.demon.includes(id));
  if (forcedDemons.length > 0) {
    chosenDemons = forcedDemons.slice(0, 1);
  } else if (poolByTeam.demon.length > 0) {
    chosenDemons = secureShuffle(poolByTeam.demon).slice(0, 1);
  }
  const demonId = chosenDemons[0];

  // Radical template 2: Legion (majority of bag is Legion copies, 0 Minions)
  if (demonId === 'legion') {
    const legionCount = Math.max(Math.ceil(clampedCount * 0.6), Math.floor(clampedCount / 2) + 1);
    const goodCount = clampedCount - legionCount;
    const bag: BagEntry[] = [{ characterId: 'legion', count: legionCount }];
    const goodPool = secureShuffle([
      ...poolByTeam.townsfolk.filter((id) => id !== 'atheist'),
      ...poolByTeam.outsider,
    ]);
    for (const id of goodPool.slice(0, goodCount)) {
      bag.push({ characterId: id, count: 1 });
    }
    appliedNotes.push(`Legion: ${legionCount} Legion copies and ${goodCount} Good players.`);
    const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
    const bluffs =
      isTeensyville(clampedCount) && !fabledIds.includes('toymaker')
        ? []
        : pickDemonBluffs(uniqueScript, bag, substitutions, customChars);
    return { bag, bluffs, substitutions, appliedNotes, hasLilMonsta: false };
  }

  // Determine target counts with radical/standard modifiers
  let targetDemons = dist.demon;
  let targetMinions = dist.minion;
  let targetOutsiders = dist.outsider;

  const forcedMinions = Array.from(forced).filter((id) => poolByTeam.minion.includes(id));

  // Radical template 3: Lil' Monsta (0 Demons in bag, +1 Minion)
  let skipDemonTokenInBag = false;
  if (demonId === 'lilmonsta') {
    skipDemonTokenInBag = true;
    targetDemons = 0;
    targetMinions += 1;
    appliedNotes.push("Lil' Monsta: 0 Demons in bag, +1 Minion.");
  }

  // Radical template 4: Kazali (0 Minions in bag)
  if (demonId === 'kazali') {
    targetMinions = 0;
    appliedNotes.push('Kazali: 0 Minions in bag (Kazali assigns Minions Night 1).');
  }

  // Radical template 5: Lord of Typhon (+1 Minion)
  if (demonId === 'lordoftyphon') {
    targetMinions += 1;
    appliedNotes.push('Lord of Typhon: +1 Minion; arrange Evil in a contiguous line.');
  }

  // Choose Minions
  const chosenMinions: string[] = [];
  for (const id of forcedMinions) {
    if (chosenMinions.length < targetMinions) chosenMinions.push(id);
  }
  const remainingMinions = secureShuffle(
    poolByTeam.minion.filter((id) => !chosenMinions.includes(id))
  );
  for (const id of remainingMinions) {
    if (chosenMinions.length >= targetMinions) break;
    chosenMinions.push(id);
  }

  // Radical template 6: Summoner (0 Demons in bag)
  if (chosenMinions.includes('summoner')) {
    skipDemonTokenInBag = true;
    targetDemons = 0;
    appliedNotes.push('Summoner: 0 Demons in bag (+1 Townsfolk).');
  }

  // Standard Outsider modifiers
  if (chosenMinions.includes('baron')) {
    targetOutsiders += 2;
    appliedNotes.push('Baron: +2 Outsiders, -2 Townsfolk.');
  }
  if (!skipDemonTokenInBag && demonId === 'fanggu') {
    targetOutsiders += 1;
    appliedNotes.push('Fang Gu: +1 Outsider, -1 Townsfolk.');
  }
  if (!skipDemonTokenInBag && demonId === 'vigormortis') {
    targetOutsiders = Math.max(0, targetOutsiders - 1);
    appliedNotes.push('Vigormortis: -1 Outsider, +1 Townsfolk.');
  }
  if (chosenMinions.includes('godfather')) {
    const delta = targetOutsiders > 0 && secureRandomInt(2) === 0 ? -1 : 1;
    targetOutsiders = Math.max(0, targetOutsiders + delta);
    appliedNotes.push(`Godfather: ${delta > 0 ? '+1' : '-1'} Outsider.`);
  }
  if (fabledIds.includes('sentinel') && targetOutsiders < poolByTeam.outsider.length) {
    appliedNotes.push('Sentinel active: Storyteller may adjust ±1 Outsider.');
  }

  const maxOutsiders = Math.min(
    poolByTeam.outsider.length,
    clampedCount - targetDemons - chosenMinions.length
  );
  targetOutsiders = Math.max(0, Math.min(targetOutsiders, maxOutsiders));

  const forcedOutsiders = Array.from(forced).filter((id) => poolByTeam.outsider.includes(id));
  const chosenOutsiders: string[] = [...forcedOutsiders.slice(0, targetOutsiders)];

  // Choose Townsfolk (respecting Huntsman -> Damsel, Choirboy -> King, Balloonist)
  let targetTownsfolk = Math.max(
    0,
    clampedCount - targetDemons - chosenMinions.length - targetOutsiders
  );

  // Exclude Atheist from normal random Townsfolk selection when Evil is in the bag
  const eligibleTownsfolkPool = poolByTeam.townsfolk.filter((id) => id !== 'atheist');

  const forcedTownsfolk = Array.from(forced).filter((id) => eligibleTownsfolkPool.includes(id));
  const chosenTownsfolk: string[] = [];
  for (const id of forcedTownsfolk) {
    if (chosenTownsfolk.length < targetTownsfolk) chosenTownsfolk.push(id);
  }
  for (const id of secureShuffle(eligibleTownsfolkPool.filter((x) => !chosenTownsfolk.includes(x)))) {
    if (chosenTownsfolk.length >= targetTownsfolk) break;
    chosenTownsfolk.push(id);
  }

  // Balloonist: +0 or +1 Outsider
  if (
    chosenTownsfolk.includes('balloonist') &&
    targetOutsiders < maxOutsiders &&
    chosenTownsfolk.length > 1 &&
    secureRandomInt(2) === 1
  ) {
    const dropIdx = chosenTownsfolk.findIndex((id) => id !== 'balloonist' && !forced.has(id));
    if (dropIdx >= 0) {
      chosenTownsfolk.splice(dropIdx, 1);
      targetOutsiders += 1;
      targetTownsfolk -= 1;
      appliedNotes.push('Balloonist: +1 Outsider, -1 Townsfolk.');
    }
  }

  // Paired character guarantees
  if (chosenTownsfolk.includes('huntsman') && poolByTeam.outsider.includes('damsel') && !chosenOutsiders.includes('damsel')) {
    if (targetOutsiders === 0 && chosenTownsfolk.length > 1) {
      const idx = chosenTownsfolk.findIndex((id) => id !== 'huntsman');
      if (idx >= 0) {
        chosenTownsfolk.splice(idx, 1);
        targetOutsiders += 1;
        targetTownsfolk -= 1;
      }
    }
    if (targetOutsiders > 0) {
      chosenOutsiders.unshift('damsel');
      appliedNotes.push('Huntsman: included Damsel.');
    }
  }

  if (chosenTownsfolk.includes('choirboy') && poolByTeam.townsfolk.includes('king') && !chosenTownsfolk.includes('king')) {
    const replaceIdx = chosenTownsfolk.findIndex((id) => id !== 'choirboy');
    if (replaceIdx >= 0) {
      chosenTownsfolk[replaceIdx] = 'king';
      appliedNotes.push('Choirboy: included King.');
    }
  }

  // Fill remaining outsiders
  for (const id of secureShuffle(poolByTeam.outsider.filter((x) => !chosenOutsiders.includes(x)))) {
    if (chosenOutsiders.length >= targetOutsiders) break;
    chosenOutsiders.push(id);
  }

  // Pope Loric: seed at least 1 duplicate good character in the bag
  const hasPope = fabledIds.includes('pope');
  if (hasPope && chosenTownsfolk.length >= 2) {
    const dupSource = chosenTownsfolk[0];
    chosenTownsfolk[chosenTownsfolk.length - 1] = dupSource;
    appliedNotes.push('Pope: duplicate good character in play (bluffs may also duplicate).');
  }

  const bag: BagEntry[] = [];
  const addId = (id: string) => {
    const existing = bag.find((e) => e.characterId === id);
    if (existing) existing.count += 1;
    else bag.push({ characterId: id, count: 1 });
  };

  for (const id of chosenTownsfolk) addId(id);
  for (const id of chosenOutsiders.slice(0, targetOutsiders)) addId(id);
  for (const id of chosenMinions) addId(id);
  if (!skipDemonTokenInBag && demonId) addId(demonId);

  // Top-up if script was tiny or lacked outsiders
  let currentTotal = bag.reduce((s, e) => s + e.count, 0);
  if (currentTotal < clampedCount) {
    const extras = secureShuffle(
      uniqueScript.filter(
        (id) =>
          id !== 'atheist' &&
          !bag.some((e) => e.characterId === id) &&
          resolveCharacter(id, customChars)?.team === 'townsfolk'
      )
    );
    for (const id of extras) {
      if (currentTotal >= clampedCount) break;
      addId(id);
      currentTotal += 1;
    }
  }

  const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
  const bluffs =
    isTeensyville(clampedCount) && !fabledIds.includes('toymaker')
      ? []
      : pickDemonBluffs(uniqueScript, bag, substitutions, customChars, 3, hasPope);

  return {
    bag,
    bluffs,
    substitutions,
    appliedNotes,
    hasLilMonsta: demonId === 'lilmonsta',
  };
}

function autoSubstitutions(
  bag: BagEntry[],
  scriptCharacterIds: string[],
  customChars: Character[]
): SubstitutionConfig {
  const subs: SubstitutionConfig = {};
  const inBag = new Set(bag.filter((b) => b.count > 0).map((b) => b.characterId));

  if (inBag.has('drunk')) {
    const unusedTownsfolk = secureShuffle(
      scriptCharacterIds.filter((id) => {
        if (inBag.has(id) || id === 'atheist') return false;
        return resolveCharacter(id, customChars)?.team === 'townsfolk';
      })
    );
    if (unusedTownsfolk[0]) subs.drunkPerceivedId = unusedTownsfolk[0];
  }

  if (inBag.has('lunatic')) {
    const demons = secureShuffle(
      scriptCharacterIds.filter((id) => resolveCharacter(id, customChars)?.team === 'demon')
    );
    const inBagDemon = bag.find((b) => resolveCharacter(b.characterId, customChars)?.team === 'demon')?.characterId;
    subs.lunaticPerceivedId = inBagDemon ?? demons[0];
  }

  return subs;
}

export function buildDrawDeck(
  bag: BagEntry[],
  substitutions: SubstitutionConfig,
  scriptCharacterIds: string[],
  customChars: Character[] = [],
  excludeIds: string[] = []
): { deck: DrawToken[]; hasMarionetteInBag: boolean; hasLordOfTyphon: boolean } {
  const tokens: DrawToken[] = [];
  let hasMarionetteInBag = false;
  let hasLordOfTyphon = false;
  const usedIds = new Set(bag.filter((b) => b.count > 0).map((b) => b.characterId));
  if (substitutions.drunkPerceivedId) usedIds.add(substitutions.drunkPerceivedId);
  for (const ex of excludeIds) usedIds.add(ex);

  for (const entry of bag) {
    if (entry.count <= 0) continue;
    const ch = resolveCharacter(entry.characterId, customChars);
    const team = ch?.team ?? 'townsfolk';

    for (let i = 0; i < entry.count; i++) {
      if (entry.characterId === 'lordoftyphon') {
        hasLordOfTyphon = true;
      }

      if (entry.characterId === 'marionette') {
        hasMarionetteInBag = true;
        // Mirror physical box: put an extra not-in-play Good token into the bag
        const extraGood = secureShuffle(
          scriptCharacterIds.filter((id) => {
            if (usedIds.has(id)) return false;
            const c = resolveCharacter(id, customChars);
            return (
              c &&
              (c.team === 'townsfolk' || c.team === 'outsider') &&
              id !== 'drunk' &&
              id !== 'lunatic' &&
              id !== 'atheist'
            );
          })
        )[0];
        const fallbackGood = extraGood ?? 'washerwoman';
        usedIds.add(fallbackGood);
        tokens.push({
          trueCharacterId: fallbackGood,
          shownCharacterId: fallbackGood,
          alignment: 'good',
        });
        continue;
      }

      if (entry.characterId === 'drunk') {
        const shown =
          substitutions.drunkPerceivedId ??
          scriptCharacterIds.find(
            (id) => !usedIds.has(id) && resolveCharacter(id, customChars)?.team === 'townsfolk'
          ) ??
          'washerwoman';
        usedIds.add(shown);
        tokens.push({
          trueCharacterId: 'drunk',
          shownCharacterId: shown,
          alignment: 'good',
        });
        continue;
      }

      if (entry.characterId === 'lunatic') {
        const shown =
          substitutions.lunaticPerceivedId ??
          scriptCharacterIds.find((id) => resolveCharacter(id, customChars)?.team === 'demon') ??
          'imp';
        tokens.push({
          trueCharacterId: 'lunatic',
          shownCharacterId: shown,
          alignment: 'good',
        });
        continue;
      }

      tokens.push({
        trueCharacterId: entry.characterId,
        shownCharacterId: entry.characterId,
        alignment: defaultAlignmentForTeam(team),
      });
    }
  }

  return {
    deck: secureShuffle(tokens),
    hasMarionetteInBag,
    hasLordOfTyphon,
  };
}

export interface PostDrawPrompt {
  type: 'marionette' | 'lordoftyphon' | 'bountyhunter';
  demonSeatIndex: number;
  eligibleNeighborIndices: number[];
  warning?: string;
}

export function detectPostDrawPrompts(
  seats: Seat[],
  hasMarionette: boolean,
  hasLordOfTyphon: boolean,
  customChars: Character[] = []
): PostDrawPrompt[] {
  const prompts: PostDrawPrompt[] = [];
  if (seats.length < 3) return prompts;

  const demonSeat = seats.find((s) => resolveCharacter(s.characterId, customChars)?.team === 'demon');
  const demonIdx = demonSeat?.index ?? -1;

  if (hasMarionette && !seats.some((s) => s.characterId === 'marionette')) {
    if (demonIdx === -1) {
      prompts.push({
        type: 'marionette',
        demonSeatIndex: -1,
        eligibleNeighborIndices: [],
        warning: 'No Demon is seated yet. Assign the Marionette manually once a Demon is placed.',
      });
    } else {
      const n = seats.length;
      const leftIdx = (demonIdx - 1 + n) % n;
      const rightIdx = (demonIdx + 1) % n;
      const neighbors = Array.from(new Set([leftIdx, rightIdx]));
      const eligible = neighbors.filter((idx) => {
        const s = seats[idx];
        const ch = resolveCharacter(s.characterId, customChars);
        return s.alignment === 'good' && ch && (ch.team === 'townsfolk' || ch.team === 'outsider');
      });

      prompts.push({
        type: 'marionette',
        demonSeatIndex: demonIdx,
        eligibleNeighborIndices: eligible,
        warning:
          eligible.length === 0
            ? 'Both of the Demon\'s neighbors drew Evil roles. Swap a neighbor seat or tap any seat in the Grimoire to assign the Marionette.'
            : undefined,
      });
    }
  }

  if (hasLordOfTyphon && demonIdx !== -1) {
    prompts.push({
      type: 'lordoftyphon',
      demonSeatIndex: demonIdx,
      eligibleNeighborIndices: [(demonIdx - 1 + seats.length) % seats.length, (demonIdx + 1) % seats.length],
    });
  }

  const hasBountyHunter = seats.some((s) => s.characterId === 'bountyhunter');
  const hasEvilTownsfolk = seats.some(
    (s) => s.alignment === 'evil' && resolveCharacter(s.characterId, customChars)?.team === 'townsfolk'
  );
  if (hasBountyHunter && !hasEvilTownsfolk) {
    const eligibleTownsfolk = seats
      .filter(
        (s) =>
          s.characterId !== 'bountyhunter' &&
          s.alignment === 'good' &&
          resolveCharacter(s.characterId, customChars)?.team === 'townsfolk'
      )
      .map((s) => s.index);
    prompts.push({
      type: 'bountyhunter',
      demonSeatIndex: -1,
      eligibleNeighborIndices: eligibleTownsfolk,
    });
  }

  return prompts;
}
