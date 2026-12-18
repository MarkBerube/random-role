import { useEffect, useState } from 'react';
import { Flame, Gavel, Skull, Trash2, UserX } from 'lucide-react';
import { useGame } from '../../state/GameContext';
import { computeVoteWeight } from '../../state/gameReducer';
import { ModalSheet } from '../ui/ModalSheet';

interface NominationsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NominationsDrawer({ open, onClose }: NominationsDrawerProps) {
  const { state, dispatch } = useGame();
  const [mode, setMode] = useState<'nominate' | 'exile'>('nominate');
  const [nominatorIndex, setNominatorIndex] = useState(1);
  const [nomineeIndex, setNomineeIndex] = useState(0);
  const [voters, setVoters] = useState<number[]>([]);
  const [exileTargetIndex, setExileTargetIndex] = useState<number>(0);
  const [exileSupporters, setExileSupporters] = useState<number[]>([]);

  const aliveTravellers = state.seats.filter((s) => s.isTraveller && !s.isDead);

  useEffect(() => {
    const maxIdx = Math.max(0, state.seats.length - 1);
    if (nominatorIndex > maxIdx) setNominatorIndex(maxIdx);
    if (nomineeIndex > maxIdx) setNomineeIndex(0);
    setVoters((prev) => prev.filter((v) => v <= maxIdx));
    setExileSupporters((prev) => prev.filter((v) => v <= maxIdx));
    if (aliveTravellers.length > 0 && !aliveTravellers.some((t) => t.index === exileTargetIndex)) {
      setExileTargetIndex(aliveTravellers[0].index);
    }
    if (aliveTravellers.length === 0 && mode === 'exile') {
      setMode('nominate');
    }
  }, [state.seats.length, nominatorIndex, nomineeIndex, aliveTravellers.length, exileTargetIndex, mode]);

  const aliveCount = state.seats.filter((s) => !s.isDead).length;
  const hasAliveVoudon = state.seats.some((s) => s.characterId === 'voudon' && !s.isDead);
  const votesNeeded = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);
  const exileSupportNeeded = Math.ceil(state.seats.length / 2);

  const todayNoms = state.nominations.filter((n) => n.day === state.dayNumber);
  const onTheBlock = todayNoms.find((n) => n.isOnTheBlock);
  const alreadyNominatedBy = new Set(todayNoms.map((n) => n.nominatorIndex));
  const alreadyBeenNominated = new Set(todayNoms.map((n) => n.nomineeIndex));

  const hasFerryman = state.activeFabledIds.includes('ferryman');
  const hasSpentGhostVotes = state.seats.some((s) => s.isDead && !s.hasGhostVote);

  const votingRuleNotes: string[] = [];
  if (hasAliveVoudon) {
    votingRuleNotes.push('Voudon in play: only Voudon & dead players may vote (no 50% majority needed, dead keep vote tokens).');
  }
  if (state.seats.some((s) => s.characterId === 'bureaucrat' && !s.isDead)) {
    votingRuleNotes.push('Bureaucrat in play: player marked "3 Votes" counts as 3 votes.');
  }
  if (state.seats.some((s) => s.characterId === 'thief' && !s.isDead)) {
    votingRuleNotes.push('Thief in play: player marked "Negative Vote" counts negatively.');
  }
  if (state.seats.some((s) => s.characterId === 'zealot' && !s.isDead) && aliveCount >= 5) {
    votingRuleNotes.push('Zealot in play (5+ alive): must vote on every nomination.');
  }
  if (state.seats.some((s) => s.characterId === 'banshee' && s.isDead)) {
    votingRuleNotes.push('Banshee (killed by Demon): may nominate twice and vote twice (x2).');
  }
  if (
    state.seats.some(
      (s) =>
        s.characterId === 'organgrinder' &&
        !s.isDead &&
        !s.reminders.some((r) => r.label.toLowerCase().includes('drunk'))
    )
  ) {
    votingRuleNotes.push('Organ Grinder in play: players vote with eyes closed and the vote tally is kept secret.');
  }

  const weightedTally = voters.reduce((sum, idx) => {
    const voterSeat = state.seats[idx];
    return sum + (voterSeat ? computeVoteWeight(voterSeat, state.seats) : 1);
  }, 0);

  const toggleVoter = (idx: number) => {
    setVoters((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));
  };

  const toggleExileSupporter = (idx: number) => {
    setExileSupporters((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const handleRecord = () => {
    dispatch({
      type: 'LOG_NOMINATION',
      nominatorIndex,
      nomineeIndex,
      voters,
    });
    setVoters([]);
  };

  const handleExile = () => {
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
              Exiling a Traveller is a group decision, not a vote. Dead players can support freely without spending their ghost vote, and an exile does not count as today&apos;s execution.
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
              <div className="rounded-xl bg-[#2A1118] border border-[#E02847]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#E02847]">On the Block</div>
                  <div className="font-display text-lg font-bold text-[#F2EAD8]">
                    {state.seats[onTheBlock.nomineeIndex]?.name ?? 'Unknown'}{' '}
                    <span className="text-sm font-normal text-[#ABA293] tabular-nums">
                      ({onTheBlock.voteCount} votes)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'EXECUTE_SEAT', seatIndex: onTheBlock.nomineeIndex })
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E02847] text-white text-sm font-bold hover:bg-[#c81f3b] transition-colors duration-150"
                >
                  <Skull className="w-4 h-4" />
                  <span>Execute {state.seats[onTheBlock.nomineeIndex]?.name}</span>
                </button>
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
                    {state.seats.map((s) => (
                      <option key={s.index} value={s.index}>
                        #{s.index + 1} {s.name}
                        {s.isDead ? ' (Dead)' : ''}
                        {alreadyNominatedBy.has(s.index) ? ' [Already nominated]' : ''}
                      </option>
                    ))}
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
                      <option key={s.index} value={s.index}>
                        #{s.index + 1} {s.name}
                        {s.isDead ? ' (Dead)' : ''}
                        {s.isTraveller ? ' (Traveller — Exile instead)' : ''}
                        {alreadyBeenNominated.has(s.index) ? ' [Nominated today]' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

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
                    const weight = computeVoteWeight(s, state.seats);
                    const cannotVote = hasAliveVoudon ? false : s.isDead && !s.hasGhostVote;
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
                        {weight !== 1 ? ` (${weight > 0 ? `x${weight}` : weight})` : ''}{' '}
                        {s.isDead ? (s.hasGhostVote ? '👻' : '✕') : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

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
                        <strong>{state.seats[n.nominatorIndex]?.name}</strong> nominated{' '}
                        <strong>{state.seats[n.nomineeIndex]?.name}</strong>
                      </span>
                      <span className="tabular-nums font-semibold">
                        {n.voteCount} / {n.votesNeeded}{' '}
                        {n.isOnTheBlock && <span className="text-[#E02847] ml-1">On the Block</span>}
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
