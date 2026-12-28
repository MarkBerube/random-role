import { useEffect, useState } from 'react';
import { AlertTriangle, Flame, Gavel, Shield, Skull, Trash2, UserX } from 'lucide-react';
import { resolveCharacter } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { computeVoteWeight, isSeatDroisoned } from '../../state/gameReducer';
import { ModalSheet } from '../ui/ModalSheet';

interface NominationsDrawerProps {
  open: boolean;
  onClose: () => void;
}

const STORYTELLER_NOMINEE_VALUE = -1;

export function NominationsDrawer({ open, onClose }: NominationsDrawerProps) {
  const { state, dispatch } = useGame();
  const [mode, setMode] = useState<'nominate' | 'exile'>('nominate');
  const [nominatorIndex, setNominatorIndex] = useState(1);
  const [nomineeIndex, setNomineeIndex] = useState(0);
  const [voters, setVoters] = useState<number[]>([]);
  const [legionOverride, setLegionOverride] = useState(false);
  const [exileTargetIndex, setExileTargetIndex] = useState<number>(0);
  const [exileSupporters, setExileSupporters] = useState<number[]>([]);

  const aliveTravellers = state.seats.filter((s) => s.isTraveller && !s.isDead);
  const aliveTravellersKey = aliveTravellers.map((t) => t.index).join(',');
  const hasAtheistOnScript = Boolean(state.activeScript?.characterIds.includes('atheist'));

  const isEmpoweredBanshee = (seatIndex: number) => {
    const s = state.seats[seatIndex];
    if (!s) return false;
    return (
      s.characterId === 'banshee' &&
      s.isDead &&
      !isSeatDroisoned(s) &&
      s.reminders.some((r) => r.label.toLowerCase() === 'has ability')
    );
  };

  const aliveCount = state.seats.filter((s) => !s.isDead).length;
  const hasAliveVoudon = state.seats.some(
    (s) => s.characterId === 'voudon' && !s.isDead && !isSeatDroisoned(s)
  );
  const hasAliveLegion = state.seats.some(
    (s) => s.characterId === 'legion' && !s.isDead && !isSeatDroisoned(s)
  );
  const votesNeeded = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);
  const exileSupportNeeded = Math.ceil(state.seats.length / 2);

  // Reset draft voters/supporters on drawer close or day change
  useEffect(() => {
    if (!open) {
      setVoters([]);
      setExileSupporters([]);
      setLegionOverride(false);
    }
  }, [open, state.dayNumber]);

  // Keep selections valid across swaps, Traveller joins/leaves, death, and Voudon changes
  useEffect(() => {
    const maxIdx = Math.max(0, state.seats.length - 1);

    // Ensure nominator is eligible (alive or empowered dead Banshee)
    const curNominator = state.seats[nominatorIndex];
    const nominatorEligible =
      Boolean(curNominator) && (!curNominator.isDead || isEmpoweredBanshee(curNominator.index));
    if (!nominatorEligible) {
      const firstEligible = state.seats.find((s) => !s.isDead || isEmpoweredBanshee(s.index));
      if (firstEligible && firstEligible.index !== nominatorIndex) {
        setNominatorIndex(firstEligible.index);
      }
    }

    // Ensure nominee is a valid non-Traveller (or Storyteller when Atheist is on script)
    if (
    selectedNominator &&
    selectedNominator.characterId === 'princess' &&
    !selectedNominator.isDead &&
    state.dayNumber === 1
  ) {
    triggerAlerts.push(
      `Princess (1st day): if ${selectedNominee?.name ?? 'the nominee'} is executed & dies, the Demon does NOT kill tonight!`
    );
  }
  if (
    selectedNominator?.characterId === 'fearmonger' &&
    selectedNominee?.reminders.some((r) => r.label.toLowerCase().includes('fear'))
  ) {
    triggerAlerts.push(
      `Fearmonger nominating Fear target (${selectedNominee.name}): if executed, ${selectedNominee.alignment === 'good' ? 'Good' : 'Evil'} loses immediately!`
    );
  }
  if (selectedNominator?.characterId === 'leviathan' && selectedNominee) {
    if (selectedNominee.characterId === 'soldier' && !isSeatDroisoned(selectedNominee)) {
      triggerAlerts.push(
        'Leviathan + Soldier jinx: if the Leviathan nominates and executes the Soldier, GOOD wins immediately!'
      );
    }
    if (
      selectedNominee.reminders.some(
        (r) =>
          (r.sourceCharacterId === 'monk' || r.sourceCharacterId === 'innkeeper') &&
          (r.label.toLowerCase().includes('safe') || r.label.toLowerCase().includes('protected'))
      )
    ) {
      triggerAlerts.push(
        'Leviathan + Monk/Innkeeper jinx: if the Leviathan nominates and executes a protected player, GOOD wins immediately!'
      );
    }
    if (
      selectedNominee.reminders.some(
        (r) => r.sourceCharacterId === 'exorcist' && r.label.toLowerCase().includes('chosen')
      )
    ) {
      triggerAlerts.push(
        'Leviathan + Exorcist jinx: if the Leviathan nominates and executes the Exorcist-chosen player, GOOD wins immediately!'
      );
    }
  }
  if (nomineeIndex === STORYTELLER_NOMINEE_VALUE) {
      if (!hasAtheistOnScript) {
        const firstNonTrav = state.seats.find((s) => !s.isTraveller);
        setNomineeIndex(firstNonTrav?.index ?? 0);
      }
    } else {
      const curNominee = state.seats[nomineeIndex];
      if (!curNominee || curNominee.isTraveller) {
        const firstNonTrav = state.seats.find((s) => !s.isTraveller);
        if (firstNonTrav && firstNonTrav.index !== nomineeIndex) {
          setNomineeIndex(firstNonTrav.index);
        } else if (nomineeIndex > maxIdx) {
          setNomineeIndex(0);
        }
      }
    }

    // Prune ineligible voters so disabled buttons never remain stuck checked
    setVoters((prev) =>
      prev.filter((idx) => {
        const s = state.seats[idx];
        if (!s) return false;
        if (hasAliveVoudon) return s.isDead || s.characterId === 'voudon';
        return !s.isDead || s.hasGhostVote || isEmpoweredBanshee(s.index);
      })
    );
    setExileSupporters((prev) => prev.filter((v) => v >= 0 && v <= maxIdx));

    if (aliveTravellers.length > 0 && !aliveTravellers.some((t) => t.index === exileTargetIndex)) {
      setExileTargetIndex(aliveTravellers[0].index);
    }
    if (aliveTravellers.length === 0 && mode === 'exile') {
      setMode('nominate');
    }
  }, [
    state.seats,
    nominatorIndex,
    nomineeIndex,
    aliveTravellersKey,
    exileTargetIndex,
    mode,
    hasAliveVoudon,
    hasAtheistOnScript,
  ]);

  const todayNoms = state.nominations.filter((n) => n.day === state.dayNumber);
  const onTheBlock = todayNoms.find((n) => n.isOnTheBlock);
  const nomCountsByNominator = new Map<number, number>();
  for (const n of todayNoms) {
    if (n.nominatorIndex >= 0) {
      nomCountsByNominator.set(
        n.nominatorIndex,
        (nomCountsByNominator.get(n.nominatorIndex) ?? 0) + 1
      );
    }
  }
  const alreadyBeenNominated = new Set(
    todayNoms.filter((n) => !n.isStorytellerTarget).map((n) => n.nomineeIndex)
  );

  const hasFerryman = state.activeFabledIds.includes('ferryman');
  const hasSpentGhostVotes = state.seats.some((s) => s.isDead && !s.hasGhostVote);

  const votingRuleNotes: string[] = [];
  if (hasAliveVoudon) {
    votingRuleNotes.push(
      'Voudon in play: only Voudon & dead players may vote (no 50% majority needed, dead keep vote tokens).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'bureaucrat' && !s.isDead && !isSeatDroisoned(s))) {
    votingRuleNotes.push('Bureaucrat in play: player marked "3 Votes" counts as 3 votes.');
  }
  if (state.seats.some((s) => s.characterId === 'thief' && !s.isDead && !isSeatDroisoned(s))) {
    votingRuleNotes.push('Thief in play: player marked "Negative Vote" counts negatively.');
  }
  if (state.seats.some((s) => s.characterId === 'zealot' && !s.isDead) && aliveCount >= 5) {
    votingRuleNotes.push('Zealot in play (5+ alive): must vote on every nomination.');
  }
  if (state.seats.some((s) => s.characterId === 'butler' && !s.isDead)) {
    const masterSeat = state.seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'master')
    );
    votingRuleNotes.push(
      `Butler in play${masterSeat ? ` (Butler's Master: #${masterSeat.index + 1} ${masterSeat.name})` : ''}: keep Butler clickable — if Butler accidentally votes without their Master, still tally the vote so as not to expose them.`
    );
  }
  if (state.seats.some((s) => s.characterId === 'banshee' && s.isDead && !isSeatDroisoned(s))) {
    votingRuleNotes.push(
      'Banshee (killed by Demon with Has Ability): may nominate twice per day and vote twice (x2) without spending a ghost vote.'
    );
  }
  if (state.seats.some((s) => s.characterId === 'bishop' && !s.isDead)) {
    votingRuleNotes.push(
      'Bishop in play: only the Storyteller may nominate (at least 1 opposing player must be nominated each day).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'butcher' && !s.isDead)) {
    votingRuleNotes.push('Butcher in play: after the 1st execution today, players may nominate again for a 2nd execution.');
  }
  if (state.seats.some((s) => s.characterId === 'judge' && !s.isDead)) {
    votingRuleNotes.push('Judge in play: once per game, may force another player\'s nomination to pass or fail.');
  }
  if (state.seats.some((s) => s.characterId === 'gunslinger' && !s.isDead)) {
    votingRuleNotes.push('Gunslinger in play: after today\'s 1st vote is tallied, Gunslinger may choose a voter to die.');
  }
  const aliveGangster = state.seats.find((s) => s.characterId === 'gangster' && !s.isDead);
  if (aliveGangster && state.seats.length >= 3) {
    const n = state.seats.length;
    let cw: (typeof state.seats)[number] | undefined;
    let ccw: (typeof state.seats)[number] | undefined;
    for (let step = 1; step < n; step++) {
      const cand = state.seats[(aliveGangster.index + step) % n];
      if (!cand.isDead) {
        cw = cand;
        break;
      }
    }
    for (let step = 1; step < n; step++) {
      const cand = state.seats[(aliveGangster.index - step + n) % n];
      if (!cand.isDead) {
        ccw = cand;
        break;
      }
    }
    const nbrs = [cw, ccw]
      .filter((x): x is (typeof state.seats)[number] => Boolean(x))
      .map((x) => `#${x.index + 1} ${x.name}`);
    votingRuleNotes.push(
      `Gangster in play${nbrs.length ? ` (alive neighbors: ${nbrs.join(' & ')})` : ''}: once per day, may kill an alive neighbor if the other alive neighbor agrees.`
    );
  }
  if (state.seats.some((s) => s.characterId === 'golem' && !s.isDead)) {
    votingRuleNotes.push(
      'Golem in play: may nominate only once per game; if the nominee is not the Demon, they die immediately.'
    );
  }
  if (state.activeLoricIds.includes('bigwig')) {
    votingRuleNotes.push(
      'Big Wig active: each nominee picks a Lawyer who speaks until voting and is mad the nominee is good.'
    );
  }
  if (state.activeLoricIds.includes('godofug')) {
    votingRuleNotes.push(
      'God of Ug active: player marked "Ug Hat" speaks 1-syllable words and votes twice (x2).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'beggar' && !s.isDead)) {
    votingRuleNotes.push(
      'Beggar in play: must use a vote token to vote (dead players may donate their ghost vote to Beggar to reveal their alignment); Beggar is always sober & healthy.'
    );
  }
  if (
    state.executedTodayIndex === null &&
    state.seats.some((s) => s.characterId === 'vortox' && !s.isDead && !isSeatDroisoned(s))
  ) {
    votingRuleNotes.push(
      'Vortox in play: if NO execution happens today, Evil wins immediately!'
    );
  }
  const organGrinderSober = state.seats.some(
    (s) => s.characterId === 'organgrinder' && !s.isDead && !isSeatDroisoned(s)
  );
  const alchemistOgSober = state.seats.some(
    (s) =>
      s.characterId === 'alchemist' &&
      s.abilityCharacterId === 'organgrinder' &&
      !s.isDead &&
      !isSeatDroisoned(s)
  );
  if (organGrinderSober && alchemistOgSober) {
    votingRuleNotes.push(
      'Organ Grinder + Alchemist jinx: both are sober, so BOTH are drunk (eyes-open voting)!'
    );
  } else if (organGrinderSober || alchemistOgSober) {
    votingRuleNotes.push(
      'Organ Grinder in play: players vote with eyes closed and the vote tally is kept secret.'
    );
    if (state.seats.some((s) => s.characterId === 'butler' && !s.isDead)) {
      votingRuleNotes.push(
        'Organ Grinder + Butler jinx: Butler may raise their hand to vote, but their vote is only counted if their master voted too.'
      );
    }
    if (
      state.seats.some((s) => s.characterId === 'minstrel') &&
      state.seats.some((s) =>
        s.reminders.some((r) => {
          const l = r.label.toLowerCase();
          return l.includes('everyone') && l.includes('drunk');
        })
      )
    ) {
      votingRuleNotes.push(
        'Organ Grinder + Minstrel jinx: Organ Grinder keeps eyes-closed voting, but the Minstrel keeps their eyes open when voting.'
      );
    }
    if (
      state.seats.some(
        (s) =>
          s.characterId === 'organgrinder' &&
          s.reminders.some((r) => {
            const l = r.label.toLowerCase();
            return (
              r.sourceCharacterId === 'preacher' &&
              (l.includes('no ability') || l.includes('sermon'))
            );
          })
      )
    ) {
      votingRuleNotes.push(
        'Organ Grinder + Preacher jinx: Organ Grinder keeps eyes-closed voting, but the Preacher keeps their eyes open when voting.'
      );
    }
  }
  if (state.seats.some((s) => s.characterId === 'vizier' && !s.isDead && !isSeatDroisoned(s))) {
    votingRuleNotes.push(
      'Vizier in play: if any Good player voted on a nomination, the Vizier may force an immediate execution.'
    );
  }
  if (
    state.dayNumber === 5 &&
    state.seats.some((s) => s.characterId === 'leviathan' && !s.isDead) &&
    state.seats.some((s) => s.characterId === 'mayor' && !s.isDead && !isSeatDroisoned(s))
  ) {
    votingRuleNotes.push(
      'Leviathan + Mayor jinx (Day 5): if Leviathan and Mayor are alive on Day 5 and NO execution occurs, Good wins!'
    );
  }
  if (state.dayNumber >= 3 && state.seats.some((s) => s.characterId === 'riot' && !s.isDead)) {
    votingRuleNotes.push(
      'Riot Day 3: Minions are Riot — nominated players die immediately (no voting) and must nominate an alive player!'
    );
    if (state.seats.some((s) => s.characterId === 'mayor' && !s.isDead && !isSeatDroisoned(s))) {
      votingRuleNotes.push(
        'Riot + Mayor jinx: Mayor may choose to stop nominations — Good wins if only 1 Riot is alive, otherwise Evil wins.'
      );
    }
  }

  // Immediate nomination trigger alerts based on currently selected Nominator & Nominee
  const selectedNominator = state.seats[nominatorIndex];
  const selectedNominee = nomineeIndex >= 0 ? state.seats[nomineeIndex] : undefined;
  const triggerAlerts: string[] = [];

  if (selectedNominator?.reminders.some((r) => r.label.toLowerCase().includes('cursed'))) {
    const witchActive =
      aliveCount > 3 &&
      state.seats.some((s) => s.characterId === 'witch' && !s.isDead && !isSeatDroisoned(s));
    if (witchActive) {
      triggerAlerts.push(
        `Witch Cursed: ${selectedNominator.name} dies immediately upon nominating (before voting)!`
      );
    } else {
      triggerAlerts.push(
        `Witch Cursed (INACTIVE — 3 or fewer players live or Witch dead/droisoned): ${selectedNominator.name} does NOT die!`
      );
    }
  }
  if (
    selectedNominee &&
    selectedNominee.characterId === 'virgin' &&
    !selectedNominee.isDead &&
    !selectedNominee.reminders.some((r) => r.label.toLowerCase() === 'no ability')
  ) {
    triggerAlerts.push(
      `Virgin trigger: if ${selectedNominator?.name ?? 'the nominator'} is an alive Townsfolk (and Virgin is sober/healthy), they are executed immediately — ending nominations!`
    );
    if (selectedNominator?.characterId === 'spy') {
      triggerAlerts.push(
        'Spy + Virgin: Spy may register as a Townsfolk and trigger Virgin (executing the Spy)!'
      );
    }
  }
  if (selectedNominee?.reminders.some((r) => r.label.toLowerCase().includes('amigo'))) {
    triggerAlerts.push(
      `Gnome Amigo: nominating ${selectedNominee.name} lets the Gnome choose to kill ${selectedNominator?.name ?? 'the nominator'}!`
    );
  }
  if (
    selectedNominator &&
    selectedNominator.characterId === 'golem' &&
    !selectedNominator.isDead &&
    !selectedNominator.reminders.some((r) => r.label.toLowerCase().includes('may not nominate'))
  ) {
    triggerAlerts.push(
      `Golem nomination: if ${selectedNominee?.name ?? 'the nominee'} is NOT the Demon, they die immediately (no vote) and Golem gets "May Not Nominate".`
    );
  }
  if (
    selectedNominator &&
    selectedNominator.characterId === 'princess' &&
    !selectedNominator.isDead &&
    state.dayNumber === 1
  ) {
    triggerAlerts.push(
      `Princess (1st day): if ${selectedNominee?.name ?? 'the nominee'} is executed & dies, the Demon does NOT kill tonight!`
    );
  }
  if (
    selectedNominator?.characterId === 'fearmonger' &&
    selectedNominee?.reminders.some((r) => r.label.toLowerCase().includes('fear'))
  ) {
    triggerAlerts.push(
      `Fearmonger nominating Fear target (${selectedNominee.name}): if executed, ${selectedNominee.alignment === 'good' ? 'Good' : 'Evil'} loses immediately!`
    );
  }
  if (selectedNominator?.characterId === 'leviathan' && selectedNominee) {
    if (selectedNominee.characterId === 'soldier' && !isSeatDroisoned(selectedNominee)) {
      triggerAlerts.push(
        'Leviathan + Soldier jinx: if the Leviathan nominates and executes the Soldier, GOOD wins immediately!'
      );
    }
    if (
      selectedNominee.reminders.some(
        (r) =>
          (r.sourceCharacterId === 'monk' || r.sourceCharacterId === 'innkeeper') &&
          (r.label.toLowerCase().includes('safe') || r.label.toLowerCase().includes('protected'))
      )
    ) {
      triggerAlerts.push(
        'Leviathan + Monk/Innkeeper jinx: if the Leviathan nominates and executes a protected player, GOOD wins immediately!'
      );
    }
    if (
      selectedNominee.reminders.some(
        (r) => r.sourceCharacterId === 'exorcist' && r.label.toLowerCase().includes('chosen')
      )
    ) {
      triggerAlerts.push(
        'Leviathan + Exorcist jinx: if the Leviathan nominates and executes the Exorcist-chosen player, GOOD wins immediately!'
      );
    }
  }
  if (nomineeIndex === STORYTELLER_NOMINEE_VALUE) {
    // Per Atheist ability: executing the Storyteller wins for Good even if the Atheist is dead
    const atheistInPlay = state.seats.some((s) => s.characterId === 'atheist');
    triggerAlerts.push(
      `Storyteller nominated (Atheist script): if executed, ${atheistInPlay ? 'GOOD wins immediately (Atheist is in play)!' : 'EVIL wins immediately (Atheist is NOT in play)!'}`
    );
  }

  const weightedTally = voters.reduce((sum, idx) => {
    const voterSeat = state.seats[idx];
    return sum + (voterSeat ? computeVoteWeight(voterSeat, state.seats, state.activeLoricIds) : 1);
  }, 0);

  const onlyEvilVoted =
    hasAliveLegion &&
    voters.length > 0 &&
    voters.every((idx) => state.seats[idx]?.alignment === 'evil');

  // High-stakes alerts for whoever is currently On the Block
  const blockSeat =
    onTheBlock && !onTheBlock.isStorytellerTarget
      ? state.seats[onTheBlock.nomineeIndex]
      : undefined;
  // Check alive sober Tea Lady protection (both living neighbors are Good -> neither can die)
  const protectingTeaLady = (() => {
    if (!blockSeat || blockSeat.isDead || state.seats.length < 3) return undefined;
    const n = state.seats.length;
    for (const tl of state.seats) {
      if (tl.characterId !== 'tealady' || tl.isDead || isSeatDroisoned(tl)) continue;
      let cwSeat: (typeof state.seats)[number] | undefined;
      let ccwSeat: (typeof state.seats)[number] | undefined;
      for (let step = 1; step < n; step++) {
        const cand = state.seats[(tl.index + step) % n];
        if (!cand.isDead) {
          cwSeat = cand;
          break;
        }
      }
      for (let step = 1; step < n; step++) {
        const cand = state.seats[(tl.index - step + n) % n];
        if (!cand.isDead) {
          ccwSeat = cand;
          break;
        }
      }
      if (
        cwSeat &&
        ccwSeat &&
        cwSeat.alignment === 'good' &&
        ccwSeat.alignment === 'good' &&
        (blockSeat.index === cwSeat.index || blockSeat.index === ccwSeat.index)
      ) {
        return tl;
      }
    }
    return undefined;
  })();

  const blockIsBabysittingLilMonsta = Boolean(
    blockSeat?.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
  );
  const blockSuggestsSurvives = Boolean(
    blockSeat &&
      (blockSeat.isDead ||
        Boolean(protectingTeaLady) ||
        (blockSeat.characterId === 'fool' &&
          !blockSeat.reminders.some((r) => r.label.toLowerCase() === 'no ability')) ||
        (blockSeat.characterId === 'sailor' && !isSeatDroisoned(blockSeat)) ||
        (blockSeat.characterId === 'vizier' && !blockIsBabysittingLilMonsta) ||
        blockSeat.characterId === 'zombuul' ||
        blockSeat.characterId === 'lleech' ||
        blockSeat.reminders.some((r) => {
          const l = r.label.toLowerCase();
          return l.includes('survives execution') || l.includes('cannot die') || l.includes('safe');
        }))
  );

  const executionAlerts: string[] = [];
  if (onTheBlock?.isStorytellerTarget) {
    const atheistInPlay = state.seats.some((s) => s.characterId === 'atheist');
    executionAlerts.push(
      `Storyteller on the Block: executing the Storyteller means ${atheistInPlay ? 'GOOD wins (Atheist in play)' : 'EVIL wins (Atheist NOT in play)'}!`
    );
  }
  if (blockSeat) {
    if (protectingTeaLady) {
      executionAlerts.push(
        `Tea Lady protection: both living neighbors of ${protectingTeaLady.name} are Good — ${blockSeat.name} cannot die by execution (use Execute Survives)!`
      );
    }
    if (blockSeat.characterId === 'lleech') {
      executionAlerts.push(
        'Lleech: cannot die unless their Poisoned Host is dead (use Execute Survives)!'
      );
    }
    if (
      blockSeat.reminders.some(
        (r) => r.sourceCharacterId === 'lleech' && r.label.toLowerCase().includes('poison')
      )
    ) {
      executionAlerts.push(
        `Lleech Host on the Block: executing & killing ${blockSeat.name} also kills the Lleech (Good wins immediately)!`
      );
    }
    if (blockSeat.characterId === 'saint' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push('Saint: Good loses immediately if Saint dies by execution!');
    }
    if (
      blockSeat.characterId === 'goblin' &&
      blockSeat.reminders.some((r) => r.label.toLowerCase().includes('claimed'))
    ) {
      executionAlerts.push('Goblin (Claimed): Evil wins immediately upon execution!');
    }
    if (blockSeat.characterId === 'boomdandy') {
      executionAlerts.push(
        'Boomdandy: explodes upon execution (even if they survive!) — kill all but 3 alive players incl. Demon, then 10-to-1 countdown.'
      );
    }
    if (blockSeat.characterId === 'psychopath' && !isSeatDroisoned(blockSeat)) {
      if (blockIsBabysittingLilMonsta) {
        executionAlerts.push(
          "Psychopath + Lil' Monsta jinx: Psychopath is babysitting Lil' Monsta and DIES when executed (no roshambo)!"
        );
      } else {
        executionAlerts.push('Psychopath: plays roshambo before dying — only dies if they lose.');
      }
    }
    if (blockSeat.characterId === 'vizier') {
      if (blockIsBabysittingLilMonsta) {
        executionAlerts.push(
          "Vizier + Lil' Monsta jinx: Vizier IS babysitting Lil' Monsta and CAN die by execution!"
        );
      } else {
        executionAlerts.push(
          'Vizier: cannot die during the day (use Execute Survives)!'
        );
      }
    }
    if (blockSeat.characterId === 'klutz' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push(
        'Klutz: when they learn they died, they must publicly choose 1 alive player — if Evil, Good loses!'
      );
    }
    if (blockSeat.characterId === 'moonchild' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push(
        'Moonchild: when they learn they died, they must publicly choose 1 alive player — if Good, that player dies tonight.'
      );
    }
    if (blockSeat.characterId === 'plaguedoctor' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push(
        'Plague Doctor: if they die, the Storyteller gains a not-in-play Minion ability.'
      );
    }
    if (blockSeat.characterId === 'hatter' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push(
        'Hatter: if they die today, Minions & Demon wake tonight to choose new Minion & Demon characters.'
      );
    }
    if (blockSeat.characterId === 'barber' && !isSeatDroisoned(blockSeat)) {
      executionAlerts.push(
        'Barber: if they die today, the Demon may choose 2 players tonight to swap characters.'
      );
    }
    if (blockSeat.characterId === 'zombuul') {
      executionAlerts.push(
        'Zombuul: the 1st time they die, they live (mark Died Once / Dead shroud) and register as dead!'
      );
    }
    if (
      blockSeat.reminders.some((r) => r.label.toLowerCase().includes('fear')) &&
      onTheBlock &&
      state.seats[onTheBlock.nominatorIndex]?.characterId === 'fearmonger'
    ) {
      executionAlerts.push(
        `Fearmonger (Fear target nominated by Fearmonger): ${blockSeat.alignment === 'good' ? 'Good' : 'Evil'} loses upon execution!`
      );
    }
    if (blockSeat.reminders.some((r) => r.label.toLowerCase() === 'twin')) {
      executionAlerts.push("Evil Twin's Good Twin: Evil wins immediately upon execution!");
    }
    if (blockSeat.reminders.some((r) => r.label.toLowerCase() === 'is the demon')) {
      executionAlerts.push(
        "Lil' Monsta babysitter (Is the Demon): even if Good, executing & killing them wins for Good immediately!"
      );
    }
    if (state.seats.some((s) => s.characterId === 'leviathan' && !s.isDead) && blockSeat.alignment === 'good') {
      executionAlerts.push(
        'Leviathan in play: executing a Good player (even if they survive!) counts toward >1 Good execution Evil win.'
      );
    }
    if (state.seats.some((s) => s.characterId === 'mastermind' && !s.isDead && !isSeatDroisoned(s))) {
      const customChars = state.activeScript?.customCharacters ?? [];
      const isDemonBlock =
        resolveCharacter(blockSeat.characterId, customChars)?.team === 'demon';
      if (isDemonBlock) {
        executionAlerts.push(
          'Mastermind alert: killing the Demon by execution triggers 1 extra Mastermind day instead of ending the game!'
        );
      } else {
        executionAlerts.push(
          `Mastermind extra day alert: executing ${blockSeat.alignment === 'good' ? 'a Good player wins for Evil' : 'an Evil player wins for Good'} (even if they survive)!`
        );
      }
    }
    if (
      blockSeat.alignment === 'good' &&
      state.seats.some((s) => s.characterId === 'pacifist' && !s.isDead && !isSeatDroisoned(s))
    ) {
      executionAlerts.push(
        'Pacifist in play: Good player on the block might survive execution (Storyteller choice).'
      );
    }
    if (
      resolveCharacter(blockSeat.characterId, state.activeScript?.customCharacters ?? [])?.team === 'minion' &&
      state.seats.some((s) => s.characterId === 'minstrel' && !s.isDead && !isSeatDroisoned(s))
    ) {
      executionAlerts.push(
        'Minstrel in play: if this Minion dies by execution, place "Everyone is Drunk" (all other non-Travellers are drunk until dusk).'
      );
    }
    if (
      state.seats.some(
        (s) => s.characterId === 'scapegoat' && !s.isDead && s.alignment === blockSeat.alignment
      )
    ) {
      executionAlerts.push(
        'Scapegoat (same alignment): Storyteller may choose to execute the Scapegoat instead.'
      );
    }
    if (state.activeLoricIds.includes('ventriloquist')) {
      executionAlerts.push(
        'Ventriloquist active: if the nominee was mad as a fresh character during their nomination, they might not die if executed today.'
      );
    }
    if (state.activeLoricIds.includes('hindu')) {
      const deadOrReinc = state.seats.filter((s) => s.isDead).length;
      if (deadOrReinc < 4) {
        executionAlerts.push(
          `Hindu active: the first 4 players to die (${deadOrReinc}/4 so far) are immediately reincarnated as Travellers of the same alignment!`
        );
      }
    }
  }

  const toggleVoter = (idx: number) => {
    setVoters((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));
  };

  const toggleExileSupporter = (idx: number) => {
    setExileSupporters((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const handleRecord = () => {
    const isStorytellerTarget = nomineeIndex === STORYTELLER_NOMINEE_VALUE;
    dispatch({
      type: 'LOG_NOMINATION',
      nominatorIndex,
      nomineeIndex: isStorytellerTarget ? -1 : nomineeIndex,
      voters,
      isStorytellerTarget,
      legionOverride,
    });
    setVoters([]);
    setLegionOverride(false);
  };

  const handleExile = () => {
    if (!state.seats[exileTargetIndex]?.isTraveller) return;
    dispatch({ type: 'EXILE_TRAVELLER', seatIndex: exileTargetIndex });
    setExileSupporters([]);
  };

  const exileTarget = state.seats[exileTargetIndex];

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`Day ${state.dayNumber} Nominations & Votes`}
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-5">
        {/* Mode switcher when Travellers are alive */}
        {aliveTravellers.length > 0 && (
          <div className="inline-flex rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-1">
            <button
              type="button"
              onClick={() => setMode('nominate')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150',
                mode === 'nominate'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              Nominate for Execution
            </button>
            <button
              type="button"
              onClick={() => setMode('exile')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150',
                mode === 'exile'
                  ? 'bg-[#9B6BFF] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              Exile Traveller
            </button>
          </div>
        )}

        {/* Ferryman Fabled helper */}
        {hasFerryman && hasSpentGhostVotes && (
          <div className="rounded-xl bg-[#1F1A28] border border-[#D4AF37]/45 px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs text-[#F2EAD8]">
              <strong className="text-[#D4AF37]">Ferryman:</strong> On the final day, all dead players regain their ghost vote token.
            </span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESTORE_ALL_GHOST_VOTES' })}
              className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Restore Ghost Votes</span>
            </button>
          </div>
        )}

        {mode === 'exile' && aliveTravellers.length > 0 ? (
          /* Official Traveller Exile Panel */
          <div className="space-y-4 rounded-xl bg-[#0E0D12] border border-[#9B6BFF]/35 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
              <span>
                Total players (alive + dead): <strong>{state.seats.length}</strong>
              </span>
              <span className="text-[#9B6BFF] font-semibold">
                Support needed: {exileSupportNeeded}
              </span>
            </div>
            <p className="text-xs text-[#ABA293]">
              Exiling a Traveller is a group decision, not a vote. Exiles are never affected by character abilities (Voudon, Bureaucrat, Thief, Banshee, etc.): every alive or dead player counts as 1 support without spending a ghost vote, and an exile does not count as today&apos;s execution. Any number of Travellers may be exiled per day, but each individual Traveller can only be targeted for exile once per day.
            </p>

            <label className="space-y-1 block">
              <span className="text-xs text-[#ABA293]">Traveller to exile</span>
              <select
                value={exileTargetIndex}
                onChange={(e) => setExileTargetIndex(Number(e.target.value))}
                className="w-full rounded-xl bg-[#181620] border border-[#9B6BFF]/35 px-3 py-2 text-sm text-[#F2EAD8]"
              >
                {aliveTravellers.map((t) => (
                  <option key={t.index} value={t.index}>
                    #{t.index + 1} {t.name}
                  </option>
                ))}
              </select>
            </label>

            {exileTarget?.characterId === 'deviant' && (
              <div className="rounded-lg bg-[#221F2D] border border-[#C8A253]/50 px-3 py-2 text-xs text-[#C8A253] font-semibold">
                Deviant rule: If {exileTarget.name} was funny today, they cannot die by exile!
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#ABA293]">Tap players supporting exile (alive or dead):</span>
                <span className="font-semibold text-[#9B6BFF] tabular-nums">
                  Support: {exileSupporters.length} / {exileSupportNeeded}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.seats.map((s) => {
                  const supported = exileSupporters.includes(s.index);
                  return (
                    <button
                      key={s.index}
                      type="button"
                      aria-label={`Support: ${s.name}`}
                      onClick={() => toggleExileSupporter(s.index)}
                      className={[
                        'px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150',
                        supported
                          ? 'bg-[#9B6BFF] border-[#9B6BFF] text-[#0E0D12] font-bold'
                          : 'bg-[#181620] border-[#C8A253]/25 text-[#F2EAD8]',
                      ].join(' ')}
                    >
                      #{s.index + 1} {s.name} {s.isDead ? '(Dead)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={exileSupporters.length < exileSupportNeeded}
              onClick={handleExile}
              className="w-full py-2.5 rounded-xl bg-[#9B6BFF] text-[#0E0D12] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-35 hover:opacity-90"
            >
              <UserX className="w-4 h-4" />
              <span>Exile {exileTarget?.name ?? 'Traveller'}</span>
            </button>
          </div>
        ) : (
          /* Standard Nomination & Execution Flow */
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#181620] border border-[#C8A253]/25 px-4 py-3 text-sm tabular-nums">
              <span>
                Alive: <strong>{aliveCount}</strong>
              </span>
              <span className="text-[#C8A253] font-semibold">
                Votes to execute: {votesNeeded}
              </span>
            </div>

            {votingRuleNotes.length > 0 && (
              <div className="rounded-xl bg-[#1F1A28] border border-[#C8A253]/35 px-3.5 py-2.5 text-xs text-[#F2EAD8]/90 space-y-1">
                {votingRuleNotes.map((note, idx) => (
                  <div key={idx}>{note}</div>
                ))}
              </div>
            )}

            {/* On the Block Banner */}
            {onTheBlock && (
              <div className="rounded-xl bg-[#2A1118] border border-[#E02847]/60 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#E02847]">On the Block</div>
                    <div className="font-display text-lg font-bold text-[#F2EAD8]">
                      {onTheBlock.isStorytellerTarget
                        ? 'The Storyteller'
                        : state.seats[onTheBlock.nomineeIndex]?.name ?? 'Unknown'}{' '}
                      <span className="text-sm font-normal text-[#ABA293] tabular-nums">
                        ({onTheBlock.voteCount} votes)
                      </span>
                    </div>
                  </div>
                  {!onTheBlock.isStorytellerTarget && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          dispatch({
                            type: 'EXECUTE_SEAT',
                            seatIndex: onTheBlock.nomineeIndex,
                            survives: false,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#E02847] text-white text-xs sm:text-sm font-bold hover:bg-[#c81f3b] transition-colors duration-150"
                      >
                        <Skull className="w-4 h-4" />
                        <span>Execute {state.seats[onTheBlock.nomineeIndex]?.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch({
                            type: 'EXECUTE_SEAT',
                            seatIndex: onTheBlock.nomineeIndex,
                            survives: true,
                          })
                        }
                        className={[
                          'inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors duration-150',
                          blockSuggestsSurvives
                            ? 'bg-[#C8A253] border-[#C8A253] text-[#0E0D12]'
                            : 'bg-[#181620] border-[#C8A253]/50 text-[#C8A253] hover:bg-[#221F2D]',
                        ].join(' ')}
                      >
                        <Shield className="w-4 h-4" />
                        <span>Execute (Survives)</span>
                      </button>
                    </div>
                  )}
                </div>

                {executionAlerts.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-[#E02847]/30">
                    {executionAlerts.map((alert, i) => (
                      <div key={i} className="text-xs text-[#F2EAD8] flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#C8A253] shrink-0 mt-0.5" />
                        <span>{alert}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Log a Nomination */}
            <div className="space-y-3 rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs text-[#ABA293]">Nominator</span>
                  <select
                    value={nominatorIndex}
                    onChange={(e) => setNominatorIndex(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8]"
                  >
                    {state.seats.map((s) => {
                      const bansheeEmpowered = isEmpoweredBanshee(s.index);
                      const maxNoms = bansheeEmpowered ? 2 : 1;
                      const usedNoms = nomCountsByNominator.get(s.index) ?? 0;
                      const nomStatus =
                        usedNoms >= maxNoms
                          ? ' [Already nominated]'
                          : bansheeEmpowered && usedNoms === 1
                            ? ' [1/2 nominations used]'
                            : '';
                      const cannotNominate = s.isDead && !bansheeEmpowered;
                      return (
                        <option key={s.index} value={s.index} disabled={cannotNominate}>
                          #{s.index + 1} {s.name}
                          {s.isDead ? (bansheeEmpowered ? ' (Dead · Banshee)' : ' (Dead — cannot nominate)') : ''}
                          {nomStatus}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-xs text-[#ABA293]">Nominee</span>
                  <select
                    value={nomineeIndex}
                    onChange={(e) => setNomineeIndex(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8]"
                  >
                    {state.seats.map((s) => (
                      <option key={s.index} value={s.index} disabled={s.isTraveller}>
                        #{s.index + 1} {s.name}
                        {s.isDead ? ' (Dead)' : ''}
                        {s.isTraveller ? ' (Traveller — Exile instead)' : ''}
                        {alreadyBeenNominated.has(s.index) ? ' [Nominated today]' : ''}
                      </option>
                    ))}
                    {hasAtheistOnScript && (
                      <option value={STORYTELLER_NOMINEE_VALUE}>
                        The Storyteller (Atheist script)
                      </option>
                    )}
                  </select>
                </label>
              </div>

              {triggerAlerts.length > 0 && (
                <div className="rounded-xl bg-[#241B2F] border border-[#C8A253]/45 px-3 py-2 space-y-1">
                  {triggerAlerts.map((a, idx) => (
                    <div key={idx} className="text-xs text-[#F2EAD8] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#C8A253] shrink-0 mt-0.5" />
                      <span>{a}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#ABA293]">Tap players who raised their hand:</span>
                  <span className="font-semibold text-[#C8A253] tabular-nums">
                    Tally: {weightedTally} / {votesNeeded}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {state.seats.map((s) => {
                    const voted = voters.includes(s.index);
                    const weight = computeVoteWeight(s, state.seats, state.activeLoricIds);
                    const bansheeEmpowered = isEmpoweredBanshee(s.index);
                    const cannotVote = hasAliveVoudon
                      ? !s.isDead && s.characterId !== 'voudon'
                      : s.isDead && !s.hasGhostVote && !bansheeEmpowered;
                    return (
                      <button
                        key={s.index}
                        type="button"
                        disabled={cannotVote}
                        aria-label={`Vote: ${s.name}`}
                        onClick={() => toggleVoter(s.index)}
                        className={[
                          'px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150 disabled:opacity-30',
                          voted
                            ? 'bg-[#C8A253] border-[#C8A253] text-[#0E0D12] font-bold'
                            : 'bg-[#181620] border-[#C8A253]/25 text-[#F2EAD8]',
                        ].join(' ')}
                      >
                        #{s.index + 1} {s.name}
                        {weight !== 1 && !(bansheeEmpowered && weight === 2)
                          ? ` (${weight > 0 ? `x${weight}` : weight})`
                          : ''}{' '}
                        {s.isDead ? (bansheeEmpowered ? '👻×2' : s.hasGhostVote ? '👻' : '✕') : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {onlyEvilVoted && weightedTally >= votesNeeded && (
                <div className="rounded-xl bg-[#2A1118] border border-[#E02847]/50 px-3 py-2 text-xs text-[#F2EAD8] space-y-1.5">
                  <div>
                    <strong className="text-[#E02847]">Legion Rule:</strong> Only Evil players voted — this nomination fails to go On the Block unless a voter registers as Good (e.g. Spy).
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] text-[#ABA293]">
                    <input
                      type="checkbox"
                      checked={legionOverride}
                      onChange={(e) => setLegionOverride(e.target.checked)}
                      className="accent-[#C8A253]"
                    />
                    <span>Override (a voter registers as Good)</span>
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={handleRecord}
                className="w-full py-2.5 rounded-xl bg-[#C8A253] text-[#0E0D12] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#d8b464] transition-colors duration-150"
              >
                <Gavel className="w-4 h-4" />
                <span>Record Nomination ({weightedTally} votes)</span>
              </button>
            </div>

            {/* Today's Log */}
            {todayNoms.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#ABA293]">
                    Day {state.dayNumber} nomination history
                  </h3>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'CLEAR_NOMINATIONS' })}
                    className="text-xs text-[#ABA293] hover:text-[#E02847] inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear day</span>
                  </button>
                </div>
                <ul className="divide-y divide-[#C8A253]/12 rounded-xl border border-[#C8A253]/20 bg-[#181620]">
                  {todayNoms.map((n) => (
                    <li
                      key={n.id}
                      className="px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong>
                          {n.nominatorIndex >= 0
                            ? state.seats[n.nominatorIndex]?.name
                            : n.departedNominatorName ?? 'Departed Traveller'}
                        </strong>{' '}
                        nominated{' '}
                        <strong>
                          {n.isStorytellerTarget
                            ? 'The Storyteller'
                            : state.seats[n.nomineeIndex]?.name}
                        </strong>
                      </span>
                      <span className="tabular-nums font-semibold">
                        {n.voteCount} / {n.votesNeeded}{' '}
                        {n.isOnTheBlock && <span className="text-[#E02847] ml-1">On the Block</span>}
                        {n.resolvedByExecution && <span className="text-[#ABA293] ml-1">(Executed)</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </ModalSheet>
  );
}
