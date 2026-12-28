import { useMemo, useState } from 'react';
import { Lock, Search, AlertTriangle, QrCode, ExternalLink } from 'lucide-react';
import type { Character, ScriptDefinition, Team } from '../../types/botc';
import { normalizeCharacterId } from '../../types/botc';
import { getActiveJinxes, resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';
import { ShareScriptModal } from './ShareScriptModal';

const TEAMS_ORDER: Team[] = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller'];

export interface SharedScriptOverride {
  script: ScriptDefinition;
  fabledIds: string[];
  loricIds: string[];
  onExitShared: () => void;
}

interface PlayerScriptSheetProps {
  sharedScriptOverride?: SharedScriptOverride;
}

export function PlayerScriptSheet({ sharedScriptOverride }: PlayerScriptSheetProps = {}) {
  const { state, dispatch } = useGame();
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<'all' | Team>('all');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const isSharedView = Boolean(sharedScriptOverride);
  const script = sharedScriptOverride?.script ?? state.activeScript;
  const fabledIds = sharedScriptOverride?.fabledIds ?? state.activeFabledIds;
  const loricIds = sharedScriptOverride?.loricIds ?? state.activeLoricIds;
  const customChars = script?.customCharacters ?? [];
  const isLargePool = (script?.characterIds.length ?? 0) > 30;
  // Never filter jinxes by secret in-play seats — collapse large pools behind a toggle instead
  const [showJinxes, setShowJinxes] = useState(!isLargePool);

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

  // Public seated Travellers (Traveller characters are public; their alignment is SECRET and omitted; never shown in shared companion links)
  const seatedTravellers = useMemo(() => {
    if (isSharedView) return [];
    return state.seats
      .filter((s) => s.isTraveller)
      .map((s) => ({
        seatIndex: s.index,
        seatName: s.name,
        isDead: s.isDead,
        character: resolveCharacter(s.characterId, customChars),
      }))
      .filter((t) => Boolean(t.character));
  }, [isSharedView, state.seats, customChars]);

  // Strictly scoped to public script characterIds (ZERO secret seat spoilers!)
  const activeJinxes = useMemo(
    () => getActiveJinxes(script?.characterIds ?? []),
    [script]
  );

  const hasHermitOnScript = Boolean(
    script?.characterIds.some((id) => normalizeCharacterId(id) === 'hermit')
  );

  const activeModifiers = useMemo(() => {
    return [...fabledIds, ...loricIds]
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is Character => Boolean(c));
  }, [fabledIds, loricIds, customChars]);

  if (!script) return null;

  return (
    <div className="min-h-dvh bg-[#0E0D12] text-[#F2EAD8] pb-12">
      <header className="sticky top-0 z-20 border-b border-[#C8A253]/25 bg-[#0E0D12]/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#F2EAD8] truncate">
              {script.name}
            </h1>
            <p className="text-xs text-[#ABA293] truncate">
              {isSharedView
                ? 'Shared player reference sheet (spoiler-free)'
                : 'Public player reference sheet (spoiler-free)'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              aria-label="Share script QR code"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/35 text-xs sm:text-sm font-semibold text-[#F2EAD8] hover:border-[#C8A253]"
            >
              <QrCode className="w-4 h-4 text-[#C8A253]" />
              <span className="hidden sm:inline">Share QR</span>
            </button>
            {isSharedView ? (
              <button
                type="button"
                onClick={sharedScriptOverride!.onExitShared}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/45 text-xs sm:text-sm font-semibold text-[#C8A253] hover:border-[#C8A253]"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open App</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setUnlockModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#181620] border border-[#C8A253]/45 text-xs sm:text-sm font-semibold text-[#C8A253] hover:border-[#C8A253]"
              >
                <Lock className="w-4 h-4" />
                <span>Return to Grimoire</span>
              </button>
            )}
          </div>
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
            {TEAMS_ORDER.filter((t) => characters.some((c) => c.team === t)).map((t) => (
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

        {/* Bootlegger custom rules from script _meta */}
        {script.bootleggerRules && script.bootleggerRules.length > 0 && (
          <section className="rounded-2xl border border-[#2E9E6B]/35 bg-[#16231D] p-4 space-y-2">
            <h2 className="font-display text-base font-semibold text-[#2E9E6B]">
              Bootlegger script rules
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-sm text-[#F2EAD8]/90">
              {script.bootleggerRules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Publicly Seated Travellers (alignment is NEVER shown) */}
        {seatedTravellers.length > 0 && (
          <section className="rounded-2xl border border-[#9B6BFF]/35 bg-[#181620] p-4 space-y-2.5">
            <h2 className="font-display text-base font-semibold text-[#9B6BFF]">
              Seated Travellers (Public)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {seatedTravellers.map((t) => (
                <div
                  key={t.seatIndex}
                  className="rounded-xl bg-[#0E0D12] border border-[#9B6BFF]/25 p-3 flex items-start gap-3"
                >
                  <CharacterSigil
                    characterId={t.character!.id}
                    team="traveller"
                    className="w-8 h-8 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#F2EAD8]">
                      {t.character!.name}{' '}
                      <span className="text-xs font-normal text-[#ABA293]">
                        (#{t.seatIndex + 1} {t.seatName}
                        {t.isDead ? ' · Dead' : ''})
                      </span>
                    </div>
                    <p className="text-xs text-[#ABA293] leading-relaxed mt-0.5">
                      {t.character!.ability}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Characters grouped by team in Standard Amy Order (SAO) */}
        {TEAMS_ORDER.map((team) => {
          const list = sortCharactersSAO(filtered.filter((c) => c.team === team));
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

        {/* Public Script Jinxes (NEVER filtered to secret in-play roles) */}
        <section className="rounded-2xl border border-[#C8A253]/25 bg-[#181620] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#C8A253] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Script Jinxes ({activeJinxes.length})</span>
            </h2>
            {isLargePool && activeJinxes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowJinxes((v) => !v)}
                className="text-xs text-[#C8A253] underline"
              >
                {showJinxes ? 'Hide pool jinxes' : `Show all ${activeJinxes.length} pool jinxes`}
              </button>
            )}
          </div>

          {hasHermitOnScript && (
            <p className="text-xs text-[#3AA7A3] bg-[#0E0D12] border border-[#3AA7A3]/35 rounded-lg px-3 py-2">
              <strong>Hermit rule:</strong> Hermit inherits all Outsider abilities and Outsider jinxes on this script.
            </p>
          )}

          {activeJinxes.length === 0 ? (
            <p className="text-xs text-[#ABA293]">No official jinxes on this script.</p>
          ) : !showJinxes ? (
            <p className="text-xs text-[#ABA293]">
              Collapsed on large edition pools ({activeJinxes.length} possible script jinxes). Tap above to expand without revealing in-play roles.
            </p>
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

      {!isSharedView && (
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
      )}

      <ShareScriptModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        script={script}
        fabledIds={fabledIds}
        loricIds={loricIds}
      />
    </div>
  );
}
