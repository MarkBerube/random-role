import type { Character, NominationRecord, Seat, Team } from '../types/botc';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, resolveCharacter } from '../data/catalog';
import { findNoDashiiTownsfolkNeighbors } from './bagBuilder';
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
  dayNumber?: number;
  nominationDay?: number;
  startingOutsiderCount?: number;
  nominations?: NominationRecord[];
  executedTodayIndex?: number | null;
  executedDiedToday?: boolean;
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

const DUSK_EXPIRING_SOURCES = new Set([
  'poisoner',
  'sailor',
  'innkeeper',
  'goon',
  'minstrel',
  'monk',
  'witch',
  'cerenovus',
  'harpy',
  'devilsadvocate',
  'bureaucrat',
  'thief',
  'barista',
  'bonecollector',
  'organgrinder',
  'xaan',
  'exorcist',
]);

const DEAD_SOURCE_CLEANUP_IDS = new Set([
  'widow',
  'nodashii',
  'vigormortis',
  'poisoner',
  'courtier',
  'sailor',
  'innkeeper',
  'preacher',
  'lleech',
  'witch',
  'philosopher',
  'cerenovus',
  'harpy',
  'fearmonger',
]);

const GENERIC_DUSK_LABELS = [
  'safe',
  'protected',
  'cursed',
  'survives execution',
  '3 votes',
  'negative vote',
  'has ability',
  'sober & healthy',
  'act twice',
];

const ON_DEATH_TRIGGER_IDS = new Set([
  'ravenkeeper',
  'sage',
  'farmer',
  'banshee',
  'barber',
  'hatter',
  'sweetheart',
  'plaguedoctor',
  'poppygrower',
  'moonchild',
]);

function isSeatSoberAndHealthyByBarista(seat: Seat): boolean {
  return seat.reminders.some((r) => {
    const l = r.label.toLowerCase();
    return l.includes('sober') && l.includes('healthy');
  });
}

function isSeatDroisoned(seat: Seat): boolean {
  if (seat.characterId === 'beggar') return false;
  if (isSeatSoberAndHealthyByBarista(seat)) return false;
  return seat.reminders.some((r) => {
    const l = r.label.toLowerCase();
    if (l === 'is the drunk' || l === 'is the marionette' || l === 'everyone is drunk') return false;
    return l.includes('poison') || l.includes('drunk');
  });
}

function circularDistance(a: number, b: number, n: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, n - diff);
}

function computeReferenceHints(
  id: string,
  nightType: 'first' | 'other',
  matchingSeats: Seat[],
  seats: Seat[],
  customChars: Character[],
  options: BuildNightOptions
): string[] {
  const hints: string[] = [];
  const n = seats.length;
  if (n < 2) return hints;

  if (id === 'chef') {
    let pairs = 0;
    for (let i = 0; i < n; i++) {
      if (seats[i].alignment === 'evil' && seats[(i + 1) % n].alignment === 'evil') {
        pairs += 1;
      }
    }
    hints.push(`ST Ref (adjust for Spy/Recluse/Vortox/droisoning): ${pairs} adjacent evil pair${pairs === 1 ? '' : 's'}.`);
  }

  if (id === 'clockmaker') {
    const demonSeats = seats.filter((s) => {
      const ch = resolveCharacter(s.characterId, customChars);
      return (
        ch?.team === 'demon' ||
        s.characterId === 'summoner' ||
        s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      );
    });
    const minionSeats = seats.filter((s) => {
      const ch = resolveCharacter(s.characterId, customChars);
      return ch?.team === 'minion' || s.characterId === 'legion';
    });
    if (demonSeats.length > 0 && minionSeats.length > 0) {
      let best = Infinity;
      for (const d of demonSeats) {
        for (const m of minionSeats) {
          // Do not measure Summoner (registering as Demon) to itself if another Minion exists
          if (d.index === m.index && minionSeats.length > 1) continue;
          const dist = circularDistance(d.index, m.index, n);
          if (dist < best) best = dist;
        }
      }
      if (best < Infinity) {
        hints.push(`ST Ref (adjust for Spy/Recluse/Vortox/droisoning): Demon-to-nearest-Minion = ${best} step${best === 1 ? '' : 's'}.`);
      }
    }
  }

  if (id === 'empath') {
    for (const emp of matchingSeats) {
      let cwEvil = 0;
      let ccwEvil = 0;
      let cwIdx = -1;
      for (let step = 1; step < n; step++) {
        const idx = (emp.index + step) % n;
        if (!seats[idx].isDead) {
          cwIdx = idx;
          if (seats[idx].alignment === 'evil') cwEvil = 1;
          break;
        }
      }
      for (let step = 1; step < n; step++) {
        const idx = (emp.index - step + n) % n;
        if (!seats[idx].isDead) {
          if (idx !== cwIdx && seats[idx].alignment === 'evil') ccwEvil = 1;
          break;
        }
      }
      hints.push(
        `ST Ref for ${emp.name} (adjust for Spy/Recluse/Vortox/droisoning): ${cwEvil + ccwEvil} alive evil neighbor${cwEvil + ccwEvil === 1 ? '' : 's'}.`
      );
    }
  }

  if (id === 'shugenja') {
    for (const shu of matchingSeats) {
      let cwDist = Infinity;
      let ccwDist = Infinity;
      for (let step = 1; step < n; step++) {
        const idx = (shu.index + step) % n;
        if (seats[idx].alignment === 'evil') {
          cwDist = step;
          break;
        }
      }
      for (let step = 1; step < n; step++) {
        const idx = (shu.index - step + n) % n;
        if (seats[idx].alignment === 'evil') {
          ccwDist = step;
          break;
        }
      }
      if (cwDist < Infinity || ccwDist < Infinity) {
        const dir =
          cwDist < ccwDist ? 'Clockwise' : ccwDist < cwDist ? 'Anti-clockwise' : 'Equidistant (ST choice)';
        hints.push(`ST Ref for ${shu.name} (adjust for Spy/Recluse/Vortox/droisoning): Nearest evil is ${dir}.`);
      }
    }
  }

  if (id === 'oracle' && nightType === 'other') {
    const deadEvil = seats.filter((s) => s.isDead && s.alignment === 'evil').length;
    hints.push(`ST Ref (adjust for Spy/Recluse/Vortox/droisoning): ${deadEvil} dead evil player${deadEvil === 1 ? '' : 's'}.`);
  }

  // On Night N (Other Nights), the daytime nominations that just occurred belong to Day N-1
  const nomDay = options.nominationDay ?? Math.max(1, (options.dayNumber ?? 2) - 1);

  if (id === 'flowergirl' && nightType === 'other' && options.nominations) {
    const todayNoms = options.nominations.filter((nom) => nom.day === nomDay);
    const ogSober = seats.some(
      (s) => s.characterId === 'organgrinder' && !s.isDead && !isSeatDroisoned(s)
    );
    const alcOgSober = seats.some(
      (s) =>
        s.characterId === 'alchemist' &&
        s.abilityCharacterId === 'organgrinder' &&
        !s.isDead &&
        !isSeatDroisoned(s)
    );
    const eyesClosedVoting = (ogSober || alcOgSober) && !(ogSober && alcOgSober);
    if (eyesClosedVoting) {
      const voterIndices = Array.from(new Set(todayNoms.flatMap((nom) => nom.voters))).sort(
        (a, b) => a - b
      );
      const voterNames = voterIndices
        .map((idx) => (seats[idx] ? `#${idx + 1} ${seats[idx].name}` : ''))
        .filter(Boolean);
      hints.push(
        `ST Ref (Organ Grinder jinx): Flowergirl picks 1 player to learn if they voted on Day ${nomDay} (voters: ${voterNames.length ? voterNames.join(', ') : 'None'}).`
      );
    } else {
      const demonVoted = todayNoms.some((nom) => {
        if (typeof nom.demonVoted === 'boolean') return nom.demonVoted;
        return nom.voters.some((vIdx) => {
          const s = seats[vIdx];
          if (!s) return false;
          return (
            resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
            s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
          );
        });
      });
      hints.push(`ST Ref (Day ${nomDay}; adjust for Recluse/Vortox/droisoning): Demon voted today? ${demonVoted ? 'Yes' : 'No'}.`);
    }
  }

  if (id === 'towncrier' && nightType === 'other' && options.nominations) {
    const todayNoms = options.nominations.filter((nom) => nom.day === nomDay);
    const minionNominated = todayNoms.some((nom) => {
      if (typeof nom.minionNominated === 'boolean') return nom.minionNominated;
      const s = seats[nom.nominatorIndex];
      if (!s) return false;
      return (
        resolveCharacter(s.characterId, customChars)?.team === 'minion' ||
        s.characterId === 'legion'
      );
    });
    hints.push(`ST Ref (Day ${nomDay}; adjust for Recluse/Vortox/droisoning): Minion nominated today? ${minionNominated ? 'Yes' : 'No'}.`);
  }

  if (id === 'undertaker' && nightType === 'other') {
    if (options.executedTodayIndex !== undefined && options.executedTodayIndex !== null) {
      const execSeat = seats[options.executedTodayIndex];
      if (options.executedDiedToday === false) {
        hints.push('ST Ref: Executed player survived today — Undertaker gets NO info (nobody died by execution).');
      } else if (execSeat) {
        const ch = resolveCharacter(execSeat.characterId, customChars);
        hints.push(
          `ST Ref (adjust for Spy/Recluse/Vortox/droisoning): ${execSeat.name} died by execution (${ch?.name ?? execSeat.characterId}).`
        );
      }
    } else if (options.executedTodayIndex === null) {
      hints.push('ST Ref: Nobody was executed today — Undertaker does not wake.');
    }
  }

  if (id === 'cannibal' && nightType === 'other') {
    if (options.executedTodayIndex !== undefined && options.executedTodayIndex !== null) {
      const execSeat = seats[options.executedTodayIndex];
      if (options.executedDiedToday === false) {
        hints.push('ST Ref: Executed player survived today — Cannibal does NOT gain their ability.');
      } else if (execSeat) {
        const ch = resolveCharacter(execSeat.characterId, customChars);
        hints.push(
          `ST Ref: ${execSeat.name} died by execution (${ch?.name ?? execSeat.characterId} · ${execSeat.alignment === 'evil' ? 'Evil — Cannibal is poisoned!' : 'Good'}).`
        );
        // Official Cannibal jinxes: Princess, Butler, Zealot, Juggler, Poppy Grower
        if (execSeat.characterId === 'princess' && options.nominations) {
          const cannibalIndices = new Set(matchingSeats.map((s) => s.index));
          const cannibalNomPrincess = options.nominations.some(
            (nom) =>
              nom.day === nomDay &&
              cannibalIndices.has(nom.nominatorIndex) &&
              nom.nomineeIndex === execSeat.index
          );
          if (cannibalNomPrincess) {
            hints.push(
              'ST Ref (Cannibal + Princess jinx): Cannibal nominated, executed & killed the Princess today — Demon does NOT kill tonight!'
            );
          }
        }
        if (execSeat.characterId === 'butler') {
          hints.push('ST Ref (Cannibal + Butler jinx): Cannibal learns they gained the Butler ability.');
        }
        if (execSeat.characterId === 'zealot') {
          hints.push('ST Ref (Cannibal + Zealot jinx): Cannibal learns they gained the Zealot ability.');
        }
        if (execSeat.characterId === 'juggler') {
          hints.push(
            'ST Ref (Cannibal + Juggler jinx): If Juggler guessed on their 1st day and died by execution, living Cannibal learns how many guesses were correct tonight.'
          );
        }
        if (execSeat.characterId === 'poppygrower') {
          hints.push(
            'ST Ref (Cannibal + Poppy Grower jinx): If Cannibal later dies or loses the Poppy Grower ability, Evil players learn each other that night.'
          );
        }
      }
    }
  }

  if (id === 'zombuul' && nightType === 'other') {
    if (options.executedTodayIndex !== undefined && options.executedTodayIndex !== null) {
      const execSeat = seats[options.executedTodayIndex];
      if (options.executedDiedToday === false) {
        hints.push('ST Ref: Executed player survived today — nobody died by execution (Zombuul wakes if no other daytime death occurred).');
      } else if (execSeat) {
        hints.push(`ST Ref: ${execSeat.name} died by execution today — Zombuul does NOT wake tonight.`);
      }
    } else if (options.executedTodayIndex === null) {
      hints.push('ST Ref: Nobody died by execution today — Zombuul wakes (unless another daytime death occurred).');
    }
  }

  if (id === 'king' && nightType === 'other') {
    const dead = seats.filter((s) => s.isDead).length;
    const alive = seats.length - dead;
    const hasLevOrRiot = seats.some(
      (s) => s.characterId === 'leviathan' || s.characterId === 'riot'
    );
    if (hasLevOrRiot && dead >= 1) {
      hints.push(
        `ST Ref (Leviathan/Riot jinx): ${dead} dead (>= 1) — King learns an alive character tonight!`
      );
    } else {
      hints.push(
        `ST Ref: ${dead} dead vs ${alive} living (${dead >= alive ? 'Dead >= Living: King learns an alive character!' : 'Dead < Living: King waits unless Riot/Leviathan jinx'}).`
      );
    }
  }

  if (id === 'pixie' && nightType === 'first') {
    for (const pixieSeat of matchingSeats) {
      if (pixieSeat.madCharacterId) {
        const madChar = resolveCharacter(pixieSeat.madCharacterId, customChars);
        hints.push(
          `ST Ref for ${pixieSeat.name}: Mad as ${madChar?.name ?? pixieSeat.madCharacterId}.`
        );
      } else {
        const inPlayTownsfolk = seats
          .filter(
            (s) =>
              s.index !== pixieSeat.index &&
              resolveCharacter(s.characterId, customChars)?.team === 'townsfolk'
          )
          .map((s) => resolveCharacter(s.characterId, customChars)?.name ?? s.characterId);
        hints.push(
          `ST Ref for ${pixieSeat.name}: Set Mad Role in Seat Inspector (in-play Townsfolk: ${inPlayTownsfolk.join(', ') || 'none'}).`
        );
      }
    }
  }

  if (id === 'washerwoman' && nightType === 'first') {
    const tfs = seats
      .filter(
        (s) =>
          s.characterId !== 'washerwoman' &&
          resolveCharacter(s.characterId, customChars)?.team === 'townsfolk'
      )
      .map((s) => `${resolveCharacter(s.characterId, customChars)?.name ?? s.characterId} (#${s.index + 1} ${s.name})`);
    hints.push(`ST Ref: In-play Townsfolk: ${tfs.length > 0 ? tfs.join(', ') : 'None'}.`);
  }

  if (id === 'investigator' && nightType === 'first') {
    const mins = seats
      .filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'minion')
      .map((s) => `${resolveCharacter(s.characterId, customChars)?.name ?? s.characterId} (#${s.index + 1} ${s.name})`);
    hints.push(`ST Ref: In-play Minions: ${mins.length > 0 ? mins.join(', ') : 'None'}.`);
  }

  if (id === 'fortuneteller') {
    const hasRedHerring = seats.some((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'red herring')
    );
    if (!hasRedHerring) {
      hints.push('ST Ref: No Red Herring placed yet — mark 1 Good player as Red Herring (persists all game).');
    }
  }

  if ((id === 'godfather' || id === 'librarian') && nightType === 'first') {
    const outsiders = seats
      .filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider')
      .map((s) => `${resolveCharacter(s.characterId, customChars)?.name ?? s.characterId} (${s.name})`);
    hints.push(
      `ST Ref: In-play Outsiders: ${outsiders.length > 0 ? outsiders.join(', ') : 'None (0)'}.`
    );
  }

  if (id === 'godfather' && nightType === 'other') {
    const execSeat =
      options.executedTodayIndex !== undefined &&
      options.executedTodayIndex !== null &&
      options.executedDiedToday !== false
        ? seats[options.executedTodayIndex]
        : undefined;
    if (execSeat && resolveCharacter(execSeat.characterId, customChars)?.team === 'outsider') {
      hints.push(
        `ST Ref: Outsider (${execSeat.name}) died today — Godfather wakes to kill tonight!`
      );
    } else {
      hints.push(
        'ST Ref: No Outsider died by execution today — Godfather only wakes if an Outsider died another way during the day.'
      );
    }
  }

  if (id === 'shabaloth' && nightType === 'other') {
    const regurgCandidates = seats
      .filter(
        (s) =>
          s.isDead &&
          s.reminders.some(
            (r) => r.sourceCharacterId === 'shabaloth' && r.label.toLowerCase() === 'dead'
          )
      )
      .map((s) => `#${s.index + 1} ${s.name}`);
    hints.push(
      regurgCandidates.length > 0
        ? `ST Ref: Regurgitation candidate(s) from Shabaloth: ${regurgCandidates.join(', ')} (may resurrect 1).`
        : 'ST Ref: Remember Shabaloth may regurgitate (resurrect) 1 dead player chosen last night.'
    );
  }

  if (id === 'pukka' && nightType === 'other') {
    const prevTargets = seats
      .filter((s) =>
        s.reminders.some(
          (r) => r.sourceCharacterId === 'pukka' && r.label.toLowerCase().includes('poison')
        )
      )
      .map((s) => `#${s.index + 1} ${s.name}`);
    if (prevTargets.length > 0) {
      hints.push(
        `ST Ref: Previous Pukka target (${prevTargets.join(', ')}) dies on Pukka's step tonight, then becomes healthy!`
      );
    }
  }

  if (id === 'po' && nightType === 'other') {
    const charged = seats.some((s) =>
      s.reminders.some(
        (r) => r.sourceCharacterId === 'po' && r.label.toLowerCase().includes('3 attacks')
      )
    );
    if (charged) {
      hints.push(
        'ST Ref: Po is CHARGED (3 Attacks) — must choose 3 players to die tonight, then clear 3 Attacks!'
      );
    }
  }

  if (id === 'balloonist' && nightType === 'other') {
    const knownSeat = seats.find((s) =>
      s.reminders.some(
        (r) =>
          r.label.toLowerCase() === 'know' &&
          (!r.sourceCharacterId || r.sourceCharacterId === 'balloonist')
      )
    );
    if (knownSeat) {
      const ch = resolveCharacter(knownSeat.characterId, customChars);
      hints.push(
        `ST Ref: Last Know was #${knownSeat.index + 1} ${knownSeat.name} (${ch?.team ?? 'unknown'}) — show a player of a DIFFERENT character type tonight.`
      );
    }
  }

  if (id === 'cultleader') {
    for (const cl of matchingSeats) {
      let cwSeat: Seat | undefined;
      let ccwSeat: Seat | undefined;
      for (let step = 1; step < n; step++) {
        const cand = seats[(cl.index + step) % n];
        if (!cand.isDead) {
          cwSeat = cand;
          break;
        }
      }
      for (let step = 1; step < n; step++) {
        const cand = seats[(cl.index - step + n) % n];
        if (!cand.isDead) {
          ccwSeat = cand;
          break;
        }
      }
      const parts = [cwSeat, ccwSeat]
        .filter((x): x is Seat => Boolean(x))
        .filter((x, idx, arr) => arr.findIndex((y) => y.index === x.index) === idx)
        .map((x) => `#${x.index + 1} ${x.name} (${x.alignment === 'evil' ? 'Evil' : 'Good'})`);
      if (parts.length > 0) {
        hints.push(`ST Ref for ${cl.name}: Alive neighbors are ${parts.join(' & ')}.`);
      }
    }
  }

  if (id === 'farmer' && nightType === 'other') {
    if (matchingSeats.some((s) => s.isDead)) {
      const candidates = seats
        .filter((s) => !s.isDead && s.alignment === 'good' && s.characterId !== 'farmer')
        .map((s) => `#${s.index + 1} ${s.name}`);
      hints.push(
        `ST Ref: Alive Good candidates to become Farmer: ${candidates.length ? candidates.join(', ') : 'None'}.`
      );
    }
  }

  if (id === 'cacklejack' && nightType === 'other') {
    const notMe = seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'not me')
    );
    if (notMe) {
      hints.push(
        `ST Ref: "Not Me" is on #${notMe.index + 1} ${notMe.name} — change a DIFFERENT player's character tonight!`
      );
    }
  }

  if (id === 'steward' && nightType === 'first') {
    const goods = seats
      .filter((s) => s.alignment === 'good' && s.characterId !== 'steward')
      .map((s) => `#${s.index + 1} ${s.name}`);
    hints.push(`ST Ref: Good players: ${goods.join(', ') || 'None'}.`);
  }

  if (id === 'bountyhunter') {
    const evils = seats
      .filter((s) => s.alignment === 'evil')
      .map((s) => `#${s.index + 1} ${s.name}`);
    hints.push(`ST Ref: Evil players: ${evils.join(', ') || 'None'}.`);
    if (nightType === 'other') {
      const knownSeat = seats.find((s) =>
        s.reminders.some(
          (r) =>
            r.label.toLowerCase() === 'known' &&
            (!r.sourceCharacterId || r.sourceCharacterId === 'bountyhunter')
        )
      );
      if (knownSeat) {
        hints.push(
          knownSeat.isDead
            ? `ST Ref: Last Known player (#${knownSeat.index + 1} ${knownSeat.name}) is dead — Bounty Hunter wakes to learn another Evil player!`
            : `ST Ref: Last Known player (#${knownSeat.index + 1} ${knownSeat.name}) is still alive — Bounty Hunter does NOT wake tonight.`
        );
      }
    }
  }

  if (id === 'choirboy' && nightType === 'other') {
    const kingSeat = seats.find((s) => s.characterId === 'king');
    const demons = seats
      .filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      )
      .map((s) => `#${s.index + 1} ${s.name}`);
    if (kingSeat) {
      hints.push(
        kingSeat.isDead
          ? `ST Ref: King (#${kingSeat.index + 1} ${kingSeat.name}) is dead — if killed by the Demon tonight, show Choirboy the Demon (${demons.join(', ') || 'None'})!`
          : `ST Ref: King (#${kingSeat.index + 1} ${kingSeat.name}) is still alive — Choirboy only wakes if King is killed by the Demon.`
      );
    }
  }

  if (id === 'grandmother' && nightType === 'other') {
    const grandchild = seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'grandchild')
    );
    if (grandchild) {
      hints.push(
        grandchild.isDead
          ? `ST Ref: Grandchild (#${grandchild.index + 1} ${grandchild.name}) is Dead — if killed by the Demon tonight, Grandmother also dies!`
          : `ST Ref: Grandchild is #${grandchild.index + 1} ${grandchild.name} (Alive).`
      );
    }
  }

  if (id === 'mathematician') {
    const abnormalCount = seats.reduce(
      (sum, s) =>
        sum +
        s.reminders.filter((r) => r.label.toLowerCase() === 'abnormal').length,
      0
    );
    hints.push(`ST Ref: ${abnormalCount} Abnormal marker${abnormalCount === 1 ? '' : 's'} currently placed.`);
    const jinxPresent = ['drunk', 'lunatic', 'marionette']
      .filter((jid) => seats.some((s) => s.characterId === jid))
      .map((jid) => resolveCharacter(jid, customChars)?.name ?? jid);
    if (jinxPresent.length > 0) {
      hints.push(
        `ST Ref (Mathematician jinx): ${jinxPresent.join('/')} false info or different Lunatic attack counts toward Mathematician!`
      );
    }
  }

  if (id === 'sage' && nightType === 'other') {
    const demons = seats
      .filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      )
      .map((s) => `#${s.index + 1} ${s.name}`);
    if (demons.length > 0) {
      hints.push(`ST Ref: Demon is ${demons.join(', ')} — show 1 Demon + 1 other player.`);
    }
  }

  if (id === 'sweetheart' && nightType === 'other') {
    const deadSweetheart = matchingSeats.some((s) => s.isDead);
    const hasSweetheartDrunk = seats.some((s) =>
      s.reminders.some(
        (r) => r.sourceCharacterId === 'sweetheart' && r.label.toLowerCase().includes('drunk')
      )
    );
    if (deadSweetheart && !hasSweetheartDrunk) {
      hints.push('ST Ref: Sweetheart is dead with NO Sweetheart Drunk token placed — mark 1 player permanently Drunk!');
    }
  }

  if (id === 'barber' && nightType === 'other') {
    if (matchingSeats.length > 0 && matchingSeats.every((s) => !s.isDead)) {
      hints.push('ST Ref: Barber is still alive — only triggers if Barber died today/tonight.');
    }
  }

  if (id === 'eviltwin' && nightType === 'first') {
    const goodTwin = seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'twin')
    );
    hints.push(
      goodTwin
        ? `ST Ref: Good Twin is #${goodTwin.index + 1} ${goodTwin.name} (${resolveCharacter(goodTwin.characterId, customChars)?.name ?? goodTwin.characterId}).`
        : 'ST Ref: No Good Twin marked yet — attach Twin reminder to 1 Good player and wake both Twins.'
    );
  }

  if (id === 'nodashii' && nightType === 'other') {
    const nd = findNoDashiiTownsfolkNeighbors(seats, customChars);
    if (nd && nd.poisonedSeatIndices.length > 0) {
      const targetNames = nd.poisonedSeatIndices
        .map((idx) => `#${idx + 1} ${seats[idx].name}`)
        .join(' & ');
      hints.push(`ST Ref: Nearest Townsfolk neighbors (Poisoned): ${targetNames}.`);
    }
  }

  if (id === 'juggler' && nightType === 'other') {
    const correctCount = seats.reduce(
      (sum, s) =>
        sum +
        s.reminders.filter((r) => r.label.toLowerCase() === 'correct').length,
      0
    );
    hints.push(`ST Ref: ${correctCount} Juggler "Correct" marker${correctCount === 1 ? '' : 's'} placed.`);
    if ((options.dayNumber ?? 2) >= 3) {
      hints.push(
        `ST Ref: Night ${options.dayNumber} — Juggler only wakes on Night 2 (unless newly created or Bone Collector).`
      );
    }
  }

  if (id === 'vigormortis' && nightType === 'other') {
    const deadVigoMinions = seats.filter(
      (s) =>
        s.isDead &&
        s.reminders.some(
          (r) =>
            r.sourceCharacterId === 'vigormortis' &&
            r.label.toLowerCase() === 'has ability'
        )
    );
    const isTownsfolkSeat = (seat: Seat) =>
      !seat.isTraveller && resolveCharacter(seat.characterId, customChars)?.team === 'townsfolk';
    for (const dm of deadVigoMinions) {
      const tfIndices = new Set<number>();
      for (let step = 1; step < n; step++) {
        const idx = (dm.index + step) % n;
        if (isTownsfolkSeat(seats[idx])) {
          tfIndices.add(idx);
          break;
        }
      }
      for (let step = 1; step < n; step++) {
        const idx = (dm.index - step + n) % n;
        if (isTownsfolkSeat(seats[idx])) {
          tfIndices.add(idx);
          break;
        }
      }
      const tfNeighbors = Array.from(tfIndices).map((idx) => `#${idx + 1} ${seats[idx].name}`);
      hints.push(
        `ST Ref (Vigormortis): Dead Minion ${dm.name} keeps ability — poison 1 closest Townsfolk neighbor (${tfNeighbors.length ? tfNeighbors.join(' or ') : 'no Townsfolk neighbors'}).`
      );
    }
  }

  if (id === 'xaan') {
    const currentOutsiders = seats.filter(
      (s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider'
    ).length;
    const xCount =
      typeof options.startingOutsiderCount === 'number' && options.startingOutsiderCount >= 0
        ? options.startingOutsiderCount
        : currentOutsiders;
    hints.push(
      xCount === 0
        ? 'ST Ref: 0 starting Outsiders — Xaan Night X poisoning never triggers.'
        : `ST Ref: Starting Outsiders = ${xCount} — Xaan poisons all Townsfolk on Night ${xCount} (currently Night ${options.dayNumber ?? 1}).`
    );
  }

  if (id === 'knight' && nightType === 'first') {
    const demons = seats
      .filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      )
      .map((s) => `#${s.index + 1} ${s.name}`);
    if (demons.length > 0) {
      hints.push(`ST Ref: Demon is ${demons.join(', ')} — show 2 other players.`);
    }
  }

  if (id === 'noble' && nightType === 'first') {
    const evils = seats
      .filter((s) => s.alignment === 'evil')
      .map((s) => `#${s.index + 1} ${s.name}`);
    hints.push(
      `ST Ref: Evil players: ${evils.length > 0 ? evils.join(', ') : 'None'} — show 1 Evil + 2 Good.`
    );
  }

  if (id === 'duchess' && nightType === 'other') {
    const visitors = seats.filter((s) =>
      s.reminders.some((r) => {
        const l = r.label.toLowerCase();
        return (
          (!r.sourceCharacterId || r.sourceCharacterId === 'duchess') &&
          (l === 'visitor' || l === 'false info')
        );
      })
    );
    if (visitors.length > 0) {
      const evilVisitors = visitors.filter((s) => s.alignment === 'evil').length;
      const falseVisitor = visitors.find((s) =>
        s.reminders.some((r) => r.label.toLowerCase() === 'false info')
      );
      hints.push(
        `ST Ref: Duchess Visitors (${visitors.map((s) => `#${s.index + 1} ${s.name}`).join(', ')}): ${evilVisitors} Evil${falseVisitor ? ` — give FALSE info to ${falseVisitor.name}` : ''}.`
      );
    }
  }

  if (id === 'toymaker' && nightType === 'other') {
    const aliveNonTravs = seats.filter((s) => !s.isDead && !s.isTraveller).length;
    if (aliveNonTravs <= 4) {
      hints.push(
        `ST Ref (Toymaker): Only ${aliveNonTravs} non-Travellers alive — if Demon has not skipped an attack yet, they MUST skip tonight!`
      );
    }
  }

  if (id === 'stormcatcher' && nightType === 'first') {
    const scSeat = seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase().includes('stormcaught'))
    );
    if (scSeat) {
      const ch = resolveCharacter(scSeat.characterId, customChars);
      hints.push(
        `ST Ref: Stormcaught seat is #${scSeat.index + 1} ${scSeat.name} (${ch?.name ?? scSeat.characterId}) — show to Evil players.`
      );
    }
  }

  if (id === 'mezepheles') {
    if (nightType === 'first') {
      for (const s of matchingSeats) {
        const word = s.notes.trim();
        hints.push(
          word
            ? `ST Ref for ${s.name}: Secret word = "${word}" (tap Card to display).`
            : `ST Ref for ${s.name}: Save the Mezepheles secret word in Seat Notes to display via Card.`
        );
      }
    } else {
      const turnSeat = seats.find((s) =>
        s.reminders.some((r) => r.label.toLowerCase() === 'turns evil')
      );
      if (turnSeat) {
        hints.push(
          `ST Ref: #${turnSeat.index + 1} ${turnSeat.name} has "Turns Evil" — flip them Evil, wake them, and mark Mezepheles No Ability!`
        );
      }
    }
  }

  if (id === 'widow' && nightType === 'first') {
    const knowsSeat = seats.find((s) =>
      s.reminders.some(
        (r) => r.sourceCharacterId === 'widow' && r.label.toLowerCase() === 'knows'
      )
    );
    hints.push(
      knowsSeat
        ? `ST Ref: Good player marked Knows is #${knowsSeat.index + 1} ${knowsSeat.name}.`
        : 'ST Ref: Also wake 1 Good player (mark Knows) to show the Widow token.'
    );
  }

  if (id === 'organgrinder') {
    const ogDrunk = matchingSeats.some((s) => isSeatDroisoned(s));
    if (ogDrunk) {
      hints.push(
        'ST Ref: Organ Grinder is currently Drunk — voting tomorrow will be eyes-open unless cleared.'
      );
    }
  }

  if (id === 'lleech' && nightType === 'other') {
    const hostSeat = seats.find((s) =>
      s.reminders.some(
        (r) => r.sourceCharacterId === 'lleech' && r.label.toLowerCase().includes('poison')
      )
    );
    if (hostSeat) {
      hints.push(
        `ST Ref: Lleech Host is #${hostSeat.index + 1} ${hostSeat.name} (${hostSeat.isDead ? 'Dead — Lleech dies!' : 'Alive'}).`
      );
    }
  }

  if (id === 'yaggababble') {
    for (const s of matchingSeats) {
      const phrase = s.notes.trim();
      hints.push(
        phrase
          ? `ST Ref for ${s.name}: Secret phrase = "${phrase}" (tap Card to display).`
          : `ST Ref for ${s.name}: Save the Yaggababble secret phrase in Seat Notes to display via Card.`
      );
    }
  }

  if (id === 'princess' && nightType === 'other' && options.nominations) {
    if (
      options.executedTodayIndex !== undefined &&
      options.executedTodayIndex !== null &&
      options.executedDiedToday !== false
    ) {
      const princessIndices = new Set(matchingSeats.map((s) => s.index));
      const princessExecuted = options.nominations.some(
        (nom) =>
          nom.day === nomDay &&
          princessIndices.has(nom.nominatorIndex) &&
          nom.nomineeIndex === options.executedTodayIndex
      );
      if (princessExecuted) {
        hints.push(
          "ST Ref: Princess nominated today's executee — Demon does NOT kill tonight (if this was Princess's 1st day)!"
        );
      }
    }
  }

  return hints;
}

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
    (s) => s.characterId === 'poppygrower' && !s.isDead && !isSeatDroisoned(s)
  );
  const vizierInPlay = seats.some((s) => s.characterId === 'vizier');
  const magicianAlive =
    !vizierInPlay &&
    seats.some((s) => s.characterId === 'magician' && !s.isDead && !isSeatDroisoned(s));
  const mastermindAlive = seats.some(
    (s) => s.characterId === 'mastermind' && !s.isDead && !isSeatDroisoned(s)
  );
  const vortoxAlive = seats.some(
    (s) => s.characterId === 'vortox' && !s.isDead && !isSeatDroisoned(s)
  );
  const wraithAlive = seats.some(
    (s) => s.characterId === 'wraith' && !s.isDead && !isSeatDroisoned(s)
  );
  const minstrelDrunkActive = seats.some((s) =>
    s.reminders.some((r) => {
      const l = r.label.toLowerCase();
      return l.includes('everyone') && l.includes('drunk');
    })
  );
  const xaanSeat = seats.find(
    (s) => s.characterId === 'xaan' && !s.isDead && !isSeatDroisoned(s)
  );
  const currentOutsiderCount = seats.filter(
    (s) => resolveCharacter(s.characterId, customChars)?.team === 'outsider'
  ).length;
  const effectiveOutsiderCount =
    typeof options.startingOutsiderCount === 'number' && options.startingOutsiderCount >= 0
      ? options.startingOutsiderCount
      : currentOutsiderCount;
  const xaanNightXActive = Boolean(
    xaanSeat &&
      (xaanSeat.reminders.some((r) => r.label.trim().toLowerCase() === 'x') ||
        (options.dayNumber !== undefined &&
          effectiveOutsiderCount > 0 &&
          options.dayNumber === effectiveOutsiderCount))
  );
  const hasPukkaOnScript = scriptCharacterIds.includes('pukka');
  const aliveNonTravellers = seats.filter((s) => !s.isDead && !s.isTraveller).length;
  const hasScarletWomanAlive = seats.some(
    (s) => s.characterId === 'scarletwoman' && !s.isDead && !isSeatDroisoned(s)
  );

  const scriptSet = new Set([...scriptCharacterIds, ...fabledIds]);
  if (hasLilMonsta) scriptSet.add('lilmonsta');
  for (const s of seats) {
    scriptSet.add(s.characterId);
    if (s.perceivedCharacterId) scriptSet.add(s.perceivedCharacterId);
    if (s.abilityCharacterId) scriptSet.add(s.abilityCharacterId);
  }

  const buildCharacterWarnings = (
    ch: Character,
    matchingSeats: Seat[],
    isBoneCollectorRewake = false
  ): string[] => {
    const warnings: string[] = [];

    if (isBoneCollectorRewake) {
      warnings.push('Bone Collector (Has Ability): dead player re-uses their First-Night ability tonight.');
    }

    if (vortoxAlive && ch.team === 'townsfolk') {
      const baristaSoberSeats = matchingSeats.filter(isSeatSoberAndHealthyByBarista);
      const exemptSeats = matchingSeats.filter(
        (s) => s.characterId === 'drunk' || s.characterId === 'marionette'
      );
      if (baristaSoberSeats.length > 0) {
        warnings.push(
          `Barista Sober & Healthy (${baristaSoberSeats.map((s) => s.name).join(', ')}): MUST get TRUE info (overrides Vortox!).`
        );
      }
      if (exemptSeats.length > 0) {
        warnings.push(
          `${exemptSeats.map((s) => s.name).join(', ')} (${exemptSeats[0].characterId === 'drunk' ? 'Drunk' : 'Marionette'}) is exempt from Vortox (Outsider/Minion — ST may give true or false info).`
        );
      }
      const normalTownsfolk = matchingSeats.filter(
        (s) =>
          !isSeatSoberAndHealthyByBarista(s) &&
          s.characterId !== 'drunk' &&
          s.characterId !== 'marionette'
      );
      if (normalTownsfolk.length > 0 || matchingSeats.length === 0) {
        warnings.push('Vortox is in play: Townsfolk abilities must yield false info.');
      }
    }

    if (xaanNightXActive && ch.team === 'townsfolk') {
      const baristaSoberSeats = matchingSeats.filter(isSeatSoberAndHealthyByBarista);
      if (baristaSoberSeats.length > 0) {
        warnings.push(
          `Barista Sober & Healthy (${baristaSoberSeats.map((s) => s.name).join(', ')}): overrides Xaan Night ${options.dayNumber ?? effectiveOutsiderCount} poisoning!`
        );
      }
      if (baristaSoberSeats.length < matchingSeats.length || matchingSeats.length === 0) {
        warnings.push(`Xaan Night ${options.dayNumber ?? effectiveOutsiderCount}: all Townsfolk are poisoned until dusk.`);
      }
    }

    if (minstrelDrunkActive && matchingSeats.some((s) => !s.isTraveller)) {
      warnings.push('Minstrel: Everyone is Drunk until dusk (non-Travellers are drunk).');
    }

    const hasEvilWaker =
      matchingSeats.length > 0
        ? matchingSeats.some((s) => s.alignment === 'evil' && s.characterId !== 'wraith')
        : ch.team === 'minion' || ch.team === 'demon';
    if (wraithAlive && hasEvilWaker && ch.id !== 'wraith') {
      warnings.push('Wraith is alive: Wraith may open eyes when evil players wake.');
    }

    if (ch.id === 'lilmonsta') {
      if (nightType === 'first') {
        warnings.push(
          suppressTeensyInfo
            ? "Lil' Monsta First Night: standard Minion/Demon Info skipped — wake all Minions together to choose babysitter (0 bluffs at 5–6p unless Toymaker)."
            : "Lil' Monsta First Night: standard Minion/Demon Info skipped — wake all Minions together to choose babysitter and show 3 not-in-play bluffs."
        );
      }
      if (poppyGrowerAlive) {
        warnings.push(
          "Poppy Grower jinx: Do NOT wake Minions together — wake them one by one until one chooses to babysit Lil' Monsta."
        );
      }
      if (magicianAlive) {
        warnings.push(
          "Magician jinx: Magician chooses which Minion babysits Lil' Monsta (or Storyteller chooses per script jinx)."
        );
      }
      if (hasScarletWomanAlive && aliveNonTravellers >= 5) {
        warnings.push(
          "Scarlet Woman jinx (5+ non-Travellers alive): if Lil' Monsta holder dies, Scarlet Woman MUST babysit Lil' Monsta."
        );
      }
    }

    if (ch.id === 'spy' || ch.id === 'widow') {
      if (poppyGrowerAlive) {
        warnings.push(
          `Poppy Grower jinx: Poppy Grower is alive & sober — ${ch.name} does NOT see the Grimoire!`
        );
      }
      if (magicianAlive) {
        warnings.push(
          `Magician jinx: When ${ch.name} sees the Grimoire, the Demon and Magician's character tokens are removed.`
        );
      }
      if (seats.some((s) => s.characterId === 'damsel')) {
        warnings.push(
          `Damsel jinx: Because ${ch.name} is (or has been) in play, the Damsel is poisoned.`
        );
      }
    }

    if (ch.id === 'fearmonger' && vizierInPlay) {
      warnings.push(
        'Vizier + Fearmonger jinx: The Vizier wakes with the Fearmonger, learns who they choose, and cannot immediately execute that player.'
      );
    }

    if (ch.id === 'wraith' && seats.some((s) => s.characterId === 'magician' && !s.isDead)) {
      warnings.push(
        'Magician jinx: After each execution, the living Magician may publicly guess a living player as Wraith (if correct, Demon must choose Wraith tonight).'
      );
    }

    if (ch.id === 'alhadikhia' && nightType === 'other') {
      const livingAlHads = seats.filter((s) => s.characterId === 'alhadikhia' && !s.isDead);
      if (livingAlHads.length >= 2) {
        warnings.push(
          'Scarlet Woman jinx: There are two living Al-Hadikhias — the Scarlet Woman Al-Hadikhia becomes the Scarlet Woman again!'
        );
      }
      if (mastermindAlive) {
        warnings.push(
          'Mastermind jinx: If Al-Hadikhia died by execution while Mastermind is alive, Al-Hadikhia chooses 3 good players tonight (if all 3 choose to live, evil wins; otherwise good wins).'
        );
      }
      if (
        options.nominations &&
        options.executedTodayIndex !== undefined &&
        options.executedTodayIndex !== null &&
        options.executedDiedToday !== false
      ) {
        const nomDay = options.nominationDay ?? Math.max(1, (options.dayNumber ?? 2) - 1);
        const princessIndices = new Set(
          seats.filter((s) => s.characterId === 'princess').map((s) => s.index)
        );
        if (
          princessIndices.size > 0 &&
          options.nominations.some(
            (nom) =>
              nom.day === nomDay &&
              princessIndices.has(nom.nominatorIndex) &&
              nom.nomineeIndex === options.executedTodayIndex
          )
        ) {
          warnings.push(
            "Princess jinx: Princess nominated & executed today's kill — no one dies to Al-Hadikhia tonight (if Princess's 1st day)!"
          );
        }
      }
    }

    if ((ch.id === 'leviathan' || ch.id === 'riot') && nightType === 'other') {
      const targetIds =
        ch.id === 'leviathan'
          ? ['banshee', 'ravenkeeper', 'sage']
          : ['banshee', 'farmer', 'ravenkeeper', 'sage'];
      const present = targetIds
        .filter((tid) => scriptSet.has(tid))
        .map((tid) => resolveCharacter(tid, customChars)?.name ?? tid);
      if (present.length > 0) {
        warnings.push(
          `${ch.name} jinx (${present.join('/')}): Choose 1 alive good player (different to previous nights) — Banshee dies & gains ability; others use ability without dying.`
        );
      }
    }

    if (ch.id === 'boffin') {
      const boffinDemons = seats.filter(
        (s) =>
          (resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
            s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')) &&
          Boolean(s.abilityCharacterId)
      );
      for (const bd of boffinDemons) {
        const abId = bd.abilityCharacterId!;
        const abName = resolveCharacter(abId, customChars)?.name ?? abId;
        if (['drunk', 'heretic', 'ogre', 'politician'].includes(abId)) {
          warnings.push(
            `Boffin jinx: The Demon (${bd.name}) cannot have the ${abName} ability!`
          );
        } else if (['cultleader', 'goon'].includes(abId)) {
          warnings.push(
            `Boffin jinx: ${bd.name} (${abName}) cannot turn good due to this ability.`
          );
        }
      }
    }

    if (ch.id === 'alchemist') {
      for (const alc of matchingSeats) {
        if (alc.characterId !== 'alchemist' || !alc.abilityCharacterId) continue;
        const abId = alc.abilityCharacterId;
        if (abId === 'boffin') {
          warnings.push(
            'Alchemist-Boffin jinx: Alchemist does NOT learn what ability the Demon has.'
          );
        } else if (abId === 'spy' || abId === 'widow' || abId === 'wraith') {
          const mName = resolveCharacter(abId, customChars)?.name ?? abId;
          warnings.push(
            `Alchemist-${mName} jinx: No ${mName} ability & ${mName} is in play; after each execution, living Alchemist may publicly guess a living player as ${mName} (if right, Demon must choose ${mName} tonight).`
          );
        } else if (abId === 'mastermind') {
          warnings.push(
            'Alchemist-Mastermind jinx: No Mastermind ability & Mastermind is not in play.'
          );
        } else if (abId === 'marionette') {
          warnings.push(
            'Alchemist-Marionette jinx: No Marionette ability & Marionette is in play.'
          );
        }
      }
    }

    if (ch.id === 'lleech' && nightType === 'other' && mastermindAlive) {
      warnings.push(
        'Mastermind jinx: If the Lleech host died by execution while Mastermind is alive, the Lleech lives for the Mastermind day but loses their ability.'
      );
    }

    if (ch.id === 'vigormortis' && nightType === 'other' && mastermindAlive) {
      warnings.push(
        'Mastermind jinx: A Mastermind who has their ability keeps it if the Vigormortis dies.'
      );
    }

    if (ch.id === 'marionette' && magicianAlive) {
      warnings.push(
        'Magician jinx: Magician is alive — Demon does NOT learn which neighbor is the Marionette.'
      );
    }

    if (ch.id === 'snitch' && seats.some((s) => s.characterId === 'marionette')) {
      warnings.push(
        'Marionette jinx: Marionette does NOT receive 3 Snitch bluffs — give the Demon 3 extra bluffs instead.'
      );
    }

    if (ch.id === 'summoner') {
      if (
        matchingSeats.some(
          (s) => s.characterId === 'alchemist' && s.abilityCharacterId === 'summoner'
        )
      ) {
        warnings.push(
          'ST Ref (Alchemist-Summoner jinx): No bluffs; chooses which Demon (Storyteller picks player). If Alchemist dies before summoning, Evil wins!'
        );
      }
      if (nightType === 'other') {
        if (options.dayNumber === 3) {
          warnings.push('Night 3: Summoner must choose a player to become an evil Demon tonight.');
        } else if (options.dayNumber === 2 && hasPukkaOnScript) {
          warnings.push('Night 2 (Pukka jinx): Summoner may summon the Pukka tonight.');
        }
      }
    }

    if (ch.id === 'riot' && nightType === 'other' && options.dayNumber === 3) {
      warnings.push('Night 3: Wake all Minions and show "You are" + Riot token.');
    }

    if (ch.id === 'plaguedoctor' && nightType === 'other' && matchingSeats.some((s) => s.isDead)) {
      const pdJinxMinions = [
        'eviltwin',
        'boomdandy',
        'baron',
        'marionette',
        'fearmonger',
        'goblin',
        'scarletwoman',
        'spy',
        'wraith',
      ]
        .filter((mid) => scriptSet.has(mid))
        .map((mid) => resolveCharacter(mid, customChars)?.name ?? mid);
      if (pdJinxMinions.length > 0) {
        warnings.push(
          `Plague Doctor jinxes on script (${pdJinxMinions.join(', ')}): check Djinn rules before granting Storyteller ability.`
        );
      }
    }

    if (
      ch.id === 'boffin' ||
      ch.id === 'alchemist' ||
      ch.id === 'cannibal' ||
      ch.id === 'plaguedoctor' ||
      ch.id === 'apprentice'
    ) {
      warnings.push("Remember to wake this player (or the Demon for Boffin) at their granted ability's night timing.");
    }

    if ((ch.id === 'imp' || ch.id === 'scarletwoman') && nightType === 'other' && hasScarletWomanAlive) {
      warnings.push(
        aliveNonTravellers >= 5
          ? `Scarlet Woman ACTIVE (${aliveNonTravellers} non-Travellers alive): ${ch.id === 'imp' ? 'Imp self-kill MUST star-pass to Scarlet Woman.' : 'becomes the Demon if the Demon dies.'}`
          : `Scarlet Woman OFFLINE (${aliveNonTravellers} non-Travellers alive; requires 5+ non-Travellers).`
      );
    }

    if (ch.id === 'witch' && nightType === 'other') {
      const aliveTotal = seats.filter((s) => !s.isDead).length;
      if (aliveTotal <= 3) {
        warnings.push(
          `Witch OFFLINE (${aliveTotal} players alive — Witch loses ability when 3 or fewer live).`
        );
      }
    }

    if (ch.id === 'lycanthrope' && nightType === 'other') {
      const fauxSeat = seats.find((s) =>
        s.reminders.some((r) => r.label.toLowerCase().includes('faux paw'))
      );
      if (!fauxSeat) {
        warnings.push('Lycanthrope: No Faux Paw token placed — assign Faux Paw to a living Good player.');
      } else if (fauxSeat.isDead || fauxSeat.alignment === 'evil') {
        warnings.push(
          `Lycanthrope: Faux Paw is on ${fauxSeat.name} (${fauxSeat.isDead ? 'dead' : 'evil'}) — move Faux Paw to another living Good player!`
        );
      }
    }

    if (ch.id === 'vortox' && seats.some((s) => s.characterId === 'banshee')) {
      warnings.push(
        'Vortox + Banshee jinx: if the Demon kills the Banshee, players STILL learn that the Banshee has died!'
      );
    }

    if (ch.id === 'chambermaid') {
      warnings.push(
        'Chambermaid counts Drunk/Lunatic/droisoned wakeups; does NOT count Minion Info, Demon Info, or Al-Hadikhia victim wakeups.'
      );
      if (scriptSet.has('mathematician')) {
        warnings.push(
          'Mathematician jinx: Chambermaid CAN detect if the Mathematician will wake tonight.'
        );
      }
    }

    if (ch.id === 'hermit') {
      const inherited = scriptCharacterIds
        .filter((sid) => sid !== 'hermit' && resolveCharacter(sid, customChars)?.team === 'outsider')
        .map((sid) => resolveCharacter(sid, customChars)?.name ?? sid);
      if (inherited.length > 0) {
        warnings.push(`Hermit inherits all script Outsider abilities & jinxes: ${inherited.join(', ')}.`);
      }
    }

    if (ch.id === 'villageidiot') {
      const viCount = seats.filter((s) => s.characterId === 'villageidiot').length;
      if (viCount === 1) {
        warnings.push('Only 1 Village Idiot in play: guaranteed sober (do not mark Drunk).');
      } else if (viCount > 1) {
        warnings.push(`${viCount} Village Idiots in play: ensure exactly 1 extra copy is marked Drunk.`);
      }
    }

    if (ch.id === 'lunatic') {
      if (nightType === 'first' && suppressTeensyInfo) {
        warnings.push(
          'ST Ref (5–6p Teensyville): skip fake Minions & 3 bluffs for the Lunatic (unless Toymaker is active).'
        );
      }
      for (const s of matchingSeats) {
        if (s.characterId === 'lunatic' && s.perceivedCharacterId) {
          const perceived = resolveCharacter(s.perceivedCharacterId, customChars);
          if (nightType === 'first' && perceived?.firstNightReminder) {
            warnings.push(
              `${s.name} thinks they are ${perceived.name}: also run ${perceived.name}'s Night 1 action for the Lunatic (then show real Demon their choice).`
            );
          } else if (nightType === 'other' && perceived) {
            warnings.push(
              `${s.name} thinks they are ${perceived.name}: prompt as ${perceived.name} and show the real Demon who the Lunatic chose.`
            );
          }
        }
      }
    }

    for (const s of matchingSeats) {
      if (ch.id === 'poppygrower' && nightType === 'other') {
        if (s.isDead) {
          warnings.push(
            `ST Ref: ${s.name} is Dead — if Poppy Grower died today/tonight, wake Evil players to learn each other!`
          );
        } else {
          warnings.push(
            `ST Ref: ${s.name} is still alive — only wakes on the night they die.`
          );
        }
      } else if (s.isDead) {
        const hasDeadAbility = s.reminders.some((r) => r.label.toLowerCase() === 'has ability');
        if (s.characterId === 'zombuul') {
          warnings.push(`${s.name} registers as Dead (Zombuul still wakes if nobody died today)`);
        } else if (ON_DEATH_TRIGGER_IDS.has(ch.id) && nightType === 'other') {
          warnings.push(
            `ST Ref: ${s.name} is Dead — resolve their on-death trigger if they died today/tonight.`
          );
        } else if (hasDeadAbility) {
          warnings.push(`${s.name} is Dead (Has Ability: still wakes)`);
        } else {
          warnings.push(`${s.name} is Dead`);
        }
      }
      if (s.reminders.some((r) => r.label.toLowerCase() === 'no ability')) {
        warnings.push(`${s.name} has No Ability (already used or removed by Preacher)`);
      }
      if (s.characterId === 'drunk') {
        warnings.push(`${s.name} is the Drunk (give false/arbitrary info)`);
      }
      if (s.characterId === 'marionette' && ch.id !== 'marionette') {
        warnings.push(`${s.name} is the Marionette (give false/arbitrary info)`);
      }
      if (s.characterId === 'lunatic' && ch.id !== 'lunatic') {
        warnings.push(`${s.name} is the Lunatic (thinks they are ${ch.name}; fake action)`);
      }
      if (s.abilityCharacterId === ch.id && s.characterId !== ch.id) {
        const hostChar = resolveCharacter(s.characterId, customChars);
        const hostName = hostChar?.name ?? s.characterId;
        warnings.push(`ST Ref: ${s.name} (${hostName}) wakes via granted ${ch.name} ability.`);
        const boffinAlive = seats.some(
          (x) => x.characterId === 'boffin' && !x.isDead && !isSeatDroisoned(x)
        );
        if (hostChar?.team === 'demon' && boffinAlive) {
          warnings.push(
            `ST Ref (Boffin): ${s.name}'s Boffin ability (${ch.name}) works EVEN IF the Demon is drunk or poisoned.`
          );
        }
      }
      if (isSeatSoberAndHealthyByBarista(s)) {
        warnings.push(`${s.name} is Barista Sober & Healthy`);
      } else {
        const hasPoison = s.reminders.some((r) => r.label.toLowerCase().includes('poison'));
        if (hasPoison) {
          warnings.push(`${s.name} is Poisoned`);
        }
        const hasDrunk = s.reminders.some((r) => {
          const l = r.label.toLowerCase();
          return l !== 'is the drunk' && l.includes('drunk');
        });
        if (hasDrunk) {
          warnings.push(`${s.name} is Drunk`);
        }
      }
    }

    // Auto-computed ST reference hints
    const refHints = computeReferenceHints(ch.id, nightType, matchingSeats, seats, customChars, options);
    warnings.push(...refHints);

    return warnings;
  };

  const steps: NightStep[] = [];
  const GRANTED_ABILITY_OTHER_NIGHT = new Set(['boffin', 'alchemist', 'apprentice']);

  for (const id of order) {
    if (id in META_STEPS) {
      if (id === 'minioninfo') {
        if (suppressTeensyInfo || hasTor || (hasAtheist && !hasEvilInPlay)) continue;
        if (hasLilMonsta && !hasDemonInPlay) continue;
      }
      if (id === 'demoninfo') {
        if (suppressTeensyInfo || hasTor || (hasAtheist && !hasEvilInPlay)) continue;
        if (hasSummoner && !hasDemonInPlay) continue;
        if (hasLilMonsta && !hasDemonInPlay) continue;
      }

      const meta = META_STEPS[id];
      const warnings: string[] = [];

      if (id === 'dusk' && nightType === 'first') {
        const nd = findNoDashiiTownsfolkNeighbors(seats, customChars);
        if (nd && nd.poisonedSeatIndices.length > 0) {
          const targetNames = nd.poisonedSeatIndices
            .map((idx) => `#${idx + 1} ${seats[idx].name}`)
            .join(' & ');
          warnings.push(
            `No Dashii Night 1 setup: place Poisoned on nearest Townsfolk neighbors (${targetNames}) before Townsfolk wake.`
          );
        }
        if (seats.some((s) => s.characterId === 'puzzlemaster' && !s.isDead)) {
          const hasPuzDrunk = seats.some((s) =>
            s.reminders.some(
              (r) => r.sourceCharacterId === 'puzzlemaster' && r.label.toLowerCase().includes('drunk')
            )
          );
          if (!hasPuzDrunk) {
            warnings.push(
              'Puzzlemaster Night 1 setup: mark 1 player permanently Drunk (stays drunk even if Puzzlemaster dies).'
            );
          }
        }
        if (seats.some((s) => s.characterId === 'goon' && !s.isDead)) {
          warnings.push(
            'Goon is alive: the 1st player to actively choose Goon tonight becomes Drunk until dusk and flips Goon to their alignment.'
          );
        }
        if (vizierInPlay) {
          if (scriptSet.has('investigator') || scriptSet.has('alsaahir')) {
            warnings.push(
              'Vizier jinx (Investigator/Alsaahir on script): Do NOT publicly declare the Vizier is in play.'
            );
          }
          if (seats.some((s) => s.characterId === 'magician')) {
            warnings.push(
              'Vizier + Magician jinx: Magician has no ability while Vizier is in play, and is immune to the Vizier.'
            );
          }
        }
      }

      if (id === 'dusk' && nightType === 'other') {
        for (const s of seats) {
          for (const rem of s.reminders) {
            const lower = rem.label.toLowerCase();
            if (lower === 'is the drunk' || lower === 'is the marionette') continue;
            const src = rem.sourceCharacterId ?? '';

            // Po's 3 Attacks NEVER clears at Dusk
            if (src === 'po' && lower.includes('3 attacks')) continue;
            // Pukka's Poisoned kills tonight — do NOT clear at Dusk!
            if (src === 'pukka' && lower.includes('poison')) {
              warnings.push(`Pukka target: ${s.name} (${rem.label}) — do NOT clear at Dusk (dies on Pukka's step tonight).`);
              continue;
            }

            // Dead-source lingering effect cleanup (must run BEFORE Courtier countdown; excludes Sweetheart & Puzzlemaster!)
            const isDeadSourceCleanableLabel =
              lower.includes('poison') ||
              lower.includes('drunk') ||
              (src === 'preacher' && (lower.includes('sermon') || lower.includes('no ability'))) ||
              (src === 'witch' && lower.includes('cursed')) ||
              (src === 'fearmonger' && lower.includes('fear')) ||
              ((src === 'cerenovus' || src === 'harpy') &&
                (lower.includes('mad') || lower === '2nd'));
            if (DEAD_SOURCE_CLEANUP_IDS.has(src) && isDeadSourceCleanableLabel) {
              const sourceSeats = seats.filter((x) => x.characterId === src);
              if (sourceSeats.length > 0 && sourceSeats.every((x) => x.isDead)) {
                const srcName = resolveCharacter(src, customChars)?.name ?? src;
                warnings.push(`Dead source (${srcName}): clear lingering ${rem.label} on ${s.name}.`);
                continue;
              }
            }

            // Courtier countdown (alive Courtier)
            if (src === 'courtier' && lower.includes('drunk')) {
              warnings.push(`Courtier countdown: ${s.name} (${rem.label}) — decrement Drunk 3 → 2 → 1 (expires on 3rd dusk).`);
              continue;
            }

            // True dusk-expiring effects
            if (
              DUSK_EXPIRING_SOURCES.has(src) ||
              GENERIC_DUSK_LABELS.some((k) => lower.includes(k))
            ) {
              warnings.push(`Check dusk reminder: ${s.name} (${rem.label})`);
            }
          }

          if (s.madCharacterId && s.characterId !== 'pixie') {
            const madChar = resolveCharacter(s.madCharacterId, customChars);
            const cerSeats = seats.filter((x) => x.characterId === 'cerenovus');
            if (cerSeats.length > 0 && cerSeats.every((x) => x.isDead)) {
              warnings.push(
                `Dead source (Cerenovus): clear lingering Mad as ${madChar?.name ?? s.madCharacterId} on ${s.name}.`
              );
            } else {
              warnings.push(
                `Check madness: ${s.name} (Mad as ${madChar?.name ?? s.madCharacterId})`
              );
            }
          }

          if (
            s.abilityCharacterId &&
            (resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
              s.reminders.some((r) => r.label.toLowerCase() === 'is the demon'))
          ) {
            const bofSeats = seats.filter((x) => x.characterId === 'boffin');
            if (bofSeats.length > 0 && bofSeats.every((x) => x.isDead)) {
              const abName = resolveCharacter(s.abilityCharacterId, customChars)?.name ?? s.abilityCharacterId;
              warnings.push(
                `Dead source (Boffin): clear lingering granted ability (${abName}) on ${s.name}.`
              );
            }
          }
        }
        if (seats.some((s) => s.characterId === 'puzzlemaster' && !s.isDead)) {
          const hasPuzDrunk = seats.some((s) =>
            s.reminders.some(
              (r) => r.sourceCharacterId === 'puzzlemaster' && r.label.toLowerCase().includes('drunk')
            )
          );
          if (!hasPuzDrunk) {
            warnings.push(
              'Puzzlemaster Night 1 setup: mark 1 player permanently Drunk (stays drunk even if Puzzlemaster dies).'
            );
          }
        }
        if (seats.some((s) => s.characterId === 'goon' && !s.isDead)) {
          warnings.push(
            'Goon is alive: the 1st player to actively choose Goon tonight becomes Drunk until dusk and flips Goon to their alignment.'
          );
        }
        if (vizierInPlay) {
          if (scriptSet.has('investigator') || scriptSet.has('alsaahir')) {
            warnings.push(
              'Vizier jinx (Investigator/Alsaahir on script): Do NOT publicly declare the Vizier is in play.'
            );
          }
          if (seats.some((s) => s.characterId === 'magician')) {
            warnings.push(
              'Vizier + Magician jinx: Magician has no ability while Vizier is in play, and is immune to the Vizier.'
            );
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
      if ((id === 'minioninfo' || id === 'demoninfo') && wraithAlive) {
        warnings.push('Wraith is alive: Wraith may open eyes when evil players wake.');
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

    let reminderText = nightType === 'first' ? ch.firstNightReminder : ch.otherNightReminder;
    const isGrantedOtherNight =
      nightType === 'other' &&
      !reminderText &&
      GRANTED_ABILITY_OTHER_NIGHT.has(id);

    if (isGrantedOtherNight) {
      reminderText = "Wake this player (or the Demon for Boffin) at their granted ability's night timing.";
    }
    if (!reminderText) continue;

    const matchingSeats = seats.filter(
      (s) =>
        s.characterId === id ||
        s.abilityCharacterId === id ||
        ((s.characterId === 'drunk' || s.characterId === 'marionette') &&
          s.perceivedCharacterId === id) ||
        (nightType === 'first' &&
          s.characterId === 'lunatic' &&
          s.perceivedCharacterId === id &&
          ch.team === 'demon')
    );

    const isFabledOrLoricActive = fabledIds.includes(id);
    const isLilMonstaActive = id === 'lilmonsta' && hasLilMonsta;

    if (inPlayOnly) {
      if (matchingSeats.length === 0 && !isFabledOrLoricActive && !isLilMonstaActive) continue;
    } else {
      if (!scriptSet.has(id) && matchingSeats.length === 0) continue;
    }

    steps.push({
      id: ch.id,
      title: ch.name,
      reminder: reminderText,
      team: ch.team,
      seats: matchingSeats,
      warnings: buildCharacterWarnings(ch, matchingSeats),
    });
  }

  // Bone Collector Other-Night injection for dead First-Night-Only seats with "Has Ability"
  // (Exclude Vigormortis's 'Has Ability' on Minions so Evil Twin/Widow/Vizier don't spuriously inject!)
  if (nightType === 'other') {
    for (const s of seats) {
      if (!s.isDead) continue;
      const hasBoneCollectorAbility = s.reminders.some(
        (r) =>
          r.label.toLowerCase() === 'has ability' &&
          r.sourceCharacterId !== 'vigormortis'
      );
      if (!hasBoneCollectorAbility) continue;
      const effectiveIds: string[] = [];
      if (s.abilityCharacterId) effectiveIds.push(s.abilityCharacterId);
      const baseEffectiveId =
        (s.characterId === 'drunk' || s.characterId === 'marionette') && s.perceivedCharacterId
          ? s.perceivedCharacterId
          : s.characterId;
      if (!effectiveIds.includes(baseEffectiveId)) effectiveIds.push(baseEffectiveId);

      for (const effectiveId of effectiveIds) {
        const ch = resolveCharacter(effectiveId, customChars);
        if (!ch || !ch.firstNightReminder || ch.otherNightReminder) continue;
        if (steps.some((st) => st.id === ch.id)) continue;

        const dawnIdx = steps.findIndex((st) => st.id === 'dawn');
        const step: NightStep = {
          id: ch.id,
          title: `${ch.name} (Bone Collector)`,
          reminder: ch.firstNightReminder,
          team: ch.team,
          seats: [s],
          warnings: buildCharacterWarnings(ch, [s], true),
        };
        if (dawnIdx >= 0) steps.splice(dawnIdx, 0, step);
        else steps.push(step);
      }
    }
  }

  // Granted-ability roles (boffin, alchemist, apprentice) on Other Nights when in play (or perceived by Drunk/Marionette)
  if (nightType === 'other') {
    for (const gid of GRANTED_ABILITY_OTHER_NIGHT) {
      if (steps.some((st) => st.id === gid)) continue;
      const matchingSeats = seats.filter(
        (s) =>
          s.characterId === gid ||
          ((s.characterId === 'drunk' || s.characterId === 'marionette') &&
            s.perceivedCharacterId === gid)
      );
      if (matchingSeats.length === 0) continue;
      const ch = resolveCharacter(gid, customChars);
      if (!ch) continue;
      const dawnIdx = steps.findIndex((st) => st.id === 'dawn');
      const step: NightStep = {
        id: ch.id,
        title: ch.name,
        reminder: "Wake this player (or the Demon for Boffin) at their granted ability's night timing.",
        team: ch.team,
        seats: matchingSeats,
        warnings: buildCharacterWarnings(ch, matchingSeats),
      };
      if (dawnIdx >= 0) steps.splice(dawnIdx, 0, step);
      else steps.push(step);
    }
  }

  // Append any inline custom characters (including active custom Fabled/Loric) that wake and aren't in the static night order array
  for (const custom of customChars) {
    const reminder = nightType === 'first' ? custom.firstNightReminder : custom.otherNightReminder;
    if (!reminder || steps.some((s) => s.id === custom.id)) continue;
    const matchingSeats = seats.filter(
      (s) =>
        s.characterId === custom.id ||
        s.abilityCharacterId === custom.id ||
        ((s.characterId === 'drunk' || s.characterId === 'marionette') &&
          s.perceivedCharacterId === custom.id)
    );
    const isActiveCustomModifier =
      (custom.team === 'fabled' || custom.team === 'loric') && fabledIds.includes(custom.id);
    if (inPlayOnly && matchingSeats.length === 0 && !isActiveCustomModifier) continue;
    const dawnIdx = steps.findIndex((s) => s.id === 'dawn');
    const step: NightStep = {
      id: custom.id,
      title: custom.name,
      reminder,
      team: custom.team,
      seats: matchingSeats,
      warnings: buildCharacterWarnings(custom, matchingSeats),
    };
    if (dawnIdx >= 0) steps.splice(dawnIdx, 0, step);
    else steps.push(step);
  }

  return steps;
}
