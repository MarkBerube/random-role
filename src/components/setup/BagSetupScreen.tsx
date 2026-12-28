import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Minus,
  Plus,
  Shuffle,
  Users,
  Lock,
  AlertTriangle,
  Sparkles,
  Search,
  ChevronDown,
  ChevronUp,
  Bookmark,
  Trash2,
} from 'lucide-react';
import type { Character, Team } from '../../types/botc';
import {
  FABLED_CHARACTERS,
  LORIC_CHARACTERS,
  resolveCharacter,
  sortCharactersSAO,
} from '../../data/catalog';
import { findMutualExclusionConflicts } from '../../engine/bagBuilder';
import {
  computeSetupAdjustments,
  getBaseDistribution,
  isTeensyville,
} from '../../engine/distribution';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';

const CORE_TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

export function BagSetupScreen() {
  const { state, dispatch, savedRosters, saveRoster, deleteRoster } = useGame();
  const [showSeatNames, setShowSeatNames] = useState(false);
  const [showModifiers, setShowModifiers] = useState(false);
  const [roleSearch, setRoleSearch] = useState('');
  const [rosterName, setRosterName] = useState('');

  const script = state.activeScript;
  const customChars = script?.customCharacters ?? [];

  const scriptCharacters = useMemo(() => {
    if (!script) return [] as Character[];
    return script.characterIds
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is Character => Boolean(c));
  }, [script, customChars]);

  const dist = getBaseDistribution(state.playerCount);
  const teensy = isTeensyville(state.playerCount);

  const bagMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const entry of state.bag) {
      if (entry.count > 0) m.set(entry.characterId, entry.count);
    }
    return m;
  }, [state.bag]);

  const bagTotal = useMemo(
    () =>
      state.bag
        .filter((e) => e.characterId !== 'lilmonsta')
        .reduce((sum, entry) => sum + entry.count, 0),
    [state.bag]
  );

  const bagCountsByTeam = useMemo(() => {
    const counts = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
    for (const entry of state.bag) {
      if (entry.characterId === 'lilmonsta') continue;
      const ch = resolveCharacter(entry.characterId, customChars);
      if (ch && ch.team in counts) {
        counts[ch.team as keyof typeof counts] += entry.count;
      }
    }
    return counts;
  }, [state.bag, customChars]);

  const setupAdjustments = useMemo(
    () =>
      computeSetupAdjustments(
        state.bag,
        [...state.activeFabledIds, ...state.activeLoricIds],
        customChars,
        state.hasLilMonsta
      ),
    [state.bag, state.activeFabledIds, state.activeLoricIds, customChars, state.hasLilMonsta]
  );

  const mutualConflicts = useMemo(
    () =>
      findMutualExclusionConflicts(
        state.bag.filter((b) => b.count > 0).map((b) => b.characterId),
        state.hasLilMonsta
      ),
    [state.bag, state.hasLilMonsta]
  );

  const hasDrunk = (bagMap.get('drunk') ?? 0) > 0;
  const hasLunatic = (bagMap.get('lunatic') ?? 0) > 0;
  const hasPope = state.activeLoricIds.includes('pope');
  const hasTor = state.activeLoricIds.includes('tor');
  const hasToymaker = state.activeFabledIds.includes('toymaker');

  const unusedTownsfolk = useMemo(
    () =>
      sortCharactersSAO(
        scriptCharacters.filter(
          (c) =>
            c.team === 'townsfolk' &&
            c.id !== 'atheist' &&
            (bagMap.get(c.id) ?? 0) === 0
        )
      ),
    [scriptCharacters, bagMap]
  );

  const scriptDemons = useMemo(
    () =>
      sortCharactersSAO(
        scriptCharacters.filter((c) => c.team === 'demon' && c.id !== 'lilmonsta')
      ),
    [scriptCharacters]
  );

  const bluffCandidates = useMemo(
    () =>
      sortCharactersSAO(
        scriptCharacters.filter(
          (c) =>
            (c.team === 'townsfolk' || c.team === 'outsider') &&
            c.id !== 'drunk' &&
            c.id !== 'atheist' &&
            (hasPope ||
              ((bagMap.get(c.id) ?? 0) === 0 &&
                c.id !== state.substitutions.drunkPerceivedId))
        )
      ),
    [scriptCharacters, bagMap, state.substitutions.drunkPerceivedId, hasPope]
  );

  if (!script) return null;

  const filteredByTeam = (team: Team) => {
    const q = roleSearch.trim().toLowerCase();
    return sortCharactersSAO(
      scriptCharacters.filter((c) => {
        if (c.team !== team) return false;
        if (q && !c.name.toLowerCase().includes(q) && !c.ability.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
    );
  };

  const toggleBluff = (id: string) => {
    if (state.demonBluffs.includes(id)) {
      dispatch({
        type: 'SET_BLUFFS',
        bluffs: state.demonBluffs.filter((b) => b !== id),
      });
    } else if (state.demonBluffs.length < 3) {
      dispatch({
        type: 'SET_BLUFFS',
        bluffs: [...state.demonBluffs, id],
      });
    }
  };

  return (
    <div className="min-h-dvh bg-[#0E0D12] text-[#F2EAD8] pb-28">
      <header className="sticky top-0 z-20 border-b border-[#C8A253]/20 bg-[#0E0D12]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Back to scripts"
              onClick={() => dispatch({ type: 'GO_HOME' })}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#F2EAD8] truncate">
                {script.name}
              </h1>
              <p className="text-xs text-[#ABA293] truncate">Session setup and role bag</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: 'AUTO_BUILD_BAG' })}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/50 text-sm font-semibold text-[#C8A253] hover:bg-[#221F2D] transition-colors duration-150 shrink-0"
          >
            <Shuffle className="w-4 h-4" />
            <span>Auto-Build Balanced Bag</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Player Count & Official Distribution */}
        <section className="rounded-2xl border border-[#C8A253]/25 bg-[#181620] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-[#C8A253]" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F2EAD8]">
                  Players in the circle
                </h2>
                <p className="text-xs text-[#ABA293]">
                  5 to 15 base players (Travellers can be added anytime in Grimoire)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease players"
                disabled={state.playerCount <= 5}
                onClick={() =>
                  dispatch({ type: 'SET_PLAYER_COUNT', count: state.playerCount - 1 })
                }
                className="w-10 h-10 rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 flex items-center justify-center text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-12 text-center font-display text-2xl font-bold text-[#F2EAD8] tabular-nums">
                {state.playerCount}
              </span>
              <button
                type="button"
                aria-label="Increase players"
                disabled={state.playerCount >= 15}
                onClick={() =>
                  dispatch({ type: 'SET_PLAYER_COUNT', count: state.playerCount + 1 })
                }
                className="w-10 h-10 rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 flex items-center justify-center text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Official distribution table strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-[#C8A253]/15 tabular-nums">
            <div className="rounded-xl bg-[#0E0D12] p-3 border border-[#4B8BF5]/25">
              <div className="text-xs text-[#4B8BF5]">Townsfolk</div>
              <div className="text-lg font-semibold text-[#F2EAD8]">
                {bagCountsByTeam.townsfolk}{' '}
                <span className="text-xs text-[#ABA293]">
                  / <span data-testid="target-townsfolk">{dist.townsfolk}</span>
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-[#0E0D12] p-3 border border-[#3AA7A3]/25">
              <div className="text-xs text-[#3AA7A3]">Outsiders</div>
              <div className="text-lg font-semibold text-[#F2EAD8]">
                {bagCountsByTeam.outsider}{' '}
                <span className="text-xs text-[#ABA293]">
                  / <span data-testid="target-outsider">{dist.outsider}</span>
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-[#0E0D12] p-3 border border-[#D94848]/25">
              <div className="text-xs text-[#D94848]">Minions</div>
              <div className="text-lg font-semibold text-[#F2EAD8]">
                {bagCountsByTeam.minion}{' '}
                <span className="text-xs text-[#ABA293]">
                  / <span data-testid="target-minion">{dist.minion}</span>
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-[#0E0D12] p-3 border border-[#E02847]/25">
              <div className="text-xs text-[#E02847]">Demons</div>
              <div className="text-lg font-semibold text-[#F2EAD8]">
                {bagCountsByTeam.demon}{' '}
                <span className="text-xs text-[#ABA293]">
                  / <span data-testid="target-demon">{dist.demon}</span>
                </span>
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#0E0D12] p-3 border border-[#C8A253]/30 flex flex-col justify-between gap-1.5">
              <div>
                <div className="text-xs text-[#C8A253]">Bag total</div>
                <div
                  data-testid="bag-total"
                  className={[
                    'text-lg font-bold',
                    bagTotal === state.playerCount ? 'text-[#2E9E6B]' : 'text-[#C8A253]',
                  ].join(' ')}
                >
                  {bagTotal} / {state.playerCount}
                </div>
              </div>
              {bagTotal !== state.playerCount && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'AUTO_BUILD_BAG' })}
                  className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-[#C8A253]/20 border border-[#C8A253]/50 text-[#C8A253] hover:bg-[#C8A253]/30 transition-colors text-left"
                >
                  Re-balance for {state.playerCount} players
                </button>
              )}
            </div>
          </div>

          {teensy && (
            <div className="rounded-xl bg-[#221F2D] border border-[#C8A253]/35 px-4 py-2.5 text-sm text-[#F2EAD8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#C8A253] shrink-0 mt-0.5" />
                <span>
                  <strong>5–6 player core rule (all editions):</strong> Minions and Demon do not learn each other and Demon gets no bluffs unless Toymaker is active.
                </span>
              </div>
              <button
                type="button"
                onClick={() => dispatch({ type: 'TOGGLE_FABLED', id: 'toymaker' })}
                className={[
                  'shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
                  hasToymaker
                    ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#F2EAD8]'
                    : 'bg-[#0E0D12] border-[#C8A253]/40 text-[#C8A253] hover:bg-[#181620]',
                ].join(' ')}
              >
                {hasToymaker ? 'Toymaker Active ✓' : 'Add Toymaker'}
              </button>
            </div>
          )}

          {hasTor && (
            <div className="rounded-xl bg-[#16231D] border border-[#2E9E6B]/45 px-4 py-2.5 text-sm text-[#F2EAD8] flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#2E9E6B] shrink-0 mt-0.5" />
              <span>
                <strong>Tor Loric active:</strong> Do not pass the bag around. Players do not learn their character or alignment until death — use <strong>Assign Roles Blind &amp; Open Grimoire (Tor)</strong> below.
              </span>
            </div>
          )}

          {mutualConflicts.length > 0 && (
            <div role="alert" className="rounded-xl bg-[#2A1118] border border-[#E02847]/60 px-4 py-3 space-y-1">
              <div className="text-xs font-semibold text-[#E02847] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Mutual-exclusion jinx conflict in bag</span>
              </div>
              <ul className="text-xs text-[#F2EAD8]/90 space-y-1">
                {mutualConflicts.map((j) => (
                  <li key={`${j.id1}_${j.id2}`}>
                    <strong>
                      {resolveCharacter(j.id1, customChars)?.name ?? j.id1} +{' '}
                      {resolveCharacter(j.id2, customChars)?.name ?? j.id2}:
                    </strong>{' '}
                    {j.rule}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {setupAdjustments.length > 0 && (
            <div className="rounded-xl bg-[#1E1718] border border-[#D94848]/35 px-4 py-3 space-y-1">
              <div className="text-xs font-semibold text-[#C8A253] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Active setup modifiers in bag</span>
              </div>
              <ul className="text-xs text-[#F2EAD8]/90 space-y-1">
                {setupAdjustments.map((adj) => (
                  <li key={adj.sourceId}>
                    <strong>{adj.sourceName}:</strong> {adj.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Secret Substitutions (Drunk / Lunatic) */}
        {(hasDrunk || hasLunatic) && (
          <section className="rounded-2xl border border-[#C8A253]/35 bg-[#181620] p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#C8A253]">
              Secret token substitutions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {hasDrunk && (
                <label className="space-y-1.5 block">
                  <span className="text-sm font-medium text-[#F2EAD8]">
                    Drunk believes they are (not-in-play Townsfolk):
                  </span>
                  <select
                    value={state.substitutions.drunkPerceivedId ?? ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_SUBSTITUTION',
                        kind: 'drunk',
                        perceivedId: e.target.value || undefined,
                      })
                    }
                    className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 px-3 py-2.5 text-sm text-[#F2EAD8]"
                  >
                    <option value="">Auto-pick unused Townsfolk</option>
                    {unusedTownsfolk.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {hasLunatic && (
                <label className="space-y-1.5 block">
                  <span className="text-sm font-medium text-[#F2EAD8]">
                    Lunatic believes they are (Demon token):
                  </span>
                  <select
                    value={state.substitutions.lunaticPerceivedId ?? ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_SUBSTITUTION',
                        kind: 'lunatic',
                        perceivedId: e.target.value || undefined,
                      })
                    }
                    className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 px-3 py-2.5 text-sm text-[#F2EAD8]"
                  >
                    <option value="">Auto-pick Demon</option>
                    {scriptDemons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </section>
        )}

        {/* Collapsible Seating Names & GM PIN */}
        <section className="rounded-2xl border border-[#C8A253]/20 bg-[#181620] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSeatNames((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#221F2D] transition-colors duration-150"
          >
            <span className="font-display text-base font-semibold text-[#F2EAD8]">
              Seating order names and optional GM PIN
            </span>
            {showSeatNames ? (
              <ChevronUp className="w-4 h-4 text-[#ABA293]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#ABA293]" />
            )}
          </button>
          {showSeatNames && (
            <div className="p-5 pt-2 border-t border-[#C8A253]/15 space-y-4">
              {/* Saved Player Rosters & Shuffle */}
              <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C8A253]">
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Saved Player Rosters</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SHUFFLE_SEAT_NAMES' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#181620] border border-[#C8A253]/35 text-xs font-medium text-[#F2EAD8] hover:border-[#C8A253]"
                  >
                    <Shuffle className="w-3 h-3 text-[#C8A253]" />
                    <span>Shuffle Seating</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={rosterName}
                    onChange={(e) => setRosterName(e.target.value)}
                    placeholder="Roster name (e.g., Friday Group)"
                    aria-label="Roster name"
                    className="flex-1 min-w-[160px] rounded-lg bg-[#181620] border border-[#C8A253]/25 px-3 py-1.5 text-xs text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
                  />
                  <button
                    type="button"
                    disabled={!rosterName.trim()}
                    onClick={() => {
                      const currentNames = Array.from(
                        { length: state.playerCount },
                        (_, idx) => state.seatNames[idx]?.trim() || `Player ${idx + 1}`
                      );
                      saveRoster(rosterName, currentNames);
                      setRosterName('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-semibold disabled:opacity-40 hover:bg-[#d8b464]"
                  >
                    Save Roster
                  </button>
                </div>

                {savedRosters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {savedRosters.map((r) => (
                      <div
                        key={r.id}
                        className="inline-flex items-center rounded-lg bg-[#181620] border border-[#C8A253]/30 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => dispatch({ type: 'APPLY_ROSTER', names: r.names })}
                          className="px-2.5 py-1 text-xs font-medium text-[#F2EAD8] hover:bg-[#221F2D]"
                          title={`Load ${r.names.join(', ')}`}
                        >
                          {r.name} ({r.names.length})
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete roster ${r.name}`}
                          onClick={() => deleteRoster(r.id)}
                          className="px-1.5 py-1 text-[#ABA293] hover:text-[#E02847] border-l border-[#C8A253]/20"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {Array.from({ length: state.playerCount }, (_, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs text-[#ABA293] w-7 tabular-nums">#{idx + 1}</span>
                    <input
                      type="text"
                      value={state.seatNames[idx] ?? ''}
                      onChange={(e) =>
                        dispatch({ type: 'SET_SEAT_NAME', index: idx, name: e.target.value })
                      }
                      placeholder={`Player ${idx + 1}`}
                      className="flex-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-sm text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
                    />
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#C8A253]/15 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 text-sm text-[#F2EAD8]">
                  <Lock className="w-4 h-4 text-[#C8A253]" />
                  <span>Optional 4-digit GM Unlock PIN:</span>
                </div>
                <div className="space-y-1">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={state.gmPin}
                    onChange={(e) => dispatch({ type: 'SET_GM_PIN', pin: e.target.value })}
                    placeholder="Leave blank for Hold-to-Unlock"
                    className="sm:w-64 rounded-lg bg-[#0E0D12] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8] tabular-nums focus:outline-none focus:border-[#C8A253]"
                  />
                  {state.gmPin.length > 0 && state.gmPin.length < 4 && (
                    <p className="text-xs text-[#C8A253]">
                      Enter all 4 digits to enable PIN lock ({state.gmPin.length}/4 entered — currently using Hold-to-Unlock).
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Fabled & Loric Modifiers */}
        <section className="rounded-2xl border border-[#C8A253]/20 bg-[#181620] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowModifiers((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#221F2D] transition-colors duration-150"
          >
            <span className="font-display text-base font-semibold text-[#F2EAD8]">
              Fabled and Loric modifiers ({state.activeFabledIds.length + state.activeLoricIds.length} active)
            </span>
            {showModifiers ? (
              <ChevronUp className="w-4 h-4 text-[#ABA293]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#ABA293]" />
            )}
          </button>
          {showModifiers && (
            <div className="p-5 pt-3 border-t border-[#C8A253]/15 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] mb-2">Fabled</h3>
                <div className="flex flex-wrap gap-2">
                  {FABLED_CHARACTERS.map((f) => {
                    const active = state.activeFabledIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => dispatch({ type: 'TOGGLE_FABLED', id: f.id })}
                        title={f.ability}
                        className={[
                          'px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150',
                          active
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F2EAD8]'
                            : 'bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293] hover:text-[#F2EAD8]',
                        ].join(' ')}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[#2E9E6B] mb-2">Loric</h3>
                <div className="flex flex-wrap gap-2">
                  {LORIC_CHARACTERS.map((l) => {
                    const active = state.activeLoricIds.includes(l.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => dispatch({ type: 'TOGGLE_LORIC', id: l.id })}
                        title={l.ability}
                        className={[
                          'px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150',
                          active
                            ? 'bg-[#2E9E6B]/20 border-[#2E9E6B] text-[#F2EAD8]'
                            : 'bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293] hover:text-[#F2EAD8]',
                        ].join(' ')}
                      >
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Role Bag Multiset Picker */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#F2EAD8]">
              Session role bag
            </h2>
            {scriptCharacters.length > 26 && (
              <div className="relative sm:w-72">
                <Search className="w-4 h-4 text-[#ABA293] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Search pool..."
                  className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 pl-9 pr-3 py-2 text-sm text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
                />
              </div>
            )}
          </div>

          <div className="space-y-5">
            {CORE_TEAMS.map((team) => {
              const list = filteredByTeam(team);
              if (list.length === 0) return null;
              return (
                <div key={team} className="space-y-2.5">
                  <h3
                    className="font-display text-base font-semibold flex items-center justify-between"
                    style={{ color: TEAM_COLORS[team] }}
                  >
                    <span>{TEAM_LABELS[team]}</span>
                    <span className="text-xs text-[#ABA293] tabular-nums">
                      {bagCountsByTeam[team as keyof typeof bagCountsByTeam]} in bag
                    </span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {list.map((ch) => {
                      const isLilMonsta = ch.id === 'lilmonsta';
                      const count = isLilMonsta ? (state.hasLilMonsta ? 1 : 0) : (bagMap.get(ch.id) ?? 0);
                      const inBag = count > 0;
                      return (
                        <div
                          key={ch.id}
                          className={[
                            'rounded-xl border p-3 flex items-start gap-3 transition-colors duration-150',
                            inBag
                              ? 'bg-[#1F1C2A] border-[#C8A253]/55'
                              : 'bg-[#14121B] border-[#C8A253]/15',
                          ].join(' ')}
                        >
                          <CharacterSigil
                            characterId={ch.id}
                            team={ch.team}
                            className="w-8 h-8 shrink-0 mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-[#F2EAD8]">
                                {ch.name}
                              </span>
                              {ch.setup && (
                                <span className="text-[11px] text-[#C8A253]">Setup</span>
                              )}
                              {isLilMonsta && (
                                <span className="text-[11px] text-[#E02847]">Babysitter (0 in bag)</span>
                              )}
                            </div>
                            <p className="text-xs text-[#ABA293] leading-relaxed mt-0.5">
                              {ch.ability}
                            </p>
                          </div>
                          {isLilMonsta ? (
                            <button
                              type="button"
                              aria-label={state.hasLilMonsta ? `Remove ${ch.name}` : `Add ${ch.name}`}
                              onClick={() =>
                                dispatch({
                                  type: 'SET_BAG_COUNT',
                                  characterId: 'lilmonsta',
                                  count: state.hasLilMonsta ? 0 : 1,
                                })
                              }
                              className={[
                                'px-2.5 py-1.5 rounded-lg text-xs font-semibold border shrink-0 transition-colors',
                                state.hasLilMonsta
                                  ? 'bg-[#E02847]/20 border-[#E02847] text-[#F2EAD8]'
                                  : 'bg-[#0E0D12] border-[#C8A253]/25 text-[#ABA293] hover:text-[#F2EAD8]',
                              ].join(' ')}
                            >
                              {state.hasLilMonsta ? 'Active ✓' : 'Enable'}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Remove ${ch.name}`}
                                disabled={count === 0}
                                onClick={() =>
                                  dispatch({
                                    type: 'SET_BAG_COUNT',
                                    characterId: ch.id,
                                    count: count - 1,
                                  })
                                }
                                className="w-8 h-8 rounded-lg bg-[#0E0D12] border border-[#C8A253]/25 flex items-center justify-center text-[#F2EAD8] disabled:opacity-30 hover:border-[#C8A253]"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-sm font-semibold tabular-nums text-[#F2EAD8]">
                                {count}
                              </span>
                              <button
                                type="button"
                                aria-label={`Add ${ch.name}`}
                                onClick={() =>
                                  dispatch({
                                    type: 'SET_BAG_COUNT',
                                    characterId: ch.id,
                                    count: count + 1,
                                  })
                                }
                                className="w-8 h-8 rounded-lg bg-[#0E0D12] border border-[#C8A253]/25 flex items-center justify-center text-[#F2EAD8] hover:border-[#C8A253]"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Demon Bluffs Picker */}
        <section className="rounded-2xl border border-[#C8A253]/20 bg-[#181620] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F2EAD8]">
                Demon bluffs (not in play)
              </h2>
              <p className="text-xs text-[#ABA293]">
                Pick up to 3 good roles to show the Demon on Night 1 ({state.demonBluffs.length}/3 selected).
              </p>
            </div>
          </div>
          {/* Always render currently selected bluffs so none are hidden on large Mix pools */}
          {state.demonBluffs.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-2 border-b border-[#C8A253]/15">
              {state.demonBluffs.map((id) => {
                const ch = resolveCharacter(id, customChars);
                const inPlay = (bagMap.get(id) ?? 0) > 0 || id === state.substitutions.drunkPerceivedId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleBluff(id)}
                    className="px-3 py-1.5 rounded-lg text-xs border bg-[#4B8BF5]/25 border-[#4B8BF5] text-[#F2EAD8] font-semibold transition-colors duration-150"
                  >
                    {ch?.name ?? id} {inPlay ? '(in play!)' : '✕'}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
            {bluffCandidates
              .filter((c) => !state.demonBluffs.includes(c.id))
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleBluff(c.id)}
                  className="px-3 py-1.5 rounded-lg text-xs border bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293] hover:text-[#F2EAD8] transition-colors duration-150"
                >
                  {c.name}
                </button>
              ))}
          </div>
        </section>
      </main>

      {/* Sticky Launch Bar */}
      <div className="fixed bottom-0 inset-x-0 z-20 border-t border-[#C8A253]/25 bg-[#0E0D12]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="text-xs text-[#ABA293] tabular-nums">
            {bagTotal === state.playerCount ? (
              <span className="text-[#2E9E6B] font-medium">
                Bag ready: {bagTotal} tokens for {state.playerCount} players
              </span>
            ) : (
              <span className="text-[#C8A253]">
                Bag has {bagTotal} tokens (target {state.playerCount}, GM override allowed)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {hasTor ? (
              <button
                type="button"
                disabled={bagTotal === 0}
                onClick={() => dispatch({ type: 'JUMP_TO_GRIMOIRE' })}
                className="flex-1 sm:flex-none px-5 py-3 rounded-xl bg-[#2E9E6B] text-[#0E0D12] text-sm font-bold disabled:opacity-40 hover:bg-[#37b67c] transition-colors duration-150"
              >
                Assign Roles Blind &amp; Open Grimoire (Tor)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={bagTotal === 0}
                  onClick={() => dispatch({ type: 'JUMP_TO_GRIMOIRE' })}
                  className="px-4 py-3 rounded-xl border border-[#C8A253]/35 text-sm font-medium text-[#F2EAD8] disabled:opacity-40 hover:bg-[#181620] transition-colors duration-150"
                >
                  Skip Draw → Grimoire
                </button>
                <button
                  type="button"
                  disabled={bagTotal === 0}
                  onClick={() => dispatch({ type: 'START_ROLE_DRAW' })}
                  className="flex-1 sm:flex-none px-5 py-3 rounded-xl bg-[#C8A253] text-[#0E0D12] text-sm font-bold disabled:opacity-40 hover:bg-[#d8b464] transition-colors duration-150"
                >
                  Start Pass-Around Role Draw
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
