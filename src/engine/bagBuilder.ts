import type {
  BagEntry,
  Character,
  DrawToken,
  Jinx,
  Seat,
  SubstitutionConfig,
} from '../types/botc';
import { defaultAlignmentForTeam } from '../types/botc';
import { JINXES, resolveCharacter } from '../data/catalog';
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

const MUTUAL_EXCLUSION_JINXES: Jinx[] = JINXES.filter((j) => {
  const lower = j.rule.toLowerCase();
  return (
    lower.includes('only 1 jinxed character can be in play') ||
    lower.includes('cannot both be in play at the start')
  );
});

function isMutuallyExclusive(a: string, b: string): boolean {
  if (a === b) return false;
  if ((a === 'lilmonsta' && b === 'summoner') || (a === 'summoner' && b === 'lilmonsta')) {
    return true;
  }
  return MUTUAL_EXCLUSION_JINXES.some(
    (j) => (j.id1 === a && j.id2 === b) || (j.id1 === b && j.id2 === a)
  );
}

function conflictsWithAny(candidateId: string, chosenIds: Iterable<string>): boolean {
  for (const id of chosenIds) {
    if (isMutuallyExclusive(candidateId, id)) return true;
  }
  return false;
}

export function findMutualExclusionConflicts(
  activeIds: string[],
  hasLilMonsta = false,
  customChars: Character[] = []
): Jinx[] {
  const set = new Set(activeIds);
  if (hasLilMonsta) set.add('lilmonsta');
  const conflicts = MUTUAL_EXCLUSION_JINXES.filter((j) => set.has(j.id1) && set.has(j.id2));
  if (set.has('lilmonsta') && set.has('summoner')) {
    conflicts.push({
      id1: 'lilmonsta',
      id2: 'summoner',
      rule: "Lil' Monsta and Summoner both set 0 Demons in the bag and conflict at setup.",
    });
  }
  if (set.has('atheist')) {
    const evilId = Array.from(set).find((id) => {
      const t = resolveCharacter(id, customChars)?.team;
      return t === 'minion' || t === 'demon';
    });
    if (evilId) {
      conflicts.push({
        id1: 'atheist',
        id2: evilId,
        rule: 'Atheist requires 0 Evil characters in the bag.',
      });
    }
  }
  return conflicts;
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

function applyPopeDuplicate(
  chosenTownsfolk: string[],
  forced: Set<string>,
  protectedIds: Set<string>,
  appliedNotes: string[]
): void {
  if (chosenTownsfolk.length < 2) return;
  const dupSource =
    chosenTownsfolk.find((id) => !protectedIds.has(id)) ?? chosenTownsfolk[0];
  let replaceIdx = -1;
  for (let i = chosenTownsfolk.length - 1; i >= 0; i--) {
    const id = chosenTownsfolk[i];
    if (id !== dupSource && !forced.has(id) && !protectedIds.has(id)) {
      replaceIdx = i;
      break;
    }
  }
  if (replaceIdx === -1) {
    for (let i = chosenTownsfolk.length - 1; i >= 0; i--) {
      if (chosenTownsfolk[i] !== dupSource && !protectedIds.has(chosenTownsfolk[i])) {
        replaceIdx = i;
        break;
      }
    }
  }
  if (replaceIdx >= 0) {
    chosenTownsfolk[replaceIdx] = dupSource;
    appliedNotes.push('Pope: duplicate good character in play (bluffs may also duplicate).');
  }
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
  const hasPope = fabledIds.includes('pope');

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
    const chosenTownsfolk: string[] = ['atheist'];
    const chosenOutsiders: string[] = [];

    for (const id of forced) {
      if (id === 'atheist') continue;
      if (poolByTeam.townsfolk.includes(id) && chosenTownsfolk.length < clampedCount) {
        chosenTownsfolk.push(id);
      } else if (poolByTeam.outsider.includes(id) && chosenOutsiders.length < clampedCount - chosenTownsfolk.length) {
        chosenOutsiders.push(id);
      }
    }

    const desiredOutsiders = Math.max(
      chosenOutsiders.length,
      Math.min(dist.outsider, poolByTeam.outsider.length, clampedCount - chosenTownsfolk.length)
    );
    for (const id of secureShuffle(poolByTeam.outsider.filter((x) => !chosenOutsiders.includes(x)))) {
      if (chosenOutsiders.length >= desiredOutsiders) break;
      chosenOutsiders.push(id);
    }

    const needT = Math.max(0, clampedCount - chosenOutsiders.length - chosenTownsfolk.length);
    for (const id of secureShuffle(poolByTeam.townsfolk.filter((x) => !chosenTownsfolk.includes(x)))) {
      if (chosenTownsfolk.length >= chosenTownsfolk.length + needT) break;
      if (chosenTownsfolk.length + chosenOutsiders.length >= clampedCount) break;
      chosenTownsfolk.push(id);
    }

    // Paired roles in Atheist
    if (
      chosenTownsfolk.includes('huntsman') &&
      poolByTeam.outsider.includes('damsel') &&
      !chosenOutsiders.includes('damsel')
    ) {
      if (chosenOutsiders.length > 0) {
        const rep = chosenOutsiders.findIndex((x) => !forced.has(x));
        if (rep >= 0) chosenOutsiders[rep] = 'damsel';
      } else if (chosenTownsfolk.length > 2) {
        const drop = chosenTownsfolk.findIndex((x) => x !== 'atheist' && x !== 'huntsman' && !forced.has(x));
        if (drop >= 0) {
          chosenTownsfolk.splice(drop, 1);
          chosenOutsiders.push('damsel');
        }
      }
    }
    if (
      chosenTownsfolk.includes('choirboy') &&
      poolByTeam.townsfolk.includes('king') &&
      !chosenTownsfolk.includes('king')
    ) {
      const rep = chosenTownsfolk.findIndex(
        (x) => x !== 'atheist' && x !== 'choirboy' && x !== 'huntsman' && !forced.has(x)
      );
      if (rep >= 0) chosenTownsfolk[rep] = 'king';
    }

    // Top-up from remaining outsiders if townsfolk pool was tiny
    for (const id of secureShuffle(poolByTeam.outsider.filter((x) => !chosenOutsiders.includes(x)))) {
      if (chosenTownsfolk.length + chosenOutsiders.length >= clampedCount) break;
      chosenOutsiders.push(id);
    }

    if (hasPope) {
      const protectedIds = new Set(['atheist', 'huntsman', 'choirboy', 'king']);
      applyPopeDuplicate(chosenTownsfolk, forced, protectedIds, appliedNotes);
    }

    const bag: BagEntry[] = [];
    const addId = (id: string) => {
      const existing = bag.find((e) => e.characterId === id);
      if (existing) existing.count += 1;
      else bag.push({ characterId: id, count: 1 });
    };
    for (const id of chosenTownsfolk) addId(id);
    for (const id of chosenOutsiders) addId(id);

    appliedNotes.push('Atheist: 0 Evil characters in bag.');
    const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
    return { bag, bluffs: [], substitutions, appliedNotes, hasLilMonsta: false };
  }

  // Choose Demon(s), preferring Demons that don't conflict with forced roles
  // (also avoid 0-Minion Demons when Minions are explicitly forced, if another Demon exists)
  const forcedMinionsEarly = Array.from(forced).filter((id) => poolByTeam.minion.includes(id));
  const zeroMinionDemons = new Set(['legion', 'kazali', 'lordoftyphon']);
  let chosenDemons: string[] = [];
  const forcedDemons = Array.from(forced).filter((id) => poolByTeam.demon.includes(id));
  if (forcedDemons.length > 0) {
    chosenDemons = forcedDemons.slice(0, 1);
  } else if (poolByTeam.demon.length > 0) {
    let demonPool = poolByTeam.demon.filter((d) => !conflictsWithAny(d, forced));
    if (forcedMinionsEarly.length > 0) {
      const withMinions = demonPool.filter((d) => !zeroMinionDemons.has(d));
      if (withMinions.length > 0) demonPool = withMinions;
    }
    if (demonPool.length === 0) demonPool = poolByTeam.demon;
    chosenDemons = secureShuffle(demonPool).slice(0, 1);
  }
  const demonId = chosenDemons[0];

  // Radical template 2: Legion (majority of bag is Legion copies, 0 Minions)
  if (demonId === 'legion') {
    let legionCount = Math.max(Math.ceil(clampedCount * 0.6), Math.floor(clampedCount / 2) + 1);
    const goodCount = clampedCount - legionCount;
    const chosenGood: string[] = [];

    for (const id of forced) {
      if (id === 'atheist') continue;
      if (
        (poolByTeam.townsfolk.includes(id) || poolByTeam.outsider.includes(id)) &&
        chosenGood.length < goodCount
      ) {
        chosenGood.push(id);
      }
    }

    const goodCandidates = secureShuffle([
      ...poolByTeam.townsfolk.filter((id) => id !== 'atheist' && !chosenGood.includes(id)),
      ...poolByTeam.outsider.filter((id) => !chosenGood.includes(id)),
    ]).filter((id) => !conflictsWithAny(id, ['legion', ...chosenGood]));

    for (const id of goodCandidates) {
      if (chosenGood.length >= goodCount) break;
      chosenGood.push(id);
    }

    // Paired roles in Legion if space permits
    if (
      chosenGood.includes('huntsman') &&
      poolByTeam.outsider.includes('damsel') &&
      !chosenGood.includes('damsel') &&
      chosenGood.length >= 2
    ) {
      const rep = chosenGood.findIndex((id) => id !== 'huntsman' && !forced.has(id));
      if (rep >= 0) chosenGood[rep] = 'damsel';
    }
    if (
      chosenGood.includes('choirboy') &&
      poolByTeam.townsfolk.includes('king') &&
      !chosenGood.includes('king') &&
      chosenGood.length >= 2
    ) {
      const rep = chosenGood.findIndex((id) => id !== 'choirboy' && id !== 'huntsman' && id !== 'damsel' && !forced.has(id));
      if (rep >= 0) chosenGood[rep] = 'king';
    }

    if (hasPope && chosenGood.length >= 2) {
      const protectedIds = new Set(['huntsman', 'damsel', 'choirboy', 'king']);
      applyPopeDuplicate(chosenGood, forced, protectedIds, appliedNotes);
    }

    // If script didn't have enough Good roles, top up with additional Legion copies
    if (chosenGood.length < goodCount) {
      legionCount += goodCount - chosenGood.length;
    }

    const bag: BagEntry[] = [{ characterId: 'legion', count: legionCount }];
    for (const id of chosenGood) {
      const existing = bag.find((e) => e.characterId === id);
      if (existing) existing.count += 1;
      else bag.push({ characterId: id, count: 1 });
    }
    appliedNotes.push(`Legion: ${legionCount} Legion copies and ${chosenGood.length} Good players.`);
    const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
    const bluffs =
      isTeensyville(clampedCount) && !fabledIds.includes('toymaker')
        ? []
        : pickDemonBluffs(uniqueScript, bag, substitutions, customChars, 3, hasPope);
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

  // Radical template 5: Lord of Typhon (0 Minions in bag; ST converts base Minions + 1 neighbors Night 1)
  if (demonId === 'lordoftyphon') {
    targetMinions = 0;
    appliedNotes.push(
      `Lord of Typhon: 0 Minions in bag (Storyteller turns ${dist.minion + 1} neighbors into Minions in a contiguous line on Night 1).`
    );
  }

  const activeSetForConflicts = new Set<string>();
  if (demonId) activeSetForConflicts.add(demonId);
  for (const id of forced) activeSetForConflicts.add(id);

  // Choose Minions (respecting mutual-exclusion jinxes and Lil' Monsta vs Summoner)
  const chosenMinions: string[] = [];
  for (const id of forcedMinions) {
    if (chosenMinions.length < targetMinions) {
      if (demonId === 'lilmonsta' && id === 'summoner') continue;
      chosenMinions.push(id);
      activeSetForConflicts.add(id);
    }
  }
  const remainingMinions = secureShuffle(
    poolByTeam.minion.filter((id) => !chosenMinions.includes(id))
  );
  for (const id of remainingMinions) {
    if (chosenMinions.length >= targetMinions) break;
    if (conflictsWithAny(id, activeSetForConflicts)) continue;
    chosenMinions.push(id);
    activeSetForConflicts.add(id);
  }

  // Radical template 6: Summoner (0 Demons in bag)
  const hasSummoner = chosenMinions.includes('summoner');
  if (hasSummoner) {
    skipDemonTokenInBag = true;
    targetDemons = 0;
    appliedNotes.push('Summoner: 0 Demons in bag (+1 Townsfolk).');
  }

  const hasXaan = chosenMinions.includes('xaan');
  const forcedOutsiders = Array.from(forced).filter((id) => poolByTeam.outsider.includes(id));

  // Standard Outsider modifiers (Xaan overrides earlier Outsider deltas cleanly)
  if (hasXaan) {
    const xaanMax = Math.min(
      3,
      poolByTeam.outsider.length,
      clampedCount - targetDemons - chosenMinions.length
    );
    const minNeeded = Math.max(
      xaanMax >= 1 ? 1 : 0,
      forcedOutsiders.length,
      forced.has('huntsman') && poolByTeam.outsider.includes('damsel') ? 1 : 0
    );
    const xaanMin = Math.min(minNeeded, xaanMax);
    const xCount = xaanMin + secureRandomInt(Math.max(1, xaanMax - xaanMin + 1));
    targetOutsiders = xCount;
    appliedNotes.push(`Xaan: ${xCount} Outsider${xCount === 1 ? '' : 's'} in play (all Townsfolk poisoned on Night ${xCount}).`);
  } else {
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
  }
  if (fabledIds.includes('sentinel') && targetOutsiders < poolByTeam.outsider.length) {
    appliedNotes.push('Sentinel active: Storyteller may adjust ±1 Outsider.');
  }

  const maxOutsiders = Math.min(
    poolByTeam.outsider.length,
    clampedCount - targetDemons - chosenMinions.length
  );
  // Ensure explicitly forced Outsiders fit when script capacity permits
  if (!hasXaan && forcedOutsiders.length > targetOutsiders) {
    targetOutsiders = Math.min(maxOutsiders, forcedOutsiders.length);
  }
  targetOutsiders = Math.max(0, Math.min(targetOutsiders, maxOutsiders));

  const chosenOutsiders: string[] = [...forcedOutsiders.slice(0, targetOutsiders)];
  for (const id of chosenOutsiders) activeSetForConflicts.add(id);

  // Choose Townsfolk (respecting Huntsman -> Damsel, Choirboy -> King, Balloonist, mutual exclusions)
  let targetTownsfolk = Math.max(
    0,
    clampedCount - targetDemons - chosenMinions.length - targetOutsiders
  );

  // Exclude Atheist from normal random Townsfolk selection when Evil is in the bag;
  // also avoid random Choirboy if only 1 Townsfolk slot exists (no room for King)
  const eligibleTownsfolkPool = poolByTeam.townsfolk.filter(
    (id) =>
      id !== 'atheist' &&
      !(id === 'choirboy' && targetTownsfolk < 2 && !forced.has('choirboy'))
  );

  const forcedTownsfolk = Array.from(forced).filter((id) => eligibleTownsfolkPool.includes(id));
  const chosenTownsfolk: string[] = [];
  for (const id of forcedTownsfolk) {
    if (chosenTownsfolk.length < targetTownsfolk) {
      chosenTownsfolk.push(id);
      activeSetForConflicts.add(id);
    }
  }
  for (const id of secureShuffle(eligibleTownsfolkPool.filter((x) => !chosenTownsfolk.includes(x)))) {
    if (chosenTownsfolk.length >= targetTownsfolk) break;
    if (conflictsWithAny(id, activeSetForConflicts)) continue;
    chosenTownsfolk.push(id);
    activeSetForConflicts.add(id);
  }

  // Balloonist: +0 or +1 Outsider (skip when Xaan fixes Outsider count to X)
  const protectedTownsfolk = new Set(['balloonist', 'huntsman', 'choirboy', 'king']);
  if (
    !hasXaan &&
    chosenTownsfolk.includes('balloonist') &&
    targetOutsiders < maxOutsiders &&
    chosenTownsfolk.length > 1 &&
    secureRandomInt(2) === 1
  ) {
    const dropIdx = chosenTownsfolk.findIndex(
      (id) => !protectedTownsfolk.has(id) && !forced.has(id)
    );
    if (dropIdx >= 0) {
      chosenTownsfolk.splice(dropIdx, 1);
      targetOutsiders += 1;
      targetTownsfolk -= 1;
      appliedNotes.push('Balloonist: +1 Outsider, -1 Townsfolk.');
    }
  }

  // Paired character guarantees
  if (
    chosenTownsfolk.includes('huntsman') &&
    poolByTeam.outsider.includes('damsel') &&
    !chosenOutsiders.includes('damsel')
  ) {
    const needsExtraOutsiderSlot =
      targetOutsiders === 0 ||
      (chosenOutsiders.length >= targetOutsiders &&
        chosenOutsiders.every((id) => forced.has(id)) &&
        targetOutsiders < maxOutsiders);
    if (needsExtraOutsiderSlot && chosenTownsfolk.length > 1) {
      const idx =
        chosenTownsfolk.findIndex((id) => !protectedTownsfolk.has(id) && !forced.has(id)) >= 0
          ? chosenTownsfolk.findIndex((id) => !protectedTownsfolk.has(id) && !forced.has(id))
          : chosenTownsfolk.findIndex((id) => id !== 'huntsman' && !forced.has(id));
      if (idx >= 0) {
        chosenTownsfolk.splice(idx, 1);
        targetOutsiders += 1;
        targetTownsfolk -= 1;
        if (hasXaan) {
          const xIdx = appliedNotes.findIndex((n) => n.startsWith('Xaan:'));
          if (xIdx >= 0) {
            appliedNotes[xIdx] = `Xaan: ${targetOutsiders} Outsider${targetOutsiders === 1 ? '' : 's'} in play (all Townsfolk poisoned on Night ${targetOutsiders}).`;
          }
        }
      }
    }
    if (targetOutsiders > 0) {
      let placedDamsel = false;
      if (chosenOutsiders.length >= targetOutsiders) {
        const rep = chosenOutsiders.findIndex((id) => !forced.has(id));
        if (rep >= 0) {
          chosenOutsiders[rep] = 'damsel';
          placedDamsel = true;
        }
      } else {
        chosenOutsiders.unshift('damsel');
        placedDamsel = true;
      }
      if (placedDamsel) {
        activeSetForConflicts.add('damsel');
        appliedNotes.push('Huntsman: included Damsel.');
      }
    }
  }

  if (
    chosenTownsfolk.includes('choirboy') &&
    poolByTeam.townsfolk.includes('king') &&
    !chosenTownsfolk.includes('king')
  ) {
    let replaceIdx = chosenTownsfolk.findIndex(
      (id) => !protectedTownsfolk.has(id) && !forced.has(id)
    );
    if (replaceIdx === -1) {
      replaceIdx = chosenTownsfolk.findIndex(
        (id) => id !== 'choirboy' && id !== 'huntsman' && !forced.has(id)
      );
    }
    if (replaceIdx >= 0) {
      chosenTownsfolk[replaceIdx] = 'king';
      activeSetForConflicts.add('king');
      appliedNotes.push('Choirboy: included King.');
    } else if (!forced.has('choirboy')) {
      // No safe slot for King (e.g., Huntsman occupies the only other Townsfolk slot): swap Choirboy out
      const cbIdx = chosenTownsfolk.indexOf('choirboy');
      const alt = secureShuffle(
        eligibleTownsfolkPool.filter(
          (id) =>
            !chosenTownsfolk.includes(id) &&
            id !== 'choirboy' &&
            id !== 'huntsman' &&
            !conflictsWithAny(id, activeSetForConflicts)
        )
      )[0];
      if (cbIdx >= 0 && alt) {
        chosenTownsfolk[cbIdx] = alt;
        activeSetForConflicts.add(alt);
      }
    }
  }

  // Fill remaining outsiders (respecting mutual-exclusion jinxes)
  for (const id of secureShuffle(poolByTeam.outsider.filter((x) => !chosenOutsiders.includes(x)))) {
    if (chosenOutsiders.length >= targetOutsiders) break;
    if (conflictsWithAny(id, activeSetForConflicts)) continue;
    chosenOutsiders.push(id);
    activeSetForConflicts.add(id);
  }
  // If mutual exclusions left fewer outsiders than targetOutsiders, rebalance remaining slots to Townsfolk
  if (chosenOutsiders.length < targetOutsiders) {
    const deficit = targetOutsiders - chosenOutsiders.length;
    targetOutsiders = chosenOutsiders.length;
    targetTownsfolk += deficit;
    for (const id of secureShuffle(eligibleTownsfolkPool.filter((x) => !chosenTownsfolk.includes(x)))) {
      if (chosenTownsfolk.length >= targetTownsfolk) break;
      if (conflictsWithAny(id, activeSetForConflicts)) continue;
      chosenTownsfolk.push(id);
      activeSetForConflicts.add(id);
    }
  }

  // Hermit: -0 or -1 Outsider (never drop Damsel when Huntsman is in play, and never drop forced roles)
  const damselRequired = chosenTownsfolk.includes('huntsman');
  if (
    chosenOutsiders.includes('hermit') &&
    chosenOutsiders.length > 1 &&
    !hasXaan &&
    secureRandomInt(2) === 1
  ) {
    const dropIdx = chosenOutsiders.findIndex(
      (id) => id !== 'hermit' && !(damselRequired && id === 'damsel') && !forced.has(id)
    );
    const spareTown = secureShuffle(
      eligibleTownsfolkPool.filter(
        (id) => !chosenTownsfolk.includes(id) && !conflictsWithAny(id, activeSetForConflicts)
      )
    )[0];
    if (dropIdx >= 0 && spareTown) {
      chosenOutsiders.splice(dropIdx, 1);
      targetOutsiders -= 1;
      chosenTownsfolk.push(spareTown);
      activeSetForConflicts.add(spareTown);
      appliedNotes.push('Hermit: -1 Outsider, +1 Townsfolk.');
    }
  }

  // Village Idiot: optional +0 to +2 extra copies (1 extra is Drunk)
  if (chosenTownsfolk.includes('villageidiot')) {
    const replaceableIndices = chosenTownsfolk
      .map((id, idx) => ({ id, idx }))
      .filter(
        ({ id }) =>
          id !== 'villageidiot' &&
          !protectedTownsfolk.has(id) &&
          !forced.has(id)
      )
      .map(({ idx }) => idx);
    const maxExtra = Math.min(2, replaceableIndices.length);
    const extraCopies = maxExtra > 0 ? secureRandomInt(maxExtra + 1) : 0;
    for (let k = 0; k < extraCopies; k++) {
      chosenTownsfolk[replaceableIndices[k]] = 'villageidiot';
    }
    if (extraCopies > 0) {
      appliedNotes.push(
        `Village Idiot: ${1 + extraCopies} copies in play (1 extra copy is Drunk).`
      );
    }
  }

  // Pope Loric: seed at least 1 duplicate good character in the bag
  if (hasPope) {
    applyPopeDuplicate(chosenTownsfolk, forced, protectedTownsfolk, appliedNotes);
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

  // Top-up if script was tiny or lacked enough Townsfolk (e.g. Kazali / Lord of Typhon removing Minions)
  let currentTotal = bag.reduce((s, e) => s + e.count, 0);
  if (currentTotal < clampedCount) {
    const extraTownsfolk = secureShuffle(
      uniqueScript.filter(
        (id) =>
          id !== 'atheist' &&
          !bag.some((e) => e.characterId === id) &&
          !conflictsWithAny(id, activeSetForConflicts) &&
          resolveCharacter(id, customChars)?.team === 'townsfolk'
      )
    );
    const extraOutsiders = secureShuffle(
      uniqueScript.filter(
        (id) =>
          !bag.some((e) => e.characterId === id) &&
          !conflictsWithAny(id, activeSetForConflicts) &&
          resolveCharacter(id, customChars)?.team === 'outsider'
      )
    );
    for (const id of [...extraTownsfolk, ...extraOutsiders]) {
      if (currentTotal >= clampedCount) break;
      addId(id);
      activeSetForConflicts.add(id);
      currentTotal += 1;
    }
  }

  const substitutions = autoSubstitutions(bag, uniqueScript, customChars);
  // Summoner always gets 3 bluffs even at 5–6 players!
  const bluffs =
    isTeensyville(clampedCount) && !fabledIds.includes('toymaker') && !hasSummoner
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
    const unusedTownsfolk = scriptCharacterIds.filter((id) => {
      if (inBag.has(id) || id === 'atheist') return false;
      return resolveCharacter(id, customChars)?.team === 'townsfolk';
    });
    const preferred = unusedTownsfolk.filter(
      (id) =>
        !(id === 'huntsman' && !inBag.has('damsel')) &&
        !(id === 'choirboy' && !inBag.has('king'))
    );
    const chosen = secureShuffle(preferred.length > 0 ? preferred : unusedTownsfolk)[0];
    if (chosen) subs.drunkPerceivedId = chosen;
  }

  if (inBag.has('lunatic')) {
    const demons = secureShuffle(
      scriptCharacterIds.filter(
        (id) => id !== 'lilmonsta' && resolveCharacter(id, customChars)?.team === 'demon'
      )
    );
    const inBagDemon = bag.find(
      (b) =>
        b.count > 0 &&
        b.characterId !== 'lilmonsta' &&
        resolveCharacter(b.characterId, customChars)?.team === 'demon'
    )?.characterId;
    subs.lunaticPerceivedId = inBagDemon ?? demons[0];
  }

  return subs;
}

export function buildDrawDeck(
  bag: BagEntry[],
  substitutions: SubstitutionConfig,
  scriptCharacterIds: string[],
  customChars: Character[] = [],
  excludeIds: string[] = [],
  allowDuplicates = false
): { deck: DrawToken[]; hasMarionetteInBag: boolean; hasLordOfTyphon: boolean } {
  const tokens: DrawToken[] = [];
  let hasMarionetteInBag = false;
  let hasLordOfTyphon = false;
  const inBagIds = new Set(bag.filter((b) => b.count > 0).map((b) => b.characterId));
  const usedIds = new Set(inBagIds);
  const deckShownIds = new Set(inBagIds);
  if (substitutions.drunkPerceivedId) usedIds.add(substitutions.drunkPerceivedId);
  for (const ex of excludeIds) usedIds.add(ex);

  let usedConfiguredDrunkPerceived = false;

  for (const entry of bag) {
    if (entry.count <= 0) continue;
    // Lil' Monsta is never dealt as a player draw token
    if (entry.characterId === 'lilmonsta') continue;

    const ch = resolveCharacter(entry.characterId, customChars);
    const team = ch?.team ?? 'townsfolk';

    for (let i = 0; i < entry.count; i++) {
      if (entry.characterId === 'lordoftyphon') {
        hasLordOfTyphon = true;
      }

      if (entry.characterId === 'marionette') {
        hasMarionetteInBag = true;
        // Mirror physical box: put an extra not-in-play Good token (preferring Townsfolk that don't require missing setup pairs)
        const isSafeTownsfolk = (id: string) =>
          id !== 'atheist' &&
          resolveCharacter(id, customChars)?.team === 'townsfolk' &&
          !(id === 'huntsman' && !inBagIds.has('damsel')) &&
          !(id === 'choirboy' && !inBagIds.has('king'));
        const isEligibleTownsfolk = (id: string) =>
          id !== 'atheist' && resolveCharacter(id, customChars)?.team === 'townsfolk';
        const isEligibleGood = (id: string) => {
          const c = resolveCharacter(id, customChars);
          return (
            c &&
            (c.team === 'townsfolk' || c.team === 'outsider') &&
            id !== 'drunk' &&
            id !== 'lunatic' &&
            id !== 'atheist'
          );
        };
        const extraGood =
          secureShuffle(scriptCharacterIds.filter((id) => !usedIds.has(id) && isSafeTownsfolk(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => !usedIds.has(id) && isEligibleTownsfolk(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => !usedIds.has(id) && isEligibleGood(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => !deckShownIds.has(id) && isSafeTownsfolk(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => !deckShownIds.has(id) && isEligibleTownsfolk(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => !deckShownIds.has(id) && isEligibleGood(id)))[0] ??
          secureShuffle(scriptCharacterIds.filter((id) => isEligibleGood(id)))[0] ??
          'washerwoman';
        usedIds.add(extraGood);
        deckShownIds.add(extraGood);
        tokens.push({
          trueCharacterId: extraGood,
          shownCharacterId: extraGood,
          alignment: 'good',
        });
        continue;
      }

      if (entry.characterId === 'drunk') {
        const isEligibleTownsfolk = (id: string) =>
          id !== 'atheist' && resolveCharacter(id, customChars)?.team === 'townsfolk';
        let shown: string | undefined;
        if (
          !usedConfiguredDrunkPerceived &&
          substitutions.drunkPerceivedId &&
          substitutions.drunkPerceivedId !== 'atheist' &&
          (allowDuplicates || !deckShownIds.has(substitutions.drunkPerceivedId))
        ) {
          shown = substitutions.drunkPerceivedId;
          usedConfiguredDrunkPerceived = true;
        }
        if (!shown) {
          const isSafeTownsfolk = (id: string) =>
            isEligibleTownsfolk(id) &&
            !(id === 'huntsman' && !inBagIds.has('damsel')) &&
            !(id === 'choirboy' && !inBagIds.has('king'));
          shown =
            secureShuffle(
              scriptCharacterIds.filter((id) => !usedIds.has(id) && isSafeTownsfolk(id))
            )[0] ??
            secureShuffle(
              scriptCharacterIds.filter((id) => !usedIds.has(id) && isEligibleTownsfolk(id))
            )[0] ??
            secureShuffle(
              scriptCharacterIds.filter((id) => !deckShownIds.has(id) && isSafeTownsfolk(id))
            )[0] ??
            secureShuffle(
              scriptCharacterIds.filter((id) => !deckShownIds.has(id) && isEligibleTownsfolk(id))
            )[0] ??
            secureShuffle(scriptCharacterIds.filter((id) => isEligibleTownsfolk(id)))[0] ??
            'washerwoman';
        }
        usedIds.add(shown);
        deckShownIds.add(shown);
        tokens.push({
          trueCharacterId: 'drunk',
          shownCharacterId: shown,
          alignment: 'good',
        });
        continue;
      }

      if (entry.characterId === 'lunatic') {
        const configuredDemon =
          substitutions.lunaticPerceivedId && substitutions.lunaticPerceivedId !== 'lilmonsta'
            ? substitutions.lunaticPerceivedId
            : undefined;
        const shown =
          configuredDemon ??
          scriptCharacterIds.find(
            (id) => id !== 'lilmonsta' && resolveCharacter(id, customChars)?.team === 'demon'
          ) ??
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

export function findNoDashiiTownsfolkNeighbors(
  seats: Seat[],
  customChars: Character[] = []
): { noDashiiSeatIndex: number; poisonedSeatIndices: number[] } | null {
  const n = seats.length;
  if (n < 2) return null;
  const isDroisoned = (s: Seat) => {
    const baristaSober = s.reminders.some((r) => {
      const l = r.label.toLowerCase();
      return l.includes('sober') && l.includes('healthy');
    });
    if (baristaSober) return false;
    return s.reminders.some((r) => {
      const l = r.label.toLowerCase();
      if (l === 'is the drunk' || l === 'is the marionette' || l === 'everyone is drunk') return false;
      return l.includes('poison') || l.includes('drunk');
    });
  };
  const ndSeat = seats.find(
    (s) => s.characterId === 'nodashii' && !s.isDead && !isDroisoned(s)
  );
  if (!ndSeat) return null;

  const isTownsfolk = (s: Seat) =>
    !s.isTraveller && resolveCharacter(s.characterId, customChars)?.team === 'townsfolk';

  const poisoned = new Set<number>();
  // Clockwise (+1)
  for (let step = 1; step < n; step++) {
    const idx = (ndSeat.index + step) % n;
    if (isTownsfolk(seats[idx])) {
      poisoned.add(idx);
      break;
    }
  }
  // Counter-clockwise (-1)
  for (let step = 1; step < n; step++) {
    const idx = (ndSeat.index - step + n) % n;
    if (isTownsfolk(seats[idx])) {
      poisoned.add(idx);
      break;
    }
  }
  return {
    noDashiiSeatIndex: ndSeat.index,
    poisonedSeatIndices: Array.from(poisoned),
  };
}

export function detectPostDrawPrompts(
  seats: Seat[],
  hasMarionette: boolean,
  hasLordOfTyphon: boolean,
  customChars: Character[] = [],
  hasLilMonsta = false
): PostDrawPrompt[] {
  const prompts: PostDrawPrompt[] = [];
  if (seats.length < 3) return prompts;

  const demonSeat = seats.find((s) => resolveCharacter(s.characterId, customChars)?.team === 'demon');
  const demonIdx = demonSeat?.index ?? -1;
  const summonerSeat = seats.find((s) => s.characterId === 'summoner');

  if (hasMarionette && !seats.some((s) => s.characterId === 'marionette')) {
    const n = seats.length;
    if (demonIdx === -1) {
      if (hasLilMonsta) {
        const minionIndices = seats
          .filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'minion')
          .map((s) => s.index);
        const neighborSet = new Set<number>();
        for (const mIdx of minionIndices) {
          neighborSet.add((mIdx - 1 + n) % n);
          neighborSet.add((mIdx + 1) % n);
        }
        const eligible = Array.from(neighborSet).filter((idx) => {
          const s = seats[idx];
          const ch = resolveCharacter(s.characterId, customChars);
          return s.alignment === 'good' && ch && (ch.team === 'townsfolk' || ch.team === 'outsider');
        });
        prompts.push({
          type: 'marionette',
          demonSeatIndex: -1,
          eligibleNeighborIndices: eligible,
          warning:
            eligible.length === 0
              ? "Lil' Monsta jinx: Marionette must neighbor a Minion, but no Good neighbors are adjacent to a Minion. Swap a seat or assign manually."
              : "Lil' Monsta jinx: Marionette neighbors a Minion (and does not wake to choose the babysitter).",
        });
      } else if (summonerSeat) {
        prompts.push({
          type: 'marionette',
          demonSeatIndex: summonerSeat.index,
          eligibleNeighborIndices: [],
          warning:
            'Summoner jinx: Marionette enters play AFTER the Demon is summoned (Night 3) as a neighbor of the newly created Demon.',
        });
      } else {
        prompts.push({
          type: 'marionette',
          demonSeatIndex: -1,
          eligibleNeighborIndices: [],
          warning: 'No Demon is seated yet. Assign the Marionette manually once a Demon is placed.',
        });
      }
    } else {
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
    const nonTravCount = seats.filter((s) => !s.isTraveller).length || seats.length;
    const minionsToCreate = getBaseDistribution(nonTravCount).minion + 1;
    prompts.push({
      type: 'lordoftyphon',
      demonSeatIndex: demonIdx,
      eligibleNeighborIndices: [(demonIdx - 1 + seats.length) % seats.length, (demonIdx + 1) % seats.length],
      warning: `Lord of Typhon is at seat #${demonIdx + 1}: convert ${minionsToCreate} players in a contiguous line neighboring the Demon into not-in-play Evil Minions on Night 1.`,
    });
  }

  const hasBountyHunter = seats.some((s) => s.characterId === 'bountyhunter');
  const hasEvilTownsfolk = seats.some(
    (s) => s.alignment === 'evil' && resolveCharacter(s.characterId, customChars)?.team === 'townsfolk'
  );
  if (hasBountyHunter && !hasEvilTownsfolk) {
    const hasKazali = seats.some((s) => s.characterId === 'kazali');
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
      warning:
        eligibleTownsfolk.length === 0
          ? 'Bounty Hunter is the only Good Townsfolk seated — no other Townsfolk is available to turn Evil.'
          : hasKazali
            ? 'Kazali jinx: if the Kazali turns the Bounty Hunter into a Minion on Night 1, do NOT create an Evil Townsfolk.'
            : undefined,
    });
  }

  return prompts;
}
