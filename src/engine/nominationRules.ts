import type { GameState, NominationRecord, Seat } from '../types/botc';
import { resolveCharacter } from '../data/catalog';
import { isSeatDroisoned } from '../state/gameReducer';

export const STORYTELLER_NOMINEE_VALUE = -1;

export function computeVotingRuleNotes(
  state: GameState,
  aliveCount: number,
  hasAliveVoudon: boolean
): string[] {
  const notes: string[] = [];

  if (hasAliveVoudon) {
    notes.push(
      'Voudon in play: only Voudon & dead players may vote (no 50% majority needed, dead keep vote tokens).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'bureaucrat' && !s.isDead && !isSeatDroisoned(s))) {
    notes.push('Bureaucrat in play: player marked "3 Votes" counts as 3 votes.');
  }
  if (state.seats.some((s) => s.characterId === 'thief' && !s.isDead && !isSeatDroisoned(s))) {
    notes.push('Thief in play: player marked "Negative Vote" counts negatively.');
  }
  if (state.seats.some((s) => s.characterId === 'zealot' && !s.isDead) && aliveCount >= 5) {
    notes.push('Zealot in play (5+ alive): must vote on every nomination.');
  }
  if (state.seats.some((s) => s.characterId === 'butler' && !s.isDead)) {
    const masterSeat = state.seats.find((s) =>
      s.reminders.some((r) => r.label.toLowerCase() === 'master')
    );
    notes.push(
      `Butler in play${masterSeat ? ` (Butler's Master: #${masterSeat.index + 1} ${masterSeat.name})` : ''}: keep Butler clickable — if Butler accidentally votes without their Master, still tally the vote so as not to expose them.`
    );
  }
  if (state.seats.some((s) => s.characterId === 'banshee' && s.isDead && !isSeatDroisoned(s))) {
    notes.push(
      'Banshee (killed by Demon with Has Ability): may nominate twice per day and vote twice (x2) without spending a ghost vote.'
    );
  }
  if (state.seats.some((s) => s.characterId === 'bishop' && !s.isDead)) {
    notes.push(
      'Bishop in play: only the Storyteller may nominate (at least 1 opposing player must be nominated each day).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'butcher' && !s.isDead)) {
    notes.push(
      'Butcher in play: after the 1st execution today, players may nominate again for a 2nd execution.'
    );
  }
  if (state.seats.some((s) => s.characterId === 'judge' && !s.isDead)) {
    notes.push("Judge in play: once per game, may force another player's nomination to pass or fail.");
  }
  if (state.seats.some((s) => s.characterId === 'gunslinger' && !s.isDead)) {
    notes.push(
      "Gunslinger in play: after today's 1st vote is tallied, Gunslinger may choose a voter to die."
    );
  }
  const aliveGangster = state.seats.find((s) => s.characterId === 'gangster' && !s.isDead);
  if (aliveGangster && state.seats.length >= 3) {
    const n = state.seats.length;
    let cw: Seat | undefined;
    let ccw: Seat | undefined;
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
      .filter((x): x is Seat => Boolean(x))
      .map((x) => `#${x.index + 1} ${x.name}`);
    notes.push(
      `Gangster in play${nbrs.length ? ` (alive neighbors: ${nbrs.join(' & ')})` : ''}: once per day, may kill an alive neighbor if the other alive neighbor agrees.`
    );
  }
  if (state.seats.some((s) => s.characterId === 'golem' && !s.isDead)) {
    notes.push(
      'Golem in play: may nominate only once per game; if the nominee is not the Demon, they die immediately.'
    );
  }
  if (state.activeLoricIds.includes('bigwig')) {
    notes.push(
      'Big Wig active: each nominee picks a Lawyer who speaks until voting and is mad the nominee is good.'
    );
  }
  if (state.activeLoricIds.includes('godofug')) {
    notes.push(
      'God of Ug active: player marked "Ug Hat" speaks 1-syllable words and votes twice (x2).'
    );
  }
  if (state.seats.some((s) => s.characterId === 'beggar' && !s.isDead)) {
    notes.push(
      'Beggar in play: must use a vote token to vote (dead players may donate their ghost vote to Beggar to reveal their alignment); Beggar is always sober & healthy.'
    );
  }
  if (
    state.executedTodayIndex === null &&
    state.seats.some((s) => s.characterId === 'vortox' && !s.isDead && !isSeatDroisoned(s))
  ) {
    notes.push('Vortox in play: if NO execution happens today, Evil wins immediately!');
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
    notes.push(
      'Organ Grinder + Alchemist jinx: both are sober, so BOTH are drunk (eyes-open voting)!'
    );
  } else if (organGrinderSober || alchemistOgSober) {
    notes.push(
      'Organ Grinder in play: players vote with eyes closed and the vote tally is kept secret.'
    );
    if (state.seats.some((s) => s.characterId === 'butler' && !s.isDead)) {
      notes.push(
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
      notes.push(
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
      notes.push(
        'Organ Grinder + Preacher jinx: Organ Grinder keeps eyes-closed voting, but the Preacher keeps their eyes open when voting.'
      );
    }
  }
  if (state.seats.some((s) => s.characterId === 'vizier' && !s.isDead && !isSeatDroisoned(s))) {
    notes.push(
      'Vizier in play: if any Good player voted on a nomination, the Vizier may force an immediate execution.'
    );
  }
  if (
    state.dayNumber === 5 &&
    state.seats.some((s) => s.characterId === 'leviathan' && !s.isDead) &&
    state.seats.some((s) => s.characterId === 'mayor' && !s.isDead && !isSeatDroisoned(s))
  ) {
    notes.push(
      'Leviathan + Mayor jinx (Day 5): if Leviathan and Mayor are alive on Day 5 and NO execution occurs, Good wins!'
    );
  }
  if (state.dayNumber >= 3 && state.seats.some((s) => s.characterId === 'riot' && !s.isDead)) {
    notes.push(
      'Riot Day 3: Minions are Riot — nominated players die immediately (no voting) and must nominate an alive player!'
    );
    if (state.seats.some((s) => s.characterId === 'mayor' && !s.isDead && !isSeatDroisoned(s))) {
      notes.push(
        'Riot + Mayor jinx: Mayor may choose to stop nominations — Good wins if only 1 Riot is alive, otherwise Evil wins.'
      );
    }
  }

  return notes;
}

export function computeNominationTriggerAlerts(
  state: GameState,
  nominatorIndex: number,
  nomineeIndex: number,
  aliveCount: number
): string[] {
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
    const atheistInPlay = state.seats.some((s) => s.characterId === 'atheist');
    triggerAlerts.push(
      `Storyteller nominated (Atheist script): if executed, ${atheistInPlay ? 'GOOD wins immediately (Atheist is in play)!' : 'EVIL wins immediately (Atheist is NOT in play)!'}`
    );
  }

  return triggerAlerts;
}

export function findProtectingTeaLady(seats: Seat[], target: Seat | undefined): Seat | undefined {
  if (!target || target.isDead || seats.length < 3) return undefined;
  const n = seats.length;
  for (const tl of seats) {
    if (tl.characterId !== 'tealady' || tl.isDead || isSeatDroisoned(tl)) continue;
    let cwSeat: Seat | undefined;
    let ccwSeat: Seat | undefined;
    for (let step = 1; step < n; step++) {
      const cand = seats[(tl.index + step) % n];
      if (!cand.isDead) {
        cwSeat = cand;
        break;
      }
    }
    for (let step = 1; step < n; step++) {
      const cand = seats[(tl.index - step + n) % n];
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
      (target.index === cwSeat.index || target.index === ccwSeat.index)
    ) {
      return tl;
    }
  }
  return undefined;
}

export function computeExecutionAlerts(
  state: GameState,
  onTheBlock: NominationRecord | undefined
): { alerts: string[]; suggestsSurvives: boolean; blockSeat: Seat | undefined } {
  const blockSeat =
    onTheBlock && !onTheBlock.isStorytellerTarget
      ? state.seats[onTheBlock.nomineeIndex]
      : undefined;

  const protectingTeaLady = findProtectingTeaLady(state.seats, blockSeat);
  const blockIsBabysittingLilMonsta = Boolean(
    blockSeat?.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
  );

  const suggestsSurvives = Boolean(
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

  const alerts: string[] = [];
  if (onTheBlock?.isStorytellerTarget) {
    const atheistInPlay = state.seats.some((s) => s.characterId === 'atheist');
    alerts.push(
      `Storyteller on the Block: executing the Storyteller means ${atheistInPlay ? 'GOOD wins (Atheist in play)' : 'EVIL wins (Atheist NOT in play)'}!`
    );
  }
  if (blockSeat) {
    const customChars = state.activeScript?.customCharacters ?? [];
    if (protectingTeaLady) {
      alerts.push(
        `Tea Lady protection: both living neighbors of ${protectingTeaLady.name} are Good — ${blockSeat.name} cannot die by execution (use Execute Survives)!`
      );
    }
    if (blockSeat.characterId === 'lleech') {
      alerts.push(
        'Lleech: cannot die unless their Poisoned Host is dead (use Execute Survives)!'
      );
    }
    if (
      blockSeat.reminders.some(
        (r) => r.sourceCharacterId === 'lleech' && r.label.toLowerCase().includes('poison')
      )
    ) {
      alerts.push(
        `Lleech Host on the Block: executing & killing ${blockSeat.name} also kills the Lleech (Good wins immediately)!`
      );
    }
    if (blockSeat.characterId === 'saint' && !isSeatDroisoned(blockSeat)) {
      alerts.push('Saint: Good loses immediately if Saint dies by execution!');
    }
    if (
      blockSeat.characterId === 'goblin' &&
      blockSeat.reminders.some((r) => r.label.toLowerCase().includes('claimed'))
    ) {
      alerts.push('Goblin (Claimed): Evil wins immediately upon execution!');
    }
    if (blockSeat.characterId === 'boomdandy') {
      alerts.push(
        'Boomdandy: explodes upon execution (even if they survive!) — kill all but 3 alive players incl. Demon, then 10-to-1 countdown.'
      );
    }
    if (blockSeat.characterId === 'psychopath' && !isSeatDroisoned(blockSeat)) {
      if (blockIsBabysittingLilMonsta) {
        alerts.push(
          "Psychopath + Lil' Monsta jinx: Psychopath is babysitting Lil' Monsta and DIES when executed (no roshambo)!"
        );
      } else {
        alerts.push('Psychopath: plays roshambo before dying — only dies if they lose.');
      }
    }
    if (blockSeat.characterId === 'vizier') {
      if (blockIsBabysittingLilMonsta) {
        alerts.push(
          "Vizier + Lil' Monsta jinx: Vizier IS babysitting Lil' Monsta and CAN die by execution!"
        );
      } else {
        alerts.push('Vizier: cannot die during the day (use Execute Survives)!');
      }
    }
    if (blockSeat.characterId === 'klutz' && !isSeatDroisoned(blockSeat)) {
      alerts.push(
        'Klutz: when they learn they died, they must publicly choose 1 alive player — if Evil, Good loses!'
      );
    }
    if (blockSeat.characterId === 'moonchild' && !isSeatDroisoned(blockSeat)) {
      alerts.push(
        'Moonchild: when they learn they died, they must publicly choose 1 alive player — if Good, that player dies tonight.'
      );
    }
    if (blockSeat.characterId === 'plaguedoctor' && !isSeatDroisoned(blockSeat)) {
      alerts.push(
        'Plague Doctor: if they die, the Storyteller gains a not-in-play Minion ability.'
      );
    }
    if (blockSeat.characterId === 'hatter' && !isSeatDroisoned(blockSeat)) {
      alerts.push(
        'Hatter: if they die today, Minions & Demon wake tonight to choose new Minion & Demon characters.'
      );
    }
    if (blockSeat.characterId === 'barber' && !isSeatDroisoned(blockSeat)) {
      alerts.push(
        'Barber: if they die today, the Demon may choose 2 players tonight to swap characters.'
      );
    }
    if (blockSeat.characterId === 'zombuul') {
      alerts.push(
        'Zombuul: the 1st time they die, they live (mark Died Once / Dead shroud) and register as dead!'
      );
    }
    if (
      blockSeat.reminders.some((r) => r.label.toLowerCase().includes('fear')) &&
      onTheBlock &&
      state.seats[onTheBlock.nominatorIndex]?.characterId === 'fearmonger'
    ) {
      alerts.push(
        `Fearmonger (Fear target nominated by Fearmonger): ${blockSeat.alignment === 'good' ? 'Good' : 'Evil'} loses upon execution!`
      );
    }
    if (blockSeat.reminders.some((r) => r.label.toLowerCase() === 'twin')) {
      alerts.push("Evil Twin's Good Twin: Evil wins immediately upon execution!");
    }
    if (blockSeat.reminders.some((r) => r.label.toLowerCase() === 'is the demon')) {
      alerts.push(
        "Lil' Monsta babysitter (Is the Demon): even if Good, executing & killing them wins for Good immediately!"
      );
    }
    if (
      state.seats.some((s) => s.characterId === 'leviathan' && !s.isDead) &&
      blockSeat.alignment === 'good'
    ) {
      alerts.push(
        'Leviathan in play: executing a Good player (even if they survive!) counts toward >1 Good execution Evil win.'
      );
    }
    if (
      state.seats.some((s) => s.characterId === 'mastermind' && !s.isDead && !isSeatDroisoned(s))
    ) {
      const isDemonBlock = resolveCharacter(blockSeat.characterId, customChars)?.team === 'demon';
      if (isDemonBlock) {
        alerts.push(
          'Mastermind alert: killing the Demon by execution triggers 1 extra Mastermind day instead of ending the game!'
        );
      } else {
        alerts.push(
          `Mastermind extra day alert: executing ${blockSeat.alignment === 'good' ? 'a Good player wins for Evil' : 'an Evil player wins for Good'} (even if they survive)!`
        );
      }
    }
    if (
      blockSeat.alignment === 'good' &&
      state.seats.some((s) => s.characterId === 'pacifist' && !s.isDead && !isSeatDroisoned(s))
    ) {
      alerts.push(
        'Pacifist in play: Good player on the block might survive execution (Storyteller choice).'
      );
    }
    if (
      resolveCharacter(blockSeat.characterId, customChars)?.team === 'minion' &&
      state.seats.some((s) => s.characterId === 'minstrel' && !s.isDead && !isSeatDroisoned(s))
    ) {
      alerts.push(
        'Minstrel in play: if this Minion dies by execution, place "Everyone is Drunk" (all other non-Travellers are drunk until dusk).'
      );
    }
    if (
      state.seats.some(
        (s) => s.characterId === 'scapegoat' && !s.isDead && s.alignment === blockSeat.alignment
      )
    ) {
      alerts.push(
        'Scapegoat (same alignment): Storyteller may choose to execute the Scapegoat instead.'
      );
    }
    if (state.activeLoricIds.includes('ventriloquist')) {
      alerts.push(
        'Ventriloquist active: if the nominee was mad as a fresh character during their nomination, they might not die if executed today.'
      );
    }
    if (state.activeLoricIds.includes('hindu')) {
      const deadOrReinc = state.seats.filter((s) => s.isDead).length;
      if (deadOrReinc < 4) {
        alerts.push(
          `Hindu active: the first 4 players to die (${deadOrReinc}/4 so far) are immediately reincarnated as Travellers of the same alignment!`
        );
      }
    }
  }

  return { alerts, suggestsSurvives, blockSeat };
}
