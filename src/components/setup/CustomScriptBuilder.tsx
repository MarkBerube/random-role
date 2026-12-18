import { useEffect, useMemo, useState } from 'react';
import { Dices, Download, Save, Play, Search } from 'lucide-react';
import type { Edition, ScriptDefinition, Team } from '../../types/botc';
import { ALL_CHARACTERS, getActiveJinxes, resolveCharacter } from '../../data/catalog';
import { exportScriptJson, rollRandom25Script } from '../../engine/scriptIO';
import { useGame } from '../../state/GameContext';
import { ModalSheet } from '../ui/ModalSheet';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';

interface CustomScriptBuilderProps {
  open: boolean;
  initialScript?: ScriptDefinition;
  onClose: () => void;
}

const CORE_TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];
const EDITION_FILTERS: { id: 'all' | Edition; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tb', label: 'TB' },
  { id: 'bmr', label: 'BMR' },
  { id: 'snv', label: 'S&V' },
  { id: 'carousel', label: 'Carousel' },
];

export function CustomScriptBuilder({ open, initialScript, onClose }: CustomScriptBuilderProps) {
  const { dispatch, saveCustomScript } = useGame();
  const [name, setName] = useState('Custom Script');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<'all' | Team>('all');
  const [editionFilter, setEditionFilter] = useState<'all' | Edition>('all');

  useEffect(() => {
    if (!open) return;
    if (initialScript) {
      setName(initialScript.name);
      setSelectedIds([...initialScript.characterIds]);
    } else {
      setName('Custom Script');
      setSelectedIds([]);
    }
    setSearch('');
    setTeamFilter('all');
    setEditionFilter('all');
  }, [open, initialScript]);

  const playableChars = useMemo(() => {
    const base = ALL_CHARACTERS.filter((c) => CORE_TEAMS.includes(c.team));
    const extras = (initialScript?.customCharacters ?? []).filter(
      (c) => CORE_TEAMS.includes(c.team) && !base.some((b) => b.id === c.id)
    );
    return [...extras, ...base];
  }, [initialScript]);

  const filteredChars = useMemo(() => {
    const q = search.trim().toLowerCase();
    return playableChars.filter((c) => {
      if (teamFilter !== 'all' && c.team !== teamFilter) return false;
      if (editionFilter !== 'all' && c.edition !== editionFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.ability.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [playableChars, search, teamFilter, editionFilter]);

  const counts = useMemo(() => {
    const map = { townsfolk: 0, outsider: 0, minion: 0, demon: 0, traveller: 0 };
    const customChars = initialScript?.customCharacters ?? [];
    for (const id of selectedIds) {
      const ch = resolveCharacter(id, customChars);
      if (ch && ch.team in map) {
        map[ch.team as keyof typeof map] += 1;
      }
    }
    return map;
  }, [selectedIds, initialScript]);

  const activeJinxCount = useMemo(() => getActiveJinxes(selectedIds).length, [selectedIds]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const buildDefinition = (): ScriptDefinition => {
    const referencedIds = new Set([
      ...selectedIds,
      ...(initialScript?.fabledIds ?? []),
      ...(initialScript?.loricIds ?? []),
    ]);
    const keptCustom = initialScript?.customCharacters?.filter((c) => referencedIds.has(c.id));
    return {
      id: initialScript?.id ?? `custom_${Date.now()}`,
      name: name.trim() || 'Custom Script',
      description: `Custom script with ${selectedIds.length} roles.`,
      editionTag: 'Custom Script',
      characterIds: selectedIds,
      fabledIds: initialScript?.fabledIds,
      loricIds: initialScript?.loricIds,
      bootleggerRules: initialScript?.bootleggerRules,
      customCharacters: keptCustom && keptCustom.length > 0 ? keptCustom : undefined,
      isBuiltIn: false,
    };
  };

  const handleRoll25 = () => {
    const editions: Edition[] =
      editionFilter === 'all' ? ['tb', 'bmr', 'snv', 'carousel'] : [editionFilter];
    const rolled = rollRandom25Script(editions, name.trim() || 'Random 25-Role Mix');
    setSelectedIds(rolled.characterIds);
  };

  const handleExport = () => {
    const json = exportScriptJson(buildDefinition());
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name.trim() || 'custom-script').toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = (andPlay: boolean) => {
    if (selectedIds.length < 5) return;
    const def = buildDefinition();
    saveCustomScript(def);
    onClose();
    if (andPlay) {
      dispatch({ type: 'SELECT_SCRIPT', script: def });
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialScript ? 'Edit Custom Script' : 'Build Custom Script'}
      maxWidthClass="md:max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Script name"
            className="flex-1 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 px-3.5 py-2.5 text-sm text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
          />
          <button
            type="button"
            onClick={handleRoll25}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#C8A253]/40 bg-[#181620] text-sm font-medium text-[#C8A253] hover:bg-[#221F2D] transition-colors duration-150"
          >
            <Dices className="w-4 h-4" />
            <span>Roll 25-Role Script</span>
          </button>
        </div>

        {/* Selected counts summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#0E0D12] border border-[#C8A253]/18 rounded-xl px-3.5 py-2.5 tabular-nums">
          <div className="flex flex-wrap gap-3">
            <span style={{ color: TEAM_COLORS.townsfolk }}>Townsfolk: {counts.townsfolk}</span>
            <span style={{ color: TEAM_COLORS.outsider }}>Outsiders: {counts.outsider}</span>
            <span style={{ color: TEAM_COLORS.minion }}>Minions: {counts.minion}</span>
            <span style={{ color: TEAM_COLORS.demon }}>Demons: {counts.demon}</span>
            {counts.traveller > 0 && (
              <span style={{ color: TEAM_COLORS.traveller }}>Travellers: {counts.traveller}</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {activeJinxCount > 0 && (
              <span className="text-[#C8A253] font-medium">
                {activeJinxCount} Jinx{activeJinxCount === 1 ? '' : 'es'}
              </span>
            )}
            <span className="text-[#F2EAD8] font-semibold">Total: {selectedIds.length}</span>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#ABA293] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search characters or abilities..."
              className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 pl-9 pr-3 py-2 text-sm text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
            />
          </div>
          <select
            aria-label="Filter by team"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value as 'all' | Team)}
            className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-sm text-[#F2EAD8]"
          >
            <option value="all">All teams</option>
            {CORE_TEAMS.map((t) => (
              <option key={t} value={t}>
                {TEAM_LABELS[t]}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by edition"
            value={editionFilter}
            onChange={(e) => setEditionFilter(e.target.value as 'all' | Edition)}
            className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-sm text-[#F2EAD8]"
          >
            {EDITION_FILTERS.map((ef) => (
              <option key={ef.id} value={ef.id}>
                {ef.label}
              </option>
            ))}
          </select>
        </div>

        {/* Character list */}
        <div className="max-h-72 overflow-y-auto divide-y divide-[#C8A253]/12 rounded-xl border border-[#C8A253]/20 bg-[#0E0D12]">
          {filteredChars.map((ch) => {
            const selected = selectedIds.includes(ch.id);
            return (
              <label
                key={ch.id}
                className={[
                  'flex items-start gap-3 p-3 cursor-pointer transition-colors duration-150',
                  selected ? 'bg-[#221F2D]' : 'hover:bg-[#181620]',
                ].join(' ')}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleId(ch.id)}
                  className="mt-1 accent-[#C8A253] w-4 h-4 shrink-0"
                />
                <CharacterSigil characterId={ch.id} team={ch.team} className="w-7 h-7 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#F2EAD8]">{ch.name}</span>
                    <span className="text-xs" style={{ color: TEAM_COLORS[ch.team] }}>
                      {TEAM_LABELS[ch.team]}
                    </span>
                    <span className="text-xs text-[#ABA293] uppercase">{ch.edition}</span>
                  </div>
                  <p className="text-xs text-[#ABA293] leading-relaxed mt-0.5">{ch.ability}</p>
                </div>
              </label>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C8A253]/20">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm border border-[#C8A253]/30 text-[#F2EAD8] disabled:opacity-40 hover:bg-[#221F2D] transition-colors duration-150"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedIds.length < 5}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm border border-[#C8A253]/40 text-[#F2EAD8] disabled:opacity-40 hover:bg-[#221F2D] transition-colors duration-150"
            >
              <Save className="w-4 h-4" />
              <span>Save</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.length < 5}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[#C8A253] text-[#0E0D12] disabled:opacity-40 hover:bg-[#d8b464] transition-colors duration-150"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Save and Setup</span>
            </button>
          </div>
        </div>
      </div>
    </ModalSheet>
  );
}
