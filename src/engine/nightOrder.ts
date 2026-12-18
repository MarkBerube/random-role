import type { Character, Seat, Team } from '../types/botc';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, resolveCharacter } from '../data/catalog';
import { isTeensyville } from './distribution';

export interface NightStep {
  id: string;
  title: string;
  reminder: string;
  team?: Team;
  isMeta?: boolean;
  seats: Seat[];
  warnings: string[];
}

export interface BuildNightOptions {
  hasLilMonsta?: boolean;
}

const META_STEPS: Record<string, { title: string; reminder: string }> = {
  dusk: {
    title: 'Dusk',
    reminder: 'Confirm all players have their eyes closed. Check active Travellers, Fabled, and Loric.',
  },
  minioninfo: {
    title: 'Minion Info',
    reminder: 'Wake all Minions together. Show "This is the Demon" and point to the Demon.',
  },
  demoninfo: {
    title: 'Demon Info',
    reminder: 'Wake the Demon. Show "These are your Minions" (point to them) and "These characters are not in play" (3 bluffs).',
  },
  dawn: {
    title: 'Dawn',
    reminder: 'Wait a few seconds, call for players to open their eyes, and announce who died tonight.',
  },
};

export function buildNightSteps(
  nightType: 'first' | 'other',
  scriptCharacterIds: string[],
  seats: Seat[],
  fabledIds: string[] = [],
  customChars: Character[] = [],
  inPlayOnly = true,
  options: BuildNightOptions = {}
): NightStep[] {
  const order = nightType === 'first' ? FIRST_NIGHT_ORDER : OTHER_NIGHT_ORDER;
  const basePlayerCount = seats.filter((s) => !s.isTraveller).length || seats.length;
  const suppressTeensyInfo =
    nightType === 'first' &&
    isTeensyville(basePlayerCount) &&
    !fabledIds.includes('toymaker');

  const hasAtheist = seats.some((s) => s.characterId === 'atheist');
  const hasTor = fabledIds.includes('tor');
  const hasEvilInPlay = seats.some((s) => s.alignment === 'evil');
  const hasSummoner = seats.some((s) => s.characterId === 'summoner');
  const hasDemonInPlay = seats.some(
    (s) => resolveCharacter(s.characterId, customChars)?.team === 'demon'
  );
  const hasLegion = seats.some((s) => s.characterId === 'legion');
  const hasLilMonsta =
    Boolean(options.hasLilMonsta) ||
    seats.some((s) => s.reminders.some((r) => r.sourceCharacterId === 'lilmonsta'));

  const poppyGrowerAlive = seats.some(
    (s) => s.characterId === 'poppygrower' && !s.isDead
  );
  const magicianAlive = seats.some(
    (s) => s.characterId === 'magician' && !s.isDead
  );
  const vortoxAlive = seats.some(
    (s) => s.characterId === 'vortox' && !s.isDead
  );

  const scriptSet = new Set([...scriptCharacterIds, ...fabledIds]);
  if (hasLilMonsta) scriptSet.add('lilmonsta');
  for (const s of seats) {
    scriptSet.add(s.characterId);
    if (s.perceivedCharacterId) scriptSet.add(s.perceivedCharacterId);
  }

  const DUSK_EXPIRING_LABELS = [
    'poison',
    'drunk',
    'safe',
    'protected',
    'cursed',
    'survives execution',
    '3 votes',
    'negative vote',
  ];

  const steps: NightStep[] = [];

  for (const id of order) {
    if (id in META_STEPS) {
      if (id === 'minioninfo') {
        if (suppressTeensyInfo || hasTor || (hasAtheist && !hasEvilInPlay)) continue;
      }
      if (id === 'demoninfo') {
        if (suppressTeensyInfo || hasTor || (hasAtheist && !hasEvilInPlay)) continue;
        if (hasSummoner && !hasDemonInPlay) continue;
      }

      const meta = META_STEPS[id];
      const warnings: string[] = [];
      if (id === 'dusk' && nightType === 'other') {
        for (const s of seats) {
          for (const rem of s.reminders) {
            const lower = rem.label.toLowerCase();
            if (
              lower !== 'is the drunk' &&
              DUSK_EXPIRING_LABELS.some((k) => lower.includes(k))
            ) {
              warnings.push(`Check dusk reminder: ${s.name} (${rem.label})`);
            }
          }
        }
      }
      if ((id === 'minioninfo' || id === 'demoninfo') && poppyGrowerAlive) {
        warnings.push('Poppy Grower is alive: Evil players do not learn each other.');
      }
      if (id === 'minioninfo' && magicianAlive) {
        warnings.push('Magician is alive: show the Magician as a second Demon to Minions.');
      }
      if (id === 'demoninfo' && magicianAlive) {
        warnings.push('Magician is alive: show the Magician as an extra Minion to the Demon.');
      }
      if ((id === 'minioninfo' || id === 'demoninfo') && hasLegion) {
        warnings.push('Legion game: wake all Legion players together to see each other and receive 3 bluffs.');
      }
      if (id === 'minioninfo' && hasSummoner && !hasDemonInPlay) {
        warnings.push('Summoner game: there is no Demon yet; Minions only learn each other.');
      }
      if ((id === 'minioninfo' || id === 'demoninfo') && hasLilMonsta) {
        warnings.push("Lil' Monsta game: Minions wake together on Lil' Monsta step to pick babysitter and see 3 bluffs.");
      }

      steps.push({
        id,
        title: meta.title,
        reminder: meta.reminder,
        isMeta: true,
        seats: [],
        warnings,
      });
      continue;
    }

    const ch = resolveCharacter(id, customChars);
    if (!ch) continue;

    const reminderText = nightType === 'first' ? ch.firstNightReminder : ch.otherNightReminder;
    if (!reminderText) continue;

    const matchingSeats = seats.filter(
      (s) =>
        s.characterId === id ||
        ((s.characterId === 'drunk' || s.characterId === 'marionette') &&
          s.perceivedCharacterId === id)
    );

    const isFabledOrLoricActive = fabledIds.includes(id);
    const isLilMonstaActive = id === 'lilmonsta' && hasLilMonsta;

    if (inPlayOnly) {
      if (matchingSeats.length === 0 && !isFabledOrLoricActive && !isLilMonstaActive) continue;
    } else {
      if (!scriptSet.has(id) && matchingSeats.length === 0) continue;
    }

    const warnings: string[] = [];
    if (vortoxAlive && ch.team === 'townsfolk') {
      warnings.push('Vortox is in play: Townsfolk abilities must yield false info.');
    }
    for (const s of matchingSeats) {
      if (s.isDead) {
        const hasDeadAbility = s.reminders.some((r) => r.label.toLowerCase() === 'has ability');
        if (s.characterId === 'zombuul') {
          warnings.push(`${s.name} registers as Dead (Zombuul still wakes if nobody died today)`);
        } else if (hasDeadAbility) {
          warnings.push(`${s.name} is Dead (Has Ability: still wakes)`);
        } else {
          warnings.push(`${s.name} is Dead`);
        }
      }
      if (s.characterId === 'drunk') {
        warnings.push(`${s.name} is the Drunk (give false/arbitrary info)`);
      }
      if (s.characterId === 'marionette' && id !== 'marionette') {
        warnings.push(`${s.name} is the Marionette (give false/arbitrary info)`);
      }
      const hasPoison = s.reminders.some((r) => r.label.toLowerCase().includes('poison'));
      if (hasPoison) {
        warnings.push(`${s.name} is Poisoned`);
      }
      const hasDrunk = s.reminders.some((r) => r.label.toLowerCase().includes('drunk'));
      if (hasDrunk) {
        warnings.push(`${s.name} is Drunk`);
      }
    }

    steps.push({
      id: ch.id,
      title: ch.name,
      reminder: reminderText,
      team: ch.team,
      seats: matchingSeats,
      warnings,
    });
  }

  // Append any inline custom characters that wake and aren't in the static night order array
  for (const custom of customChars) {
    const reminder = nightType === 'first' ? custom.firstNightReminder : custom.otherNightReminder;
    if (!reminder || steps.some((s) => s.id === custom.id)) continue;
    const matchingSeats = seats.filter((s) => s.characterId === custom.id);
    if (inPlayOnly && matchingSeats.length === 0) continue;
    const dawnIdx = steps.findIndex((s) => s.id === 'dawn');
    const step: NightStep = {
      id: custom.id,
      title: custom.name,
      reminder,
      team: custom.team,
      seats: matchingSeats,
      warnings: matchingSeats.filter((s) => s.isDead).map((s) => `${s.name} is Dead`),
    };
    if (dawnIdx >= 0) steps.splice(dawnIdx, 0, step);
    else steps.push(step);
  }

  return steps;
}
