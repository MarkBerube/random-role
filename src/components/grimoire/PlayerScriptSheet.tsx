import { useMemo, useState } from 'react';
import { Lock, Search, AlertTriangle } from 'lucide-react';
import type { Character, Team } from '../../types/botc';
import { getActiveJinxes, resolveCharacter } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';

const TEAMS_ORDER: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

export function PlayerScriptSheet() {
  const { state, dispatch } = useGame();
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<'all' | Team>('all');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);

  const script = state.activeScript;
  const customChars = script?.customCharacters ?? [];
  const isLargePool = (script?.characterIds.length ?? 0) > 30;
  const [scopeJinxesToInPlay, setScopeJinxesToInPlay] = useState(isLargePool);

  const characters = useMemo(() => {
    if (!script) return [] as Character[];
    return script.characterIds
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is Character => Boolean(c));
  }, [script, customChars]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((c) => {
      if (teamFilter !== 'all' && c.team !== teamFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.ability.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [characters, search, teamFilter]);

  const jinxSourceIds = useMemo(() => {
    if (scopeJinxesToInPlay) {
      return state.seats.map((s) => s.characterId);
    }
    return script?.characterIds ?? [];
  }, [scopeJinxesToInPlay, state.seats, script]);

  const activeJinxes = useMemo(() => getActiveJinxes(jinxSourceIds), [jinxSourceIds]);

  const activeModifiers = useMemo(() => {
    return [...state.activeFabledIds, ...state.activeLoricIds]
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is Character => Boolean(c));
  }, [state.activeFabledIds, state.activeLoricIds, customChars]);

  if (!script) return null;

  return (
    <div className="min-h-dvh bg-[#0E0D12] text-[#F2EAD8] pb-12">
      <header className="sticky top-0 z-20 border-b border-[#C8A253]/25 bg-[#0E0D12]/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#F2EAD8] truncate">
              {script.name}
            </h1>
            <p className="text-xs text-[#ABA293]">Public player reference sheet (spoiler-free)</p>
          </div>
          <button
            type="button"
            onClick={() => setUnlockModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/45 text-xs sm:text-sm font-semibold text-[#C8A253] hover:border-[#C8A253] shrink-0"
          >
            <Lock className="w-4 h-4" />
            <span>Return to Grimoire</span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Search & Team filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#ABA293] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search script characters..."
              className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 pl-9 pr-3 py-2.5 text-sm text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
            />
          </div>
          <select
            aria-label="Filter team"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value as 'all' | Team)}
            className="rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2.5 text-sm text-[#F2EAD8]"
          >
            <option value="all">All teams ({characters.length})</option>
            {TEAMS_ORDER.map((t) => (
              <option key={t} value={t}>
                {TEAM_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        {/* Active Fabled / Loric */}
        {activeModifiers.length > 0 && (
          <section className="rounded-2xl border border-[#D4AF37]/35 bg-[#181620] p-4 space-y-2">
            <h2 className="font-display text-base font-semibold text-[#D4AF37]">
              Active Fabled and Loric rules
            </h2>
            <ul className="space-y-2">
              {activeModifiers.map((m) => (
                <li key={m.id} className="text-sm">
                  <strong style={{ color: TEAM_COLORS[m.team] }}>{m.name}:</strong>{' '}
                  <span className="text-[#ABA293]">{m.ability}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Characters grouped by team */}
        {TEAMS_ORDER.map((team) => {
          const list = filtered.filter((c) => c.team === team);
          if (list.length === 0) return null;
          return (
            <section key={team} className="space-y-3">
              <h2
                className="font-display text-lg font-bold border-b border-[#C8A253]/15 pb-1.5"
                style={{ color: TEAM_COLORS[team] }}
              >
                {TEAM_LABELS[team]}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {list.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#181620] border border-[#C8A253]/18 p-3.5 flex items-start gap-3"
                  >
                    <CharacterSigil characterId={c.id} team={c.team} className="w-9 h-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#F2EAD8]">{c.name}</div>
                      <p className="text-xs text-[#ABA293] leading-relaxed mt-0.5">{c.ability}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* Active Jinxes */}
        <section className="rounded-2xl border border-[#C8A253]/25 bg-[#181620] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#C8A253] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Jinxes ({activeJinxes.length})</span>
            </h2>
            {isLargePool && (
              <button
                type="button"
                onClick={() => setScopeJinxesToInPlay((v) => !v)}
                className="text-xs text-[#C8A253] underline"
              >
                {scopeJinxesToInPlay
                  ? 'Showing jinxes for in-play roles (show all pool)'
                  : 'Showing all pool jinxes (scope to in-play)'}
              </button>
            )}
          </div>

          {activeJinxes.length === 0 ? (
            <p className="text-xs text-[#ABA293]">No active jinxes for this scope.</p>
          ) : (
            <ul className="space-y-2 text-xs text-[#F2EAD8]/90">
              {activeJinxes.map((j) => {
                const c1 = resolveCharacter(j.id1, customChars)?.name ?? j.id1;
                const c2 = resolveCharacter(j.id2, customChars)?.name ?? j.id2;
                return (
                  <li key={`${j.id1}_${j.id2}`}>
                    <strong className="text-[#C8A253]">
                      {c1} + {c2}:
                    </strong>{' '}
                    {j.rule}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      <ModalSheet
        open={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Storyteller Verification"
      >
        <div className="py-4 text-center space-y-4">
          <p className="text-sm text-[#ABA293]">
            Hand the device back to the Storyteller before unlocking the Grimoire.
          </p>
          <HoldToUnlockButton
            pin={state.gmPin}
            label="Hold to Return to Grimoire"
            onUnlock={() => {
              setUnlockModalOpen(false);
              dispatch({ type: 'UNLOCK_GRIMOIRE' });
            }}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
