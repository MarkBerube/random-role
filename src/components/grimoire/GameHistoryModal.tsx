import { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Check,
  Copy,
  ScrollText,
  Skull,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type { ArchivedGame } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { ModalSheet } from '../ui/ModalSheet';

interface GameHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

function formatArchivedText(game: ArchivedGame): string {
  const lines: string[] = [];
  lines.push(`Clocktower Grimoire — ${game.scriptName}`);
  lines.push(`Date: ${new Date(game.archivedAt).toLocaleDateString()}`);
  if (game.winner === 'good') lines.push('Winner: Good');
  else if (game.winner === 'evil') lines.push('Winner: Evil');
  lines.push(
    `Ended on: ${game.dayPhase === 'night' ? 'Night' : 'Day'} ${game.dayNumber} (${game.seats.length} players)`
  );
  lines.push('');
  lines.push('Grim Reveal:');
  for (const s of game.seats) {
    const ch = resolveCharacter(s.characterId);
    const status = s.isDead ? 'Dead' : 'Alive';
    const align = s.alignment === 'evil' ? 'Evil' : 'Good';
    lines.push(`#${s.index + 1} ${s.name} — ${ch?.name ?? s.characterId} [${align} · ${status}]`);
  }
  if (game.gameLog.length > 0) {
    lines.push('');
    lines.push('Event Log:');
    for (const entry of game.gameLog) {
      const label = `${entry.dayPhase === 'night' ? 'Night' : 'Day'} ${entry.dayNumber}`;
      lines.push(`- [${label}] ${entry.text}`);
    }
  }
  return lines.join('\n');
}

export function GameHistoryModal({ open, onClose }: GameHistoryModalProps) {
  const { gameHistory, deleteArchivedGame } = useGame();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selected = gameHistory.find((g) => g.id === selectedId) ?? null;

  const goodWins = gameHistory.filter((g) => g.winner === 'good').length;
  const evilWins = gameHistory.filter((g) => g.winner === 'evil').length;

  const handleCopy = async (game: ArchivedGame) => {
    try {
      await navigator.clipboard?.writeText(formatArchivedText(game));
      setCopiedId(game.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        setSelectedId(null);
        onClose();
      }}
      title="Past Game History"
      maxWidthClass="md:max-w-2xl"
      zIndexClass="z-[70]"
    >
      {selected ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#F2EAD8] hover:border-[#C8A253]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to list</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy(selected)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253] hover:border-[#C8A253]"
            >
              {copiedId === selected.id ? (
                <Check className="w-3.5 h-3.5 text-[#2E9E6B]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === selected.id ? 'Copied!' : 'Copy Recap'}</span>
            </button>
          </div>

          <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-display text-base font-bold text-[#F2EAD8]">
                {selected.scriptName}
              </div>
              <div className="text-xs text-[#ABA293]">
                {new Date(selected.archivedAt).toLocaleString()} · Ended{' '}
                {selected.dayPhase === 'night' ? 'Night' : 'Day'} {selected.dayNumber} ·{' '}
                {selected.seats.length} players
              </div>
            </div>
            {selected.winner !== 'unset' && (
              <span
                className={[
                  'px-2.5 py-1 rounded-lg text-xs font-bold border',
                  selected.winner === 'good'
                    ? 'bg-[#4B8BF5]/20 border-[#4B8BF5] text-[#4B8BF5]'
                    : 'bg-[#E02847]/20 border-[#E02847] text-[#E02847]',
                ].join(' ')}
              >
                {selected.winner === 'good' ? 'Good Wins' : 'Evil Wins'}
              </span>
            )}
          </div>

          {/* Seat Roster */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#C8A253] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Final Grimoire ({selected.seats.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selected.seats.map((s) => {
                const ch = resolveCharacter(s.characterId);
                const teamColor = ch ? TEAM_COLORS[ch.team] : '#C8A253';
                return (
                  <div
                    key={s.index}
                    className="rounded-xl bg-[#181620] border border-[#C8A253]/20 p-2.5 flex items-center gap-2.5"
                  >
                    <CharacterSigil
                      characterId={s.characterId}
                      team={ch?.team ?? 'townsfolk'}
                      className="w-7 h-7 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F2EAD8] truncate">
                        #{s.index + 1} {s.name}
                      </div>
                      <div className="text-[11px] flex flex-wrap items-center gap-1">
                        <span style={{ color: teamColor }} className="font-semibold">
                          {ch?.name ?? s.characterId}
                        </span>
                        {ch && <span className="text-[#ABA293]">({TEAM_LABELS[ch.team]})</span>}
                        {s.isDead && (
                          <span className="inline-flex items-center gap-0.5 text-[#E02847]">
                            <Skull className="w-3 h-3" /> Dead
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={[
                        'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0',
                        s.alignment === 'evil'
                          ? 'bg-[#2A1118] border-[#E02847]/45 text-[#E02847]'
                          : 'bg-[#121D30] border-[#4B8BF5]/45 text-[#4B8BF5]',
                      ].join(' ')}
                    >
                      {s.alignment}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Event Log */}
          {selected.gameLog.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#C8A253]/15">
              <div className="text-xs font-semibold text-[#C8A253] flex items-center gap-1.5">
                <ScrollText className="w-3.5 h-3.5" />
                <span>Event Log ({selected.gameLog.length})</span>
              </div>
              <ul className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3 space-y-1.5 text-xs text-[#F2EAD8]/90 max-h-56 overflow-y-auto">
                {selected.gameLog.map((e) => (
                  <li key={e.id}>
                    <span className="text-[#C8A253] font-semibold">
                      [{e.dayPhase === 'night' ? 'Night' : 'Day'} {e.dayNumber}]
                    </span>{' '}
                    {e.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {gameHistory.length > 0 && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-2.5">
                <div className="text-[11px] text-[#ABA293]">Archived</div>
                <div className="font-display text-lg font-bold text-[#F2EAD8] tabular-nums">
                  {gameHistory.length}
                </div>
              </div>
              <div className="rounded-xl bg-[#0E0D12] border border-[#4B8BF5]/30 p-2.5">
                <div className="text-[11px] text-[#4B8BF5]">Good Wins</div>
                <div className="font-display text-lg font-bold text-[#4B8BF5] tabular-nums">
                  {goodWins}
                </div>
              </div>
              <div className="rounded-xl bg-[#0E0D12] border border-[#E02847]/30 p-2.5">
                <div className="text-[11px] text-[#E02847]">Evil Wins</div>
                <div className="font-display text-lg font-bold text-[#E02847] tabular-nums">
                  {evilWins}
                </div>
              </div>
            </div>
          )}

          {gameHistory.length === 0 ? (
            <div className="rounded-2xl border border-[#C8A253]/20 bg-[#0E0D12] p-8 text-center space-y-2">
              <Archive className="w-8 h-8 text-[#C8A253]/50 mx-auto" />
              <div className="text-sm font-semibold text-[#F2EAD8]">No archived games yet</div>
              <p className="text-xs text-[#ABA293] max-w-sm mx-auto">
                At the end of a game, open <strong>Post-Game Grim Reveal &amp; Event Log</strong> from the Grimoire menu and tap <strong>Archive to History</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {gameHistory.map((game) => (
                <div
                  key={game.id}
                  className="rounded-xl bg-[#181620] border border-[#C8A253]/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#F2EAD8] truncate">
                        {game.scriptName}
                      </span>
                      {game.winner === 'good' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4B8BF5]/20 border border-[#4B8BF5]/60 text-[10px] font-bold text-[#4B8BF5]">
                          <Trophy className="w-3 h-3" /> Good Wins
                        </span>
                      )}
                      {game.winner === 'evil' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E02847]/20 border border-[#E02847]/60 text-[10px] font-bold text-[#E02847]">
                          <Trophy className="w-3 h-3" /> Evil Wins
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#ABA293]">
                      {new Date(game.archivedAt).toLocaleDateString()} · {game.seats.length} players ·{' '}
                      Ended {game.dayPhase === 'night' ? 'Night' : 'Day'} {game.dayNumber} ·{' '}
                      {game.gameLog.length} events
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(game.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0E0D12] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253] hover:border-[#C8A253]"
                    >
                      View Reveal &amp; Log
                    </button>
                    <button
                      type="button"
                      aria-label="Delete archived game"
                      onClick={() => deleteArchivedGame(game.id)}
                      className="p-1.5 rounded-lg bg-[#0E0D12] border border-[#E02847]/30 text-[#ABA293] hover:text-[#E02847]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </ModalSheet>
  );
}
