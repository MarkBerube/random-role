import { useEffect, useMemo, useState } from 'react';
import { Archive, Check, Copy, ScrollText, Skull, Trophy, Users } from 'lucide-react';
import type { GameState } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { ModalSheet } from '../ui/ModalSheet';

export type GameWinner = 'none' | 'good' | 'evil';

interface GrimRevealModalProps {
  open: boolean;
  onClose: () => void;
}

export function formatGameSummaryText(state: GameState, winner: GameWinner): string {
  const customChars = state.activeScript?.customCharacters ?? [];
  const lines: string[] = [];

  lines.push(`Clocktower Grimoire — ${state.activeScript?.name ?? 'Custom Script'}`);
  if (winner === 'good') lines.push('Winner: Good');
  else if (winner === 'evil') lines.push('Winner: Evil');
  lines.push(
    `Ended on: ${state.dayPhase === 'night' ? 'Night' : 'Day'} ${state.dayNumber} (${state.seats.length} players)`
  );
  lines.push('');
  lines.push('Grim Reveal:');

  for (const s of state.seats) {
    const ch = resolveCharacter(s.characterId, customChars);
    const perceived = s.perceivedCharacterId
      ? resolveCharacter(s.perceivedCharacterId, customChars)?.name ?? s.perceivedCharacterId
      : null;
    const ability = s.abilityCharacterId
      ? resolveCharacter(s.abilityCharacterId, customChars)?.name ?? s.abilityCharacterId
      : null;
    const mad = s.madCharacterId
      ? resolveCharacter(s.madCharacterId, customChars)?.name ?? s.madCharacterId
      : null;
    const extras: string[] = [];
    if (perceived) extras.push(`thought: ${perceived}`);
    if (ability) extras.push(`had: ${ability}`);
    if (mad) extras.push(`mad: ${mad}`);
    const extraStr = extras.length > 0 ? ` (${extras.join('; ')})` : '';
    const status = s.isDead ? 'Dead' : 'Alive';
    const align = s.alignment === 'evil' ? 'Evil' : 'Good';
    lines.push(
      `#${s.index + 1} ${s.name} — ${ch?.name ?? s.characterId}${extraStr} [${align} · ${status}]`
    );
  }

  if (state.demonBluffs.length > 0) {
    const bluffNames = state.demonBluffs
      .map((id) => resolveCharacter(id, customChars)?.name ?? id)
      .join(', ');
    lines.push('');
    lines.push(`Demon Bluffs: ${bluffNames}`);
  }

  const modIds = [...state.activeFabledIds, ...state.activeLoricIds];
  if (modIds.length > 0) {
    const modNames = modIds
      .map((id) => resolveCharacter(id, customChars)?.name ?? id)
      .join(', ');
    lines.push(`Fabled / Loric: ${modNames}`);
  }

  if (state.gameLog.length > 0) {
    lines.push('');
    lines.push('Event Log:');
    for (const entry of state.gameLog) {
      const label = `${entry.dayPhase === 'night' ? 'Night' : 'Day'} ${entry.dayNumber}`;
      lines.push(`- [${label}] ${entry.text}`);
    }
  }

  return lines.join('\n');
}

export function GrimRevealModal({ open, onClose }: GrimRevealModalProps) {
  const { state, archiveGame } = useGame();
  const [tab, setTab] = useState<'reveal' | 'log'>('reveal');
  const [winner, setWinner] = useState<GameWinner>('none');
  const [copied, setCopied] = useState(false);
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    if (open) setArchived(false);
  }, [open]);

  const customChars = state.activeScript?.customCharacters ?? [];
  const bluffNames = state.demonBluffs.map(
    (id) => resolveCharacter(id, customChars)?.name ?? id
  );
  const modifierChars = [...state.activeFabledIds, ...state.activeLoricIds]
    .map((id) => resolveCharacter(id, customChars))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const groupedLog = useMemo(() => {
    const groups: { key: string; label: string; entries: typeof state.gameLog }[] = [];
    for (const entry of state.gameLog) {
      const key = `${entry.dayPhase}-${entry.dayNumber}`;
      const label = `${entry.dayPhase === 'night' ? 'Night' : 'Day'} ${entry.dayNumber}`;
      const last = groups[groups.length - 1];
      if (last && last.key === key) {
        last.entries.push(entry);
      } else {
        groups.push({ key, label, entries: [entry] });
      }
    }
    return groups;
  }, [state.gameLog]);

  const handleCopy = async () => {
    const text = formatGameSummaryText(state, winner);
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleArchive = () => {
    if (state.seats.length === 0) return;
    archiveGame({
      scriptName: state.activeScript?.name ?? 'Custom Script',
      winner: winner === 'none' ? 'unset' : winner,
      dayPhase: state.dayPhase,
      dayNumber: state.dayNumber,
      seats: state.seats.map((s) => ({ ...s, reminders: [...s.reminders] })),
      demonBluffs: [...state.demonBluffs],
      activeFabledIds: [...state.activeFabledIds],
      activeLoricIds: [...state.activeLoricIds],
      gameLog: [...state.gameLog],
    });
    setArchived(true);
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Grim Reveal & Event Log"
      maxWidthClass="md:max-w-2xl"
      zIndexClass="z-[70]"
    >
      <div className="space-y-4">
        {/* Top Tab Switcher + Copy Recap */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-1">
            <button
              type="button"
              onClick={() => setTab('reveal')}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
                tab === 'reveal'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Grim Reveal ({state.seats.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('log')}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
                tab === 'log'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>Event Log ({state.gameLog.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={archived || state.seats.length === 0}
              onClick={handleArchive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#181620] border border-[#2E9E6B]/45 text-xs font-semibold text-[#2E9E6B] hover:border-[#2E9E6B] disabled:opacity-75"
            >
              {archived ? <Check className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
              <span>{archived ? 'Archived to History' : 'Archive to History'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#181620] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253] hover:border-[#C8A253]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#2E9E6B]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Text Recap'}</span>
            </button>
          </div>
        </div>

        {tab === 'reveal' ? (
          <div className="space-y-4">
            {/* Winner Banner Selector */}
            <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#ABA293] flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#C8A253]" />
                <span>Declare Winner (for reveal &amp; recap):</span>
              </div>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'good', label: 'Good Wins', activeClass: 'bg-[#4B8BF5] text-white border-[#4B8BF5]' },
                    { id: 'evil', label: 'Evil Wins', activeClass: 'bg-[#E02847] text-white border-[#E02847]' },
                    { id: 'none', label: 'Unset', activeClass: 'bg-[#221F2D] text-[#F2EAD8] border-[#C8A253]/50' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWinner(opt.id)}
                    className={[
                      'px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors',
                      winner === opt.id
                        ? opt.activeClass
                        : 'bg-[#181620] border-[#C8A253]/20 text-[#ABA293] hover:text-[#F2EAD8]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {winner !== 'none' && (
              <div
                className={[
                  'rounded-2xl border-2 px-4 py-3 text-center font-display text-xl font-bold',
                  winner === 'good'
                    ? 'bg-[#132238] border-[#4B8BF5] text-[#93C5FD]'
                    : 'bg-[#2A1118] border-[#E02847] text-[#FDA4AF]',
                ].join(' ')}
              >
                {winner === 'good' ? 'Good Wins!' : 'Evil Wins!'}
              </div>
            )}

            {/* Full Seat Roster */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {state.seats.map((s) => {
                const ch = resolveCharacter(s.characterId, customChars);
                const perceived = s.perceivedCharacterId
                  ? resolveCharacter(s.perceivedCharacterId, customChars)
                  : undefined;
                const ability = s.abilityCharacterId
                  ? resolveCharacter(s.abilityCharacterId, customChars)
                  : undefined;
                const mad = s.madCharacterId
                  ? resolveCharacter(s.madCharacterId, customChars)
                  : undefined;
                const team = ch?.team ?? 'townsfolk';
                return (
                  <div
                    key={s.index}
                    className={[
                      'rounded-xl border p-3 flex items-start gap-3',
                      s.isDead
                        ? 'bg-[#121018] border-[#C8A253]/15 opacity-85'
                        : 'bg-[#181620] border-[#C8A253]/25',
                    ].join(' ')}
                  >
                    <CharacterSigil
                      characterId={ch?.id ?? 'unknown'}
                      team={team}
                      className="w-9 h-9 shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-[#F2EAD8] truncate">
                          #{s.index + 1} {s.name}
                        </span>
                        <span
                          className={[
                            'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0',
                            s.alignment === 'evil'
                              ? 'bg-[#2A1118] text-[#E02847] border border-[#E02847]/40'
                              : 'bg-[#132238] text-[#4B8BF5] border border-[#4B8BF5]/40',
                          ].join(' ')}
                        >
                          {s.alignment === 'evil' ? 'Evil' : 'Good'}
                        </span>
                      </div>

                      <div className="text-xs font-semibold flex flex-wrap items-center gap-1.5">
                        <span style={{ color: TEAM_COLORS[team] }}>
                          {ch?.name ?? s.characterId}
                        </span>
                        <span className="text-[10px] text-[#ABA293] font-normal">
                          ({TEAM_LABELS[team]})
                        </span>
                        {s.isDead && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[#ABA293]">
                            <Skull className="w-3 h-3 text-[#E02847]" />
                            Dead
                          </span>
                        )}
                      </div>

                      {perceived && (
                        <div className="text-[11px] text-[#C8A253]">
                          thinks: {perceived.name}
                        </div>
                      )}
                      {ability && (
                        <div className="text-[11px] text-[#38BDF8]">
                          had ability: {ability.name}
                        </div>
                      )}
                      {mad && (
                        <div className="text-[11px] text-[#D8B4FE]">
                          mad as: {mad.name}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bluffs & Modifiers */}
            <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3.5 text-xs space-y-1.5">
              <div>
                <strong className="text-[#C8A253]">Demon Bluffs:</strong>{' '}
                <span className="text-[#F2EAD8]">
                  {bluffNames.length > 0 ? bluffNames.join(', ') : 'None'}
                </span>
              </div>
              {modifierChars.length > 0 && (
                <div>
                  <strong className="text-[#D4AF37]">Active Fabled &amp; Loric:</strong>{' '}
                  <span className="text-[#F2EAD8]">
                    {modifierChars.map((m) => m.name).join(', ')}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : groupedLog.length === 0 ? (
          <div className="rounded-2xl border border-[#C8A253]/20 bg-[#181620]/60 p-6 text-center text-sm text-[#ABA293]">
            No deaths, executions, role changes, or phase transitions logged yet.
          </div>
        ) : (
          <div className="space-y-3">
            {groupedLog.map((group) => (
              <section
                key={group.key}
                className="rounded-xl border border-[#C8A253]/20 bg-[#181620] p-3.5 space-y-2"
              >
                <h3 className="font-display text-sm font-bold text-[#C8A253]">
                  {group.label}
                </h3>
                <ul className="space-y-1 text-xs text-[#F2EAD8]/90 list-disc pl-4">
                  {group.entries.map((entry) => (
                    <li key={entry.id}>{entry.text}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
