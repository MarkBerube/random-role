import type { BagEntry, Character } from '../types/botc';
import { resolveCharacter } from '../data/catalog';

export interface TeamDistribution {
  townsfolk: number;
  outsider: number;
  minion: number;
  demon: number;
}

const OFFICIAL_TABLE: Record<number, TeamDistribution> = {
  5: { townsfolk: 3, outsider: 0, minion: 1, demon: 1 },
  6: { townsfolk: 3, outsider: 1, minion: 1, demon: 1 },
  7: { townsfolk: 5, outsider: 0, minion: 1, demon: 1 },
  8: { townsfolk: 5, outsider: 1, minion: 1, demon: 1 },
  9: { townsfolk: 5, outsider: 2, minion: 1, demon: 1 },
  10: { townsfolk: 7, outsider: 0, minion: 2, demon: 1 },
  11: { townsfolk: 7, outsider: 1, minion: 2, demon: 1 },
  12: { townsfolk: 7, outsider: 2, minion: 2, demon: 1 },
  13: { townsfolk: 9, outsider: 0, minion: 3, demon: 1 },
  14: { townsfolk: 9, outsider: 1, minion: 3, demon: 1 },
  15: { townsfolk: 9, outsider: 2, minion: 3, demon: 1 },
};

export function getBaseDistribution(playerCount: number): TeamDistribution {
  const clamped = Math.max(5, Math.min(15, Math.round(playerCount)));
  return { ...OFFICIAL_TABLE[clamped] };
}

export function isTeensyville(playerCount: number): boolean {
  return playerCount <= 6;
}

export interface SetupAdjustment {
  sourceId: string;
  sourceName: string;
  note: string;
  outsiderDelta?: number;
  minionDelta?: number;
  demonDelta?: number;
}

export function computeSetupAdjustments(
  bag: BagEntry[],
  fabledIds: string[] = [],
  customChars: Character[] = [],
  hasLilMonsta = false
): SetupAdjustment[] {
  const adjustments: SetupAdjustment[] = [];
  const inBag = new Set(bag.filter((b) => b.count > 0).map((b) => b.characterId));

  const add = (
    id: string,
    note: string,
    deltas: { outsiderDelta?: number; minionDelta?: number; demonDelta?: number } = {}
  ) => {
    const ch = resolveCharacter(id, customChars);
    adjustments.push({
      sourceId: id,
      sourceName: ch?.name ?? id,
      note,
      ...deltas,
    });
  };

  if (inBag.has('baron')) add('baron', '+2 Outsiders, -2 Townsfolk', { outsiderDelta: 2 });
  if (inBag.has('fanggu')) add('fanggu', '+1 Outsider, -1 Townsfolk', { outsiderDelta: 1 });
  if (inBag.has('vigormortis')) add('vigormortis', '-1 Outsider, +1 Townsfolk', { outsiderDelta: -1 });
  if (inBag.has('godfather')) add('godfather', '-1 or +1 Outsider');
  if (inBag.has('balloonist')) add('balloonist', '+0 or +1 Outsider');
  if (inBag.has('hermit')) add('hermit', '-0 or -1 Outsider');
  if (inBag.has('xaan')) add('xaan', 'X Outsiders in play');
  if (inBag.has('huntsman')) add('huntsman', 'Requires the Damsel in play');
  if (inBag.has('choirboy')) add('choirboy', 'Requires the King in play');
  if (inBag.has('bountyhunter')) add('bountyhunter', '1 Townsfolk starts Evil');
  if (inBag.has('drunk')) add('drunk', 'Swap for a not-in-play Townsfolk token');
  if (inBag.has('lunatic')) add('lunatic', 'Swap for a Demon token');
  if (inBag.has('marionette')) add('marionette', 'Extra Good token in bag; assign Demon neighbor in Grimoire');
  if (inBag.has('summoner') && inBag.has('marionette')) {
    add('summoner', 'Summoner + Marionette jinx: Marionette enters play after Demon is summoned (Night 3) as Demon neighbor');
  }
  if (inBag.has('lilmonsta') || hasLilMonsta) add('lilmonsta', '0 Demons in bag, +1 Minion', { minionDelta: 1, demonDelta: -1 });
  if (inBag.has('kazali')) add('kazali', '0 Minions in bag (Kazali creates Minions Night 1; -? to +? Outsiders)');
  if (inBag.has('summoner')) add('summoner', '0 Demons in bag (Summoner creates Demon Night 3)', { demonDelta: -1 });
  if (inBag.has('atheist')) add('atheist', '0 Evil characters in play');
  if (inBag.has('legion')) add('legion', 'Most players are Legion copies (0 Minions)');
  if (inBag.has('riot')) add('riot', 'All Minions become Riot on Night 3 (nominees die immediately during Riot)');
  if (inBag.has('lordoftyphon')) add('lordoftyphon', '0 Minions in bag; Storyteller turns (base Minions + 1) neighbors into Minions in a contiguous line Night 1 (-? to +? Outsiders)', { minionDelta: 1 });
  if (inBag.has('villageidiot')) add('villageidiot', '+0 to +2 extra Village Idiots (1 extra is Drunk)');

  if (fabledIds.includes('sentinel')) {
    add('sentinel', 'Optionally +1 or -1 Outsider');
  }
  if (fabledIds.includes('stormcatcher')) {
    add('stormcatcher', 'Name 1 Good character: only dies by execution, and Evil learns who they are Night 1');
  }
  if (fabledIds.includes('spiritofivory')) {
    add('spiritofivory', 'At most 1 extra Evil player may exist in the game');
  }
  if (fabledIds.includes('gardener')) {
    add('gardener', 'Storyteller assigns 1 or more players\' characters directly');
  }
  if (fabledIds.includes('pope')) {
    add('pope', 'Duplicate good characters & bluffs allowed');
  }
  if (fabledIds.includes('tor')) {
    add('tor', 'Skip role draw — characters & alignments stay hidden until death');
  }
  if (fabledIds.includes('toymaker')) {
    add('toymaker', '5–6p Minion Info, Demon Info & 3 bluffs restored; Demon must skip at least 1 attack');
  }

  return adjustments;
}
