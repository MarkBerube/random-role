import { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Gavel,
  Skull,
  ArrowLeftRight,
  Plus,
  X,
  RefreshCw,
  Trash2,
  Search,
  UserX,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ALL_CHARACTERS, resolveCharacter } from '../../data/catalog';
import { getBaseDistribution } from '../../engine/distribution';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { ModalSheet } from '../ui/ModalSheet';
import { TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';

const GENERIC_REMINDERS = [
  'Poisoned',
  'Drunk',
  'Protected',
  'Safe',
  'Red Herring',
  'No Ability',
  'Mad',
];

interface SeatInspectorSheetProps {
  seatIndex: number | null;
  onSelectSeat?: (seatIndex: number) => void;
  onClose: () => void;
}

export function SeatInspectorSheet({ seatIndex, onSelectSeat, onClose }: SeatInspectorSheetProps) {
  const { state, dispatch } = useGame();
  const [customReminder, setCustomReminder] = useState('');
  const [rolePickerOpen, setRolePickerOpen] = useState<'true' | 'perceived' | 'mad' | 'ability' | null>(null);
  const [resetAlignmentOnChange, setResetAlignmentOnChange] = useState(false);
  const [roleSearch, setRoleSearch] = useState('');
  const [swapPickerOpen, setSwapPickerOpen] = useState(false);
  const [executeOpen, setExecuteOpen] = useState(false);

  // Reset inline pickers whenever inspecting a different seat
  useEffect(() => {
    setRolePickerOpen(null);
    setRoleSearch('');
    setSwapPickerOpen(false);
    setExecuteOpen(false);
    setCustomReminder('');
    setResetAlignmentOnChange(false);
  }, [seatIndex]);

  const customChars = state.activeScript?.customCharacters ?? [];
  const seat = seatIndex !== null ? state.seats[seatIndex] : null;
  const char = seat ? resolveCharacter(seat.characterId, customChars) : undefined;
  const perceivedChar =
    seat?.perceivedCharacterId
      ? resolveCharacter(seat.perceivedCharacterId, customChars)
      : undefined;
  const madChar =
    seat?.madCharacterId
      ? resolveCharacter(seat.madCharacterId, customChars)
      : undefined;
  const abilityChar =
    seat?.abilityCharacterId
      ? resolveCharacter(seat.abilityCharacterId, customChars)
      : undefined;

  const inPlayTownsfolkIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of state.seats) {
      if (seat && s.index === seat.index) continue;
      const ch = resolveCharacter(s.characterId, customChars);
      if (ch?.team === 'townsfolk') ids.add(ch.id);
    }
    return ids;
  }, [state.seats, seat, customChars]);

  const inPlayReminderOptions = useMemo(() => {
    const items: { label: string; sourceCharacterId: string; sourceName: string }[] = [];
    const seen = new Set<string>();
    const activeIds = new Set<string>([
      ...state.seats.map((s) => s.characterId),
      ...state.seats.map((s) => s.perceivedCharacterId).filter((id): id is string => Boolean(id)),
      ...state.seats.map((s) => s.abilityCharacterId).filter((id): id is string => Boolean(id)),
      ...state.activeFabledIds,
      ...state.activeLoricIds,
      ...(state.hasLilMonsta ? ['lilmonsta'] : []),
    ]);
    for (const id of activeIds) {
      const ch = resolveCharacter(id, customChars);
      if (!ch) continue;
      for (const r of [...ch.reminders, ...(ch.remindersGlobal ?? [])]) {
        if (r.trim().toLowerCase() === 'dead') continue;
        const key = `${ch.id}:${r}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ label: r, sourceCharacterId: ch.id, sourceName: ch.name });
      }
    }
    return items;
  }, [state.seats, state.activeFabledIds, state.activeLoricIds, state.hasLilMonsta, customChars]);

  const roleChoices = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    const scriptIdSet = new Set(state.activeScript?.characterIds ?? []);
    const all = [...ALL_CHARACTERS, ...customChars].filter(
      (c) => c.team !== 'fabled' && c.team !== 'loric'
    );
    const filtered = all.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.team.includes(q)
    );
    const isPixieMad = rolePickerOpen === 'mad' && seat?.characterId === 'pixie';
    const isGeneralMad = rolePickerOpen === 'mad' && seat?.characterId !== 'pixie';
    const isAbilityPick = rolePickerOpen === 'ability';
    const executedCharId =
      state.executedTodayIndex !== null && state.executedDiedToday
        ? state.seats[state.executedTodayIndex]?.characterId
        : undefined;

    const rank = (c: (typeof all)[number]): number => {
      if (isPixieMad) {
        if (inPlayTownsfolkIds.has(c.id)) return 0;
        if (scriptIdSet.has(c.id) && c.team === 'townsfolk') return 1;
        if (scriptIdSet.has(c.id)) return 2;
        return 3;
      }
      if (isGeneralMad) {
        if (
          scriptIdSet.has(c.id) &&
          (c.team === 'townsfolk' || c.team === 'outsider' || c.id === 'goblin')
        ) {
          return 0;
        }
        if (scriptIdSet.has(c.id)) return 1;
        return 2;
      }
      if (isAbilityPick) {
        if (seat?.characterId === 'cannibal' && executedCharId && c.id === executedCharId) return 0;
        if (seat?.characterId === 'alchemist') {
          if (scriptIdSet.has(c.id) && c.team === 'minion') return 0;
          if (c.team === 'minion') return 1;
          return 2;
        }
        if (seat?.characterId === 'apprentice') {
          const wantTeam = seat.alignment === 'evil' ? 'minion' : 'townsfolk';
          if (scriptIdSet.has(c.id) && c.team === wantTeam) return 0;
          if (scriptIdSet.has(c.id)) return 1;
          return 2;
        }
        if (seat?.characterId === 'philosopher' || char?.team === 'demon') {
          if (scriptIdSet.has(c.id) && (c.team === 'townsfolk' || c.team === 'outsider')) return 0;
          if (scriptIdSet.has(c.id)) return 1;
          return 2;
        }
        return scriptIdSet.has(c.id) ? 0 : 1;
      }
      return scriptIdSet.has(c.id) ? 0 : 1;
    };

    return filtered.sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }, [
    roleSearch,
    state.activeScript,
    state.executedTodayIndex,
    state.executedDiedToday,
    state.seats,
    customChars,
    rolePickerOpen,
    seat?.characterId,
    seat?.alignment,
    char?.team,
    inPlayTownsfolkIds,
  ]);

  if (!seat) return null;

  const handleAddCustomReminder = () => {
    const trimmed = customReminder.trim();
    if (!trimmed) return;
    dispatch({ type: 'ADD_REMINDER', seatIndex: seat.index, label: trimmed });
    setCustomReminder('');
  };

  return (
    <ModalSheet
      open={seatIndex !== null}
      zIndexClass="z-[70]"
      onClose={() => {
        setRolePickerOpen(null);
        setSwapPickerOpen(false);
        onClose();
      }}
      title={`Seat ${seat.index + 1}: ${seat.name}`}
    >
      <div className="space-y-5">
        {/* Character header & ability */}
        <div className="rounded-xl bg-[#181620] border border-[#C8A253]/25 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="font-display text-lg font-bold text-[#F2EAD8] flex flex-wrap items-center gap-1.5">
                <span>{char?.name ?? seat.characterId}</span>
                {perceivedChar && (
                  <span className="text-sm text-[#C8A253] font-normal">
                    (thinks: {perceivedChar.name})
                  </span>
                )}
                {madChar && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#241B2F] border border-[#C084FC]/60 text-xs font-sans font-semibold text-[#D8B4FE]">
                    <span>Mad: {madChar.name}</span>
                    <button
                      type="button"
                      aria-label="Clear mad role"
                      onClick={() =>
                        dispatch({
                          type: 'SET_MAD_ROLE',
                          seatIndex: seat.index,
                          madCharacterId: undefined,
                        })
                      }
                      className="text-[#D8B4FE]/80 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {abilityChar && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#13222C] border border-[#38BDF8]/60 text-xs font-sans font-semibold text-[#38BDF8]">
                    <span>Has: {abilityChar.name}</span>
                    <button
                      type="button"
                      aria-label="Clear granted ability"
                      onClick={() =>
                        dispatch({
                          type: 'SET_ABILITY_ROLE',
                          seatIndex: seat.index,
                          abilityCharacterId: undefined,
                        })
                      }
                      className="text-[#38BDF8]/80 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
              <div className="text-xs flex items-center gap-2 mt-0.5">
                <span style={{ color: char ? TEAM_COLORS[char.team] : '#C8A253' }}>
                  {char ? TEAM_LABELS[char.team] : 'Custom'}
                </span>
                <span className="text-[#ABA293]">·</span>
                <span className={seat.alignment === 'evil' ? 'text-[#E02847] font-semibold' : 'text-[#4B8BF5] font-semibold'}>
                  {seat.alignment === 'evil' ? 'Evil' : 'Good'}
                </span>
                {seat.isTraveller && <span className="text-[#9B6BFF]">· Traveller</span>}
              </div>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'FLIP_ALIGNMENT', seatIndex: seat.index })}
              className="px-3 py-1.5 rounded-lg text-xs border border-[#C8A253]/30 text-[#F2EAD8] hover:bg-[#221F2D] transition-colors duration-150"
            >
              Flip to {seat.alignment === 'good' ? 'Evil' : 'Good'}
            </button>
          </div>
          {char?.ability && (
            <p className="text-xs text-[#ABA293] leading-relaxed">{char.ability}</p>
          )}
          {state.activeFabledIds.includes('spiritofivory') &&
            seat.alignment === 'good' &&
            !seat.isTraveller &&
            (() => {
              const nonTravSeats = state.seats.filter((s) => !s.isTraveller);
              const baseDist = getBaseDistribution(nonTravSeats.length || 5);
              const baseEvil = baseDist.minion + baseDist.demon;
              const currentEvil = nonTravSeats.filter((s) => s.alignment === 'evil').length;
              if (currentEvil >= baseEvil + 1) {
                return (
                  <p className="text-[11px] font-semibold text-[#C8A253] bg-[#1F1A28] border border-[#C8A253]/45 rounded-lg px-2.5 py-1.5">
                    Spirit of Ivory limit reached ({currentEvil} Evil vs {baseEvil} base): at most 1 extra Evil player may exist!
                  </p>
                );
              }
              return null;
            })()}
        </div>

        {/* Quick Life / Death / Ghost Vote Toggles */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => dispatch({ type: 'TOGGLE_DEAD', seatIndex: seat.index })}
            className={[
              'py-3 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150',
              seat.isDead
                ? 'bg-[#2A1118] border-[#E02847] text-[#F2EAD8]'
                : 'bg-[#181620] border-[#C8A253]/30 text-[#F2EAD8] hover:border-[#E02847]',
            ].join(' ')}
          >
            <Skull className="w-4 h-4 text-[#E02847]" />
            <span>{seat.isDead ? 'Revive Player' : 'Mark Dead'}</span>
          </button>

          <button
            type="button"
            disabled={!seat.isDead}
            onClick={() => dispatch({ type: 'TOGGLE_GHOST_VOTE', seatIndex: seat.index })}
            className={[
              'py-3 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-35 transition-colors duration-150',
              seat.isDead && seat.hasGhostVote
                ? 'bg-[#221F2D] border-[#C8A253] text-[#F2EAD8]'
                : 'bg-[#181620] border-[#C8A253]/20 text-[#ABA293]',
            ].join(' ')}
          >
            <Flame className="w-4 h-4 text-[#C8A253]" />
            <span>{seat.hasGhostVote ? 'Spend Ghost Vote' : 'Restore Ghost Vote'}</span>
          </button>
        </div>

        {/* Resurrection note for spent / start-knowing abilities */}
        {seat.isDead &&
          (Boolean(char?.firstNightReminder) ||
            seat.reminders.some((r) => r.label.toLowerCase() === 'no ability')) && (
            <p className="text-[11px] text-[#C8A253] bg-[#1F1A28] border border-[#C8A253]/30 rounded-lg px-3 py-2">
              Resurrection rule: reviving clears &quot;No Ability&quot; (restoring spent once-per-game abilities)
              {char?.firstNightReminder
                ? ` and ${char.name}'s start-knowing / Night 1 ability re-runs tonight.`
                : '.'}
            </p>
          )}

        {/* Direct non-vote execution (collapsed by default so Mark Dead is the single primary death button) */}
        {!seat.isTraveller && (
          <div className="rounded-xl bg-[#181620] border border-[#E02847]/25 overflow-hidden">
            <button
              type="button"
              onClick={() => setExecuteOpen((v) => !v)}
              className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#221F2D] transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#ABA293] flex items-center gap-1.5">
                  <Gavel className="w-3.5 h-3.5 text-[#E02847] shrink-0" />
                  <span>Execute Today (Madness / Virgin / Vizier)</span>
                </div>
                {state.executedTodayIndex !== null && (
                  <p className="text-[11px] text-[#ABA293] mt-0.5">
                    Note: an execution already occurred today (only 1 execution per day unless Butcher is active).
                  </p>
                )}
              </div>
              {executeOpen ? (
                <ChevronUp className="w-4 h-4 text-[#ABA293] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#ABA293] shrink-0" />
              )}
            </button>
            {seat.characterId === 'mutant' && isSeatDroisoned(seat) && (
              <p className="mx-3 mb-2.5 text-[11px] text-[#C8A253] bg-[#1F1A28] border border-[#C8A253]/40 rounded-lg px-2.5 py-1.5">
                Mutant is droisoned — cannot be executed for Mutant madness while drunk/poisoned.
              </p>
            )}
            {executeOpen && (
              <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2 border-t border-[#C8A253]/10">
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'EXECUTE_SEAT', seatIndex: seat.index, survives: false })
                  }
                  className="py-2 px-3 rounded-lg bg-[#2A1118] border border-[#E02847]/60 text-xs font-semibold text-[#F2EAD8] hover:bg-[#E02847]/25"
                >
                  Execute &amp; Kill
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'EXECUTE_SEAT', seatIndex: seat.index, survives: true })
                  }
                  className="py-2 px-3 rounded-lg bg-[#181620] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253] hover:bg-[#221F2D]"
                >
                  Execute (Survives)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Reminder Tokens */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-semibold text-[#C8A253]">Attached reminder tokens</h3>
            <p className="text-[11px] text-[#ABA293]">
              Track hidden status effects (Poisoned, Drunk, Protected, Red Herring, etc.) — read automatically by Night Order &amp; Nominations.
            </p>
          </div>
          {seat.reminders.length === 0 ? (
            <p className="text-xs text-[#ABA293]">No reminder tokens placed on this seat.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {seat.reminders.map((rem) => (
                <button
                  key={rem.id}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'REMOVE_REMINDER',
                      seatIndex: seat.index,
                      reminderId: rem.id,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#241B2F] border border-[#C8A253]/60 text-xs font-medium text-[#F2EAD8] hover:border-[#E02847]"
                >
                  <span>{rem.label}</span>
                  <X className="w-3 h-3 text-[#ABA293]" />
                </button>
              ))}
            </div>
          )}

          {/* Quick Generic Reminders */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {GENERIC_REMINDERS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => dispatch({ type: 'ADD_REMINDER', seatIndex: seat.index, label })}
                className="px-2.5 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/25 text-xs text-[#F2EAD8] hover:border-[#C8A253] transition-colors duration-150"
              >
                + {label}
              </button>
            ))}
          </div>

          {/* In-Play Character Specific Reminders */}
          {inPlayReminderOptions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] text-[#ABA293]">In-play character reminders</div>
              <div className="flex flex-wrap gap-1.5">
                {inPlayReminderOptions.map((opt) => (
                  <button
                    key={`${opt.sourceCharacterId}:${opt.label}`}
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: 'ADD_REMINDER',
                        seatIndex: seat.index,
                        label: opt.label,
                        sourceCharacterId: opt.sourceCharacterId,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs text-[#F2EAD8] hover:border-[#C8A253]"
                  >
                    + {opt.label} <span className="text-[#ABA293]">({opt.sourceName})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Reminder Input */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={customReminder}
              onChange={(e) => setCustomReminder(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustomReminder();
              }}
              placeholder="Custom reminder label..."
              className="flex-1 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 px-3 py-2 text-xs text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
            />
            <button
              type="button"
              onClick={handleAddCustomReminder}
              className="px-3 py-2 rounded-xl bg-[#221F2D] border border-[#C8A253]/35 text-xs font-semibold text-[#C8A253] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Role & Seat Management */}
        <div className="space-y-2.5 pt-2 border-t border-[#C8A253]/15">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setRoleSearch('');
                setRolePickerOpen(rolePickerOpen === 'true' ? null : 'true');
              }}
              className="px-3 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#F2EAD8] inline-flex items-center gap-1.5 hover:border-[#C8A253]"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#C8A253]" />
              <span>Change Character</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleSearch('');
                setRolePickerOpen(rolePickerOpen === 'perceived' ? null : 'perceived');
              }}
              className="px-3 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#F2EAD8] hover:border-[#C8A253]"
            >
              Set Perceived Role
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleSearch('');
                setRolePickerOpen(rolePickerOpen === 'mad' ? null : 'mad');
              }}
              className={[
                'px-3 py-2 rounded-xl border text-xs font-medium transition-colors',
                madChar
                  ? 'bg-[#241B2F] border-[#C084FC]/60 text-[#D8B4FE] hover:border-[#C084FC]'
                  : 'bg-[#181620] border-[#C8A253]/30 text-[#F2EAD8] hover:border-[#C8A253]',
              ].join(' ')}
            >
              {madChar ? `Mad: ${madChar.name}` : 'Set Mad Role'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleSearch('');
                setRolePickerOpen(rolePickerOpen === 'ability' ? null : 'ability');
              }}
              className={[
                'px-3 py-2 rounded-xl border text-xs font-medium transition-colors',
                abilityChar
                  ? 'bg-[#13222C] border-[#38BDF8]/60 text-[#38BDF8] hover:border-[#38BDF8]'
                  : 'bg-[#181620] border-[#C8A253]/30 text-[#F2EAD8] hover:border-[#C8A253]',
              ].join(' ')}
            >
              {abilityChar ? `Has: ${abilityChar.name}` : 'Set Granted Ability'}
            </button>
            {seat.characterId === 'pixie' &&
              madChar &&
              seat.abilityCharacterId !== madChar.id && (
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'SET_ABILITY_ROLE',
                      seatIndex: seat.index,
                      abilityCharacterId: madChar.id,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#13222C] border border-[#38BDF8]/70 text-xs font-semibold text-[#38BDF8] hover:bg-[#193040]"
                >
                  Gain {madChar.name} Ability
                </button>
              )}
            <button
              type="button"
              onClick={() => setSwapPickerOpen((v) => !v)}
              className="px-3 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#F2EAD8] inline-flex items-center gap-1.5 hover:border-[#C8A253]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#C8A253]" />
              <span>Swap Seat</span>
            </button>
            {(state.hasPendingMarionette ||
              state.activeScript?.characterIds.includes('marionette')) &&
              seat.characterId !== 'marionette' && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'ASSIGN_MARIONETTE', seatIndex: seat.index })}
                  className="px-3 py-2 rounded-xl bg-[#2A1118] border border-[#C8A253]/55 text-xs font-semibold text-[#C8A253] hover:border-[#C8A253]"
                >
                  Assign as Marionette
                </button>
              )}
            {seat.isTraveller && (
              <>
                {!seat.isDead && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({ type: 'EXILE_TRAVELLER', seatIndex: seat.index })
                    }
                    className="px-3 py-2 rounded-xl bg-[#221F2D] border border-[#9B6BFF]/60 text-xs font-semibold text-[#F2EAD8] inline-flex items-center gap-1.5 hover:border-[#9B6BFF]"
                  >
                    <UserX className="w-3.5 h-3.5 text-[#9B6BFF]" />
                    <span>Exile (Kill)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'REMOVE_TRAVELLER', seatIndex: seat.index });
                    onClose();
                  }}
                  className="px-3 py-2 rounded-xl bg-[#2A1118] border border-[#E02847]/60 text-xs font-medium text-[#F2EAD8] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#E02847]" />
                  <span>Remove Seat (Left Game)</span>
                </button>
              </>
            )}
          </div>

          {rolePickerOpen && (
            <div className="rounded-xl border border-[#C8A253]/30 bg-[#0E0D12] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#C8A253]">
                  {rolePickerOpen === 'true'
                    ? 'Select new true character'
                    : rolePickerOpen === 'perceived'
                      ? 'Select perceived character (Drunk / Lunatic / Marionette)'
                      : rolePickerOpen === 'ability'
                        ? 'Select granted ability (Alchemist / Philosopher / Boffin / Cannibal / Apprentice / Pixie)'
                        : seat.characterId === 'pixie'
                          ? 'Select Townsfolk Pixie is mad as (in-play listed first)'
                          : 'Select character this player is mad as (Cerenovus / Pixie)'}
                </span>
                {rolePickerOpen === 'perceived' && seat.perceivedCharacterId && (
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: 'SET_PERCEIVED_ROLE',
                        seatIndex: seat.index,
                        perceivedCharacterId: undefined,
                      });
                      setRolePickerOpen(null);
                    }}
                    className="text-xs text-[#E02847]"
                  >
                    Clear perceived
                  </button>
                )}
                {rolePickerOpen === 'mad' && seat.madCharacterId && (
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: 'SET_MAD_ROLE',
                        seatIndex: seat.index,
                        madCharacterId: undefined,
                      });
                      setRolePickerOpen(null);
                    }}
                    className="text-xs text-[#E02847]"
                  >
                    Clear mad role
                  </button>
                )}
                {rolePickerOpen === 'ability' && seat.abilityCharacterId && (
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: 'SET_ABILITY_ROLE',
                        seatIndex: seat.index,
                        abilityCharacterId: undefined,
                      });
                      setRolePickerOpen(null);
                    }}
                    className="text-xs text-[#E02847]"
                  >
                    Clear ability
                  </button>
                )}
              </div>
              {rolePickerOpen === 'true' && (
                <label className="flex items-center gap-2 text-[11px] text-[#ABA293] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetAlignmentOnChange}
                    onChange={(e) => setResetAlignmentOnChange(e.target.checked)}
                    className="accent-[#C8A253] w-3.5 h-3.5"
                  />
                  <span>
                    Also update alignment to match new character&apos;s team (default keeps current alignment per Pit-Hag / Barber / Hatter rules)
                  </span>
                </label>
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#ABA293] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Search character..."
                  className="w-full rounded-lg bg-[#181620] border border-[#C8A253]/20 pl-8 pr-3 py-1.5 text-xs text-[#F2EAD8]"
                />
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-[#C8A253]/10">
                {roleChoices.slice(0, 40).map((c) => {
                  const isInPlayPixieTarget =
                    rolePickerOpen === 'mad' &&
                    seat.characterId === 'pixie' &&
                    inPlayTownsfolkIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        if (rolePickerOpen === 'true') {
                          dispatch({
                            type: 'CHANGE_SEAT_ROLE',
                            seatIndex: seat.index,
                            characterId: c.id,
                            resetAlignment: resetAlignmentOnChange,
                          });
                        } else if (rolePickerOpen === 'perceived') {
                          dispatch({
                            type: 'SET_PERCEIVED_ROLE',
                            seatIndex: seat.index,
                            perceivedCharacterId: c.id,
                          });
                        } else if (rolePickerOpen === 'ability') {
                          dispatch({
                            type: 'SET_ABILITY_ROLE',
                            seatIndex: seat.index,
                            abilityCharacterId: c.id,
                          });
                        } else {
                          dispatch({
                            type: 'SET_MAD_ROLE',
                            seatIndex: seat.index,
                            madCharacterId: c.id,
                          });
                        }
                        setRolePickerOpen(null);
                      }}
                      className="w-full text-left px-2.5 py-2 text-xs hover:bg-[#181620] flex items-center justify-between gap-2"
                    >
                      <span className="text-[#F2EAD8] font-medium flex items-center gap-1.5">
                        <span>{c.name}</span>
                        {isInPlayPixieTarget && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2E9E6B]/20 border border-[#2E9E6B]/50 text-[10px] font-semibold text-[#2E9E6B]">
                            In play
                          </span>
                        )}
                      </span>
                      <span style={{ color: TEAM_COLORS[c.team] }}>{TEAM_LABELS[c.team]}</span>
                    </button>
                  );
                })}
              </div>
              {roleChoices.length > 40 && (
                <p className="text-[11px] text-[#ABA293]">
                  Showing 40 of {roleChoices.length} characters — type to filter.
                </p>
              )}
            </div>
          )}

          {swapPickerOpen && (
            <div className="rounded-xl border border-[#C8A253]/30 bg-[#0E0D12] p-3 space-y-3">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#C8A253]">Shift chair around circle:</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const n = state.seats.length;
                      const target = (seat.index - 1 + n) % n;
                      dispatch({ type: 'MOVE_SEAT', fromIndex: seat.index, toIndex: target });
                      if (onSelectSeat) onSelectSeat(target);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/35 text-xs font-medium text-[#F2EAD8] hover:border-[#C8A253]"
                  >
                    ← Move Earlier (#{((seat.index - 1 + state.seats.length) % state.seats.length) + 1})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const n = state.seats.length;
                      const target = (seat.index + 1) % n;
                      dispatch({ type: 'MOVE_SEAT', fromIndex: seat.index, toIndex: target });
                      if (onSelectSeat) onSelectSeat(target);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/35 text-xs font-medium text-[#F2EAD8] hover:border-[#C8A253]"
                  >
                    Move Later (#{((seat.index + 1) % state.seats.length) + 1}) →
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#C8A253]/15">
                <div className="text-xs font-semibold text-[#C8A253]">Or swap seat position with:</div>
                <div className="flex flex-wrap gap-1.5">
                  {state.seats
                    .filter((other) => other.index !== seat.index)
                    .map((other) => (
                      <button
                        key={other.index}
                        type="button"
                        onClick={() => {
                          dispatch({
                            type: 'SWAP_SEATS',
                            indexA: seat.index,
                            indexB: other.index,
                          });
                          setSwapPickerOpen(false);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs text-[#F2EAD8] hover:border-[#C8A253]"
                      >
                        #{other.index + 1} {other.name}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Player Name & GM Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#C8A253]/15">
          <label className="space-y-1 block">
            <span className="text-xs text-[#ABA293]">Player name</span>
            <input
              type="text"
              value={seat.name}
              onChange={(e) =>
                dispatch({ type: 'SET_SEAT_NAME', index: seat.index, name: e.target.value })
              }
              className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-sm text-[#F2EAD8]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs text-[#ABA293]">Private GM notes</span>
            <input
              type="text"
              value={seat.notes}
              onChange={(e) =>
                dispatch({ type: 'SET_SEAT_NOTES', seatIndex: seat.index, notes: e.target.value })
              }
              placeholder="Claims, night info given..."
              className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-sm text-[#F2EAD8]"
            />
          </label>
        </div>
      </div>
    </ModalSheet>
  );
}
