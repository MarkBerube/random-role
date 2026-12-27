import { AlertTriangle, CheckCircle2, Flame, Gavel, Shield, Skull, Users } from 'lucide-react';
import { resolveCharacter } from '../../data/catalog';
import { getBaseDistribution } from '../../engine/distribution';
import { buildNightSteps } from '../../engine/nightOrder';
import { useGame } from '../../state/GameContext';
import { computeVoteWeight, isSeatDroisoned } from '../../state/gameReducer';
import { TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { ModalSheet } from '../ui/ModalSheet';

interface StorytellerStatsModalProps {
  open: boolean;
  onClose: () => void;
  onSelectSeat: (seatIndex: number) => void;
}

export function StorytellerStatsModal({
  open,
  onClose,
  onSelectSeat,
}: StorytellerStatsModalProps) {
  const { state, dispatch } = useGame();
  if (!open) return null;

  const customChars = state.activeScript?.customCharacters ?? [];
  const fabledAndLoric = [...state.activeFabledIds, ...state.activeLoricIds];
  const seats = state.seats;

  const aliveSeats = seats.filter((s) => !s.isDead);
  const deadSeats = seats.filter((s) => s.isDead);
  const aliveNonTravellers = aliveSeats.filter((s) => !s.isTraveller);
  const travellers = seats.filter((s) => s.isTraveller);
  const aliveTravellers = travellers.filter((s) => !s.isDead);

  const hasAliveVoudon = seats.some(
    (s) =>
      (s.characterId === 'voudon' || s.abilityCharacterId === 'voudon') &&
      !s.isDead &&
      !isSeatDroisoned(s)
  );
  const votesToExecute = hasAliveVoudon ? 1 : Math.ceil(aliveSeats.length / 2);

  // Ghost vote tracking
  const isEmpoweredBanshee = (s: (typeof seats)[number]) =>
    (s.characterId === 'banshee' || s.abilityCharacterId === 'banshee') &&
    s.isDead &&
    !isSeatDroisoned(s) &&
    s.reminders.some((r) => r.label.toLowerCase() === 'has ability');

  const deadWithGhostVote = deadSeats.filter(
    (s) => s.hasGhostVote || isEmpoweredBanshee(s) || hasAliveVoudon
  );
  const deadSpentGhostVote = deadSeats.filter(
    (s) => !s.hasGhostVote && !isEmpoweredBanshee(s) && !hasAliveVoudon
  );

  // Maximum possible weighted voting power right now (excluding negative Thief votes)
  const eligibleVoters = seats.filter((s) => {
    if (hasAliveVoudon) {
      return s.isDead || s.characterId === 'voudon' || s.abilityCharacterId === 'voudon';
    }
    return !s.isDead || s.hasGhostVote || isEmpoweredBanshee(s);
  });
  const maxVotingPower = eligibleVoters.reduce((sum, s) => {
    const w = computeVoteWeight(s, seats, state.activeLoricIds);
    return sum + Math.max(0, w);
  }, 0);

  // Alignment counts (total & alive)
  const goodTotal = seats.filter((s) => s.alignment === 'good').length;
  const evilTotal = seats.length - goodTotal;
  const goodAlive = aliveSeats.filter((s) => s.alignment === 'good').length;
  const evilAlive = aliveSeats.length - goodAlive;

  // Team breakdown
  const teamStats = (['townsfolk', 'outsider', 'minion', 'demon', 'traveller'] as const).map(
    (team) => {
      const members = seats.filter((s) => resolveCharacter(s.characterId, customChars)?.team === team);
      const alive = members.filter((s) => !s.isDead).length;
      return { team, total: members.length, alive };
    }
  );

  // Demon / Win status
  const demonSeats = seats.filter(
    (s) => resolveCharacter(s.characterId, customChars)?.team === 'demon'
  );
  const lilMonstaHolder = seats.find((s) =>
    s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
  );
  const hasSummoner = seats.some((s) => s.characterId === 'summoner' && !s.isDead);
  const hasScarletWoman = seats.some(
    (s) => s.characterId === 'scarletwoman' && !s.isDead && !isSeatDroisoned(s)
  );
  const hasAtheistInPlay = seats.some((s) => s.characterId === 'atheist');
  const hasHereticInPlay = seats.some((s) => s.characterId === 'heretic');
  const hasAliveLeviathan = seats.some((s) => s.characterId === 'leviathan' && !s.isDead);
  const hasActiveEvilTwin =
    seats.some((s) => s.characterId === 'eviltwin' && !s.isDead && !isSeatDroisoned(s)) &&
    seats.some((s) => !s.isDead && s.reminders.some((r) => r.label.toLowerCase() === 'twin'));
  const activeModifierChars = fabledAndLoric
    .map((id) => resolveCharacter(id, customChars))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const nonTravTotal = seats.filter((s) => !s.isTraveller).length || seats.length;
  const nonTravEvil = seats.filter((s) => !s.isTraveller && s.alignment === 'evil').length;
  const baseDist = getBaseDistribution(nonTravTotal);
  const spiritOfIvoryCapped =
    state.activeFabledIds.includes('spiritofivory') &&
    nonTravTotal >= 5 &&
    nonTravEvil >= baseDist.minion + baseDist.demon + 1;

  // Droisoned, Disguised, Mad & Granted-Ability seats
  const impairedSeats = seats.filter(
    (s) =>
      isSeatDroisoned(s) ||
      s.characterId === 'drunk' ||
      s.characterId === 'marionette' ||
      s.characterId === 'lunatic' ||
      Boolean(s.madCharacterId) ||
      Boolean(s.abilityCharacterId)
  );

  // Active reminder tokens across circle
  const activeReminders = seats.flatMap((s) =>
    s.reminders.map((r) => ({ seatIndex: s.index, seatName: s.name, label: r.label }))
  );

  // Night checklist completion
  const firstSteps = buildNightSteps(
    'first',
    state.activeScript?.characterIds ?? [],
    seats,
    fabledAndLoric,
    customChars,
    true,
    { hasLilMonsta: state.hasLilMonsta, dayNumber: 1, startingOutsiderCount: state.startingOutsiderCount }
  );
  const otherSteps = buildNightSteps(
    'other',
    state.activeScript?.characterIds ?? [],
    seats,
    fabledAndLoric,
    customChars,
    true,
    { hasLilMonsta: state.hasLilMonsta, dayNumber: Math.max(2, state.dayNumber), startingOutsiderCount: state.startingOutsiderCount }
  );
  const firstDone = firstSteps.filter((s) => state.checkedNightIds.includes(`first:${s.id}`)).length;
  const otherDone = otherSteps.filter((s) => state.checkedNightIds.includes(`other:${s.id}`)).length;

  // Nominations & Executions summary (on Night 2+, reference the Day that just ended = dayNumber - 1)
  const activityDay =
    state.dayPhase === 'night' && state.dayNumber > 1 ? state.dayNumber - 1 : state.dayNumber;
  const todayNoms = state.nominations.filter((n) => n.day === activityDay);
  const executedSeat =
    state.executedTodayIndex !== null ? seats[state.executedTodayIndex] : undefined;
  const anyDeadSpentToken = deadSeats.some((s) => !s.hasGhostVote);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Storyteller Live Stats"
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-5">
        {/* Top Hero KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 p-3 space-y-0.5">
            <div className="text-[11px] text-[#ABA293] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#C8A253]" />
              <span>Ghost Votes Left</span>
            </div>
            <div data-testid="stats-ghost-votes" className="font-display text-2xl font-bold text-[#C8A253]">
              {deadWithGhostVote.length}
              <span className="text-xs font-normal text-[#ABA293]"> / {deadSeats.length} dead</span>
            </div>
            <div className="text-[11px] text-[#ABA293]">
              Max vote pool: <strong className="text-[#F2EAD8]">{maxVotingPower}</strong>
            </div>
          </div>

          <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3 space-y-0.5">
            <div className="text-[11px] text-[#ABA293] flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#F2EAD8]" />
              <span>Alive Players</span>
            </div>
            <div className="font-display text-2xl font-bold text-[#F2EAD8]">
              {aliveSeats.length}
              <span className="text-xs font-normal text-[#ABA293]"> / {seats.length}</span>
            </div>
            <div className="text-[11px] text-[#ABA293]">
              Need <strong className="text-[#C8A253]">{votesToExecute}</strong> to execute
              {hasAliveVoudon ? ' (Voudon)' : ''}
            </div>
          </div>

          <div className="rounded-xl bg-[#0E0D12] border border-[#4B8BF5]/25 p-3 space-y-0.5">
            <div className="text-[11px] text-[#ABA293]">Alive Alignment</div>
            <div className="font-display text-xl font-bold leading-snug">
              <span className="text-[#4B8BF5]">{goodAlive}G</span>{' '}
              <span className="text-[#ABA293] text-sm">·</span>{' '}
              <span className="text-[#E02847]">{evilAlive}E</span>
            </div>
            <div className="text-[11px] text-[#ABA293]">
              Total: {goodTotal} Good · {evilTotal} Evil
            </div>
          </div>

          <div className="rounded-xl bg-[#0E0D12] border border-[#2E9E6B]/25 p-3 space-y-0.5">
            <div className="text-[11px] text-[#ABA293] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" />
              <span>Night Progress</span>
            </div>
            <div className="text-xs text-[#F2EAD8] pt-0.5 space-y-0.5">
              <div>
                Night 1:{' '}
                <strong className={firstDone === firstSteps.length && firstSteps.length > 0 ? 'text-[#2E9E6B]' : 'text-[#C8A253]'}>
                  {firstDone}/{firstSteps.length}
                </strong>
              </div>
              {state.dayNumber >= 2 ? (
                <div>
                  Night {state.dayNumber}:{' '}
                  <strong className="text-[#4B8BF5]">
                    {otherDone}/{otherSteps.length}
                  </strong>
                </div>
              ) : (
                <div className="text-[#ABA293]">Other Nights: upcoming</div>
              )}
            </div>
          </div>
        </div>

        {/* Ghost Votes Available Breakdown (Interactive) */}
        <section className="rounded-xl bg-[#181620] border border-[#C8A253]/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#C8A253] flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              <span>Ghost Votes Tracker ({deadWithGhostVote.length} available)</span>
            </h3>
            {anyDeadSpentToken && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESTORE_ALL_GHOST_VOTES' })}
                className="px-2.5 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/40 text-[11px] font-semibold text-[#C8A253] hover:border-[#C8A253]"
              >
                Restore All Ghost Votes
              </button>
            )}
          </div>

          {deadSeats.length === 0 ? (
            <p className="text-xs text-[#ABA293]">
              No dead players yet — every player still has their living vote.
            </p>
          ) : (
            <div className="space-y-2.5">
              {hasAliveVoudon && (
                <p className="text-xs text-[#9B6BFF]">
                  Voudon active: dead players vote without spending ghost vote tokens.
                </p>
              )}

              <div>
                <div className="text-[11px] font-semibold text-[#2E9E6B] mb-1.5">
                  Available ({deadWithGhostVote.length})
                </div>
                {deadWithGhostVote.length === 0 ? (
                  <p className="text-xs text-[#ABA293]">No ghost votes remaining.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {deadWithGhostVote.map((s) => {
                      const banshee = isEmpoweredBanshee(s);
                      const freeViaAbility = hasAliveVoudon || banshee;
                      return (
                        <button
                          key={s.index}
                          type="button"
                          disabled={freeViaAbility}
                          onClick={() => dispatch({ type: 'TOGGLE_GHOST_VOTE', seatIndex: s.index })}
                          title={
                            freeViaAbility
                              ? 'Voting is free while Voudon / empowered Banshee is active'
                              : 'Tap to mark ghost vote spent'
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/50 text-xs text-[#F2EAD8] hover:border-[#E02847] disabled:cursor-default disabled:hover:border-[#C8A253]/50"
                        >
                          <Flame className="w-3 h-3 text-[#C8A253]" />
                          <span>
                            #{s.index + 1} {s.name}
                          </span>
                          {banshee && <span className="text-[10px] text-[#4B8BF5] font-bold">×2 Free</span>}
                          {hasAliveVoudon && !banshee && (
                            <span className="text-[10px] text-[#9B6BFF] font-bold">Voudon Free</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {deadSpentGhostVote.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-[#ABA293] mb-1.5">
                    Spent ({deadSpentGhostVote.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {deadSpentGhostVote.map((s) => (
                      <button
                        key={s.index}
                        type="button"
                        onClick={() => dispatch({ type: 'TOGGLE_GHOST_VOTE', seatIndex: s.index })}
                        title="Tap to restore ghost vote"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E0D12]/60 border border-[#ABA293]/25 text-xs text-[#ABA293] line-through hover:text-[#F2EAD8] hover:no-underline"
                      >
                        <Skull className="w-3 h-3" />
                        <span>
                          #{s.index + 1} {s.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Team Breakdown & Win Condition Telemetry */}
        <section className="rounded-xl bg-[#181620] border border-[#C8A253]/20 p-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#F2EAD8]">
            Roles &amp; Win-Condition Telemetry
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
            {teamStats
              .filter((t) => t.total > 0 || t.team !== 'traveller')
              .map(({ team, alive, total }) => (
                <div
                  key={team}
                  className="rounded-lg bg-[#0E0D12] border border-[#C8A253]/15 px-2.5 py-2"
                >
                  <div className="text-[11px]" style={{ color: TEAM_COLORS[team] }}>
                    {TEAM_LABELS[team]}
                  </div>
                  <div className="text-sm font-bold text-[#F2EAD8]">
                    {alive} <span className="text-xs font-normal text-[#ABA293]">/ {total} alive</span>
                  </div>
                </div>
              ))}
          </div>

          <div className="text-xs text-[#ABA293] space-y-1 pt-1">
            <div>
              <strong className="text-[#F2EAD8]">Non-Travellers alive:</strong>{' '}
              <span className="tabular-nums text-[#F2EAD8]">{aliveNonTravellers.length}</span>
              {travellers.length > 0 && ` (+${aliveTravellers.length} alive Travellers)`}
              {aliveNonTravellers.length <= 2 && seats.length >= 5 && !hasAtheistInPlay && (
                <span className="ml-1.5 text-[#E02847] font-semibold">· Evil win threshold!</span>
              )}
              {aliveNonTravellers.length === 3 && seats.length >= 5 && !hasAtheistInPlay && (
                <span className="ml-1.5 text-[#C8A253] font-semibold">· Final Day</span>
              )}
            </div>
            <div>
              <strong className="text-[#F2EAD8]">Demon status:</strong>{' '}
              {state.hasLilMonsta
                ? lilMonstaHolder
                  ? `Lil' Monsta held by #${lilMonstaHolder.index + 1} ${lilMonstaHolder.name} (${lilMonstaHolder.isDead ? 'Dead' : 'Alive'})`
                  : "Lil' Monsta (no babysitter token assigned yet)"
                : demonSeats.length > 0
                  ? demonSeats
                      .map((d) => {
                        const ch = resolveCharacter(d.characterId, customChars);
                        return `#${d.index + 1} ${d.name} (${ch?.name ?? d.characterId} · ${d.isDead ? 'Dead' : 'Alive'})`;
                      })
                      .join(', ')
                  : hasSummoner
                    ? 'Summoner active (Demon summoned Night 3)'
                    : 'No Demon seated'}
            </div>
            <div>
              <strong className="text-[#F2EAD8]">Starting Outsiders:</strong>{' '}
              <span className="tabular-nums text-[#3AA7A3]">{state.startingOutsiderCount}</span>
              {hasScarletWoman && (
                <span className="ml-3">
                  <strong className="text-[#F2EAD8]">Scarlet Woman:</strong>{' '}
                  <span className={aliveNonTravellers.length >= 5 ? 'text-[#E02847] font-semibold' : 'text-[#ABA293]'}>
                    {aliveNonTravellers.length >= 5 ? 'Active (5+ non-Travellers)' : 'Offline (<=4)'}
                  </span>
                </span>
              )}
            </div>
            {spiritOfIvoryCapped && (
              <div className="text-[#E02847] font-semibold">
                Spirit of Ivory cap reached: NO MORE EVIL conversions allowed.
              </div>
            )}
            {hasHereticInPlay && (
              <div className="text-[#E02847] font-semibold">
                Heretic in play: win conditions are INVERTED (even if Heretic is dead)!
              </div>
            )}
            {hasActiveEvilTwin && (
              <div className="text-[#C8A253] font-semibold">
                Evil Twin active: Good cannot win by executing the Demon while both Twins live.
              </div>
            )}
            {hasAliveLeviathan && (
              <div className="text-[#C8A253] font-semibold">
                Leviathan: Day {state.dayNumber}/5 (Evil wins after Day 5 or if &gt;1 Good player is executed).
              </div>
            )}
            {activeModifierChars.length > 0 && (
              <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[#F2EAD8] font-semibold">Active Fabled &amp; Loric:</span>
                {activeModifierChars.map((m) => (
                  <span
                    key={m.id}
                    className={[
                      'px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                      m.team === 'fabled'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37]'
                        : 'bg-[#2E9E6B]/15 border-[#2E9E6B]/50 text-[#2E9E6B]',
                    ].join(' ')}
                  >
                    {m.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Active Effects, Droisoning & Execution Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <section className="rounded-xl bg-[#181620] border border-[#C8A253]/20 p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-[#C8A253] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Droisoned, Disguised, Mad &amp; Granted ({impairedSeats.length})</span>
            </h3>
            {impairedSeats.length === 0 ? (
              <p className="text-xs text-[#ABA293]">No players are currently drunk, poisoned, disguised, mad, or holding a granted ability.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {impairedSeats.map((s) => {
                  const madName = s.madCharacterId
                    ? resolveCharacter(s.madCharacterId, customChars)?.name ?? s.madCharacterId
                    : null;
                  const abilityName = s.abilityCharacterId
                    ? resolveCharacter(s.abilityCharacterId, customChars)?.name ?? s.abilityCharacterId
                    : null;
                  return (
                    <li key={s.index}>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectSeat(s.index);
                        }}
                        className="text-left hover:underline text-[#F2EAD8]"
                      >
                        <strong>
                          #{s.index + 1} {s.name}
                        </strong>{' '}
                        <span className="text-[#ABA293]">
                          ({resolveCharacter(s.characterId, customChars)?.name ?? s.characterId}
                          {madName ? ` · Mad as ${madName}` : ''}
                          {abilityName ? ` · Has ${abilityName} ability` : ''}
                          {s.reminders.length > 0
                            ? ` · ${s.reminders.map((r) => r.label).join(', ')}`
                            : ''}
                          )
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="pt-2 border-t border-[#C8A253]/12">
              <div className="text-[11px] font-semibold text-[#ABA293] flex items-center gap-1 mb-1">
                <Shield className="w-3 h-3 text-[#4B8BF5]" />
                <span>Active Reminders ({activeReminders.length})</span>
              </div>
              {activeReminders.length === 0 ? (
                <p className="text-xs text-[#ABA293]">None placed.</p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {activeReminders.map((r, i) => (
                    <button
                      key={`${r.seatIndex}_${r.label}_${i}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectSeat(r.seatIndex);
                      }}
                      className="px-2 py-0.5 rounded-full bg-[#241B2F] border border-[#C8A253]/45 text-[11px] text-[#F2EAD8]"
                    >
                      {r.seatName}: {r.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl bg-[#181620] border border-[#C8A253]/20 p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-[#C8A253] flex items-center gap-1.5">
              <Gavel className="w-3.5 h-3.5" />
              <span>
                {state.dayPhase === 'night' && state.dayNumber > 1
                  ? `Day ${activityDay} Summary & Bluffs (Night ${state.dayNumber})`
                  : `Day ${state.dayNumber} Activity & Bluffs`}
              </span>
            </h3>
            <div className="text-xs text-[#ABA293] space-y-1.5 tabular-nums">
              <div>
                <strong className="text-[#F2EAD8]">
                  {state.dayPhase === 'night' && state.dayNumber > 1
                    ? `Executed Day ${activityDay}:`
                    : 'Executed today:'}
                </strong>{' '}
                {executedSeat
                  ? `#${executedSeat.index + 1} ${executedSeat.name} (${state.executedDiedToday ? 'Died' : 'Survived'})`
                  : 'None yet'}
              </div>
              <div>
                <strong className="text-[#F2EAD8]">Nominations:</strong>{' '}
                {todayNoms.length} on Day {activityDay} · {state.nominations.length} total
              </div>
              <div>
                <strong className="text-[#F2EAD8]">Demon Bluffs:</strong>{' '}
                {state.demonBluffs.length > 0
                  ? state.demonBluffs
                      .map((id) => resolveCharacter(id, customChars)?.name ?? id)
                      .join(', ')
                  : 'None'}
              </div>
            </div>
          </section>
        </div>
      </div>
    </ModalSheet>
  );
}
