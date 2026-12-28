import { useState } from 'react';
import {
  BookOpen,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Layers,
  ChevronRight,
  ScrollText,
  History,
  Archive,
} from 'lucide-react';
import type { Edition, ScriptDefinition } from '../../types/botc';
import { CURATED_SCRIPTS, resolveCharacter } from '../../data/catalog';
import { parseScriptJson } from '../../engine/scriptIO';
import { useGame } from '../../state/GameContext';
import { CustomScriptBuilder } from './CustomScriptBuilder';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';
import { ChangelogModal } from '../ui/ChangelogModal';
import { GameHistoryModal } from '../grimoire/GameHistoryModal';

const EDITION_OPTIONS: { id: Edition; label: string; detail: string }[] = [
  { id: 'tb', label: 'Trouble Brewing', detail: '22 core roles' },
  { id: 'bmr', label: 'Bad Moon Rising', detail: '25 core roles' },
  { id: 'snv', label: 'Sects & Violets', detail: '25 core roles' },
  { id: 'carousel', label: 'The Carousel (Experimental)', detail: '66 expansion roles' },
];

export function HomeScreen() {
  const { state, dispatch, savedScripts, saveCustomScript, deleteCustomScript, gameHistory } = useGame();
  const [selectedMix, setSelectedMix] = useState<Edition[]>(['tb', 'bmr', 'snv', 'carousel']);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingScript, setEditingScript] = useState<ScriptDefinition | undefined>(undefined);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [importWarning, setImportWarning] = useState('');
  const [resumeUnlockOpen, setResumeUnlockOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const baseScripts = CURATED_SCRIPTS.filter((s) => ['tb', 'bmr', 'snv'].includes(s.id));
  const expansionScripts = CURATED_SCRIPTS.filter((s) => !['tb', 'bmr', 'snv'].includes(s.id));
  const hasResumeSession = state.seats.length > 0 && state.activeScript !== null;

  const toggleMixEdition = (ed: Edition) => {
    setSelectedMix((prev) =>
      prev.includes(ed) ? (prev.length > 1 ? prev.filter((x) => x !== ed) : prev) : [...prev, ed]
    );
  };

  const handleImportSubmit = () => {
    setImportError('');
    setImportWarning('');
    try {
      const { script, unknownIds } = parseScriptJson(importText);
      const playableCount = script.characterIds.filter((id) => {
        const ch = resolveCharacter(id, script.customCharacters ?? []);
        return ch && ch.team !== 'traveller';
      }).length;
      if (playableCount === 0) {
        setImportError(
          script.characterIds.length > 0
            ? 'Script must include at least one non-Traveller playable role.'
            : 'No recognized characters found in JSON.'
        );
        return;
      }
      saveCustomScript(script);
      if (unknownIds.length > 0) {
        setImportWarning(`Imported with ${unknownIds.length} unknown ID(s) skipped: ${unknownIds.slice(0, 6).join(', ')}`);
      }
      setImportOpen(false);
      setImportText('');
      setImportError('');
      dispatch({ type: 'SELECT_SCRIPT', script });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse JSON.');
    }
  };

  return (
    <div className="min-h-dvh bg-[#0E0D12] text-[#F2EAD8]">
      <header className="sticky top-0 z-20 border-b border-[#C8A253]/20 bg-[#0E0D12]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/icon.svg" alt="" className="w-8 h-8 shrink-0" />
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F2EAD8] truncate">
              Clocktower Grimoire
            </h1>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Past Game History"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-sm text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
            >
              <Archive className="w-4 h-4" />
              <span className="hidden sm:inline">
                History{gameHistory.length > 0 ? ` (${gameHistory.length})` : ''}
              </span>
            </button>
            <button
              type="button"
              aria-label="Changelog"
              onClick={() => setChangelogOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-sm text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">Changelog</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportError('');
                setImportWarning('');
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">Import JSON</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingScript(undefined);
                setBuilderOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464] transition-colors duration-150"
            >
              <Plus className="w-4 h-4" />
              <span>Custom Script</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Resume Active Session */}
        {hasResumeSession && (
          <section className="rounded-2xl border border-[#C8A253]/45 bg-[#181620] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-[#C8A253]">
                Resume active session
              </h2>
              <p className="text-sm text-[#ABA293]">
                {state.activeScript?.name} ({state.seats.length} seated, {state.dayPhase === 'night' ? 'Night' : 'Day'} {state.dayNumber})
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (state.gmPin.length === 4) {
                  setResumeUnlockOpen(true);
                } else {
                  dispatch({ type: 'UNLOCK_GRIMOIRE' });
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C8A253] text-[#0E0D12] font-semibold text-sm hover:bg-[#d8b464] transition-colors duration-150"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Open Grimoire</span>
            </button>
          </section>
        )}

        {/* Base Game Editions */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F2EAD8]">
              Base game editions
            </h2>
            <span className="text-sm text-[#ABA293]">Core Pandemonium scripts</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {baseScripts.map((script) => (
              <button
                key={script.id}
                type="button"
                onClick={() => dispatch({ type: 'SELECT_SCRIPT', script })}
                className="group text-left rounded-2xl border border-[#C8A253]/22 bg-[#181620] p-5 hover:border-[#C8A253]/60 hover:bg-[#1E1B28] transition-colors duration-150 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-[#F2EAD8] group-hover:text-[#C8A253] transition-colors duration-150">
                      {script.name}
                    </h3>
                    <ChevronRight className="w-4 h-4 text-[#ABA293] group-hover:text-[#C8A253] shrink-0" />
                  </div>
                  <p className="text-sm text-[#ABA293] leading-relaxed">
                    {script.description}
                  </p>
                </div>
                <div className="text-xs text-[#C8A253] tabular-nums">
                  {script.characterIds.length} characters + 5 Travellers
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Mix Base + Expansions Pool */}
        <section className="rounded-2xl border border-[#C8A253]/25 bg-[#181620] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#F2EAD8] flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#C8A253]" />
                <span>Combine editions and expansions</span>
              </h2>
              <p className="text-sm text-[#ABA293]">
                Select any combination of base editions and The Carousel expansion pool to deal from.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SELECT_EDITION_MIX', editions: selectedMix })}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C8A253] text-[#0E0D12] font-semibold text-sm hover:bg-[#d8b464] transition-colors duration-150 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>Play selected pool</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {EDITION_OPTIONS.map((opt) => {
              const checked = selectedMix.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={[
                    'flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors duration-150',
                    checked
                      ? 'border-[#C8A253] bg-[#221F2D]'
                      : 'border-[#C8A253]/18 bg-[#14121B] hover:border-[#C8A253]/40',
                  ].join(' ')}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMixEdition(opt.id)}
                    className="mt-1 accent-[#C8A253] w-4 h-4"
                  />
                  <div>
                    <div className="text-sm font-semibold text-[#F2EAD8]">{opt.label}</div>
                    <div className="text-xs text-[#ABA293]">{opt.detail}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Curated Carousel & Teensyville Scripts */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F2EAD8]">
              Carousel expansion and Teensyville scripts
            </h2>
            <span className="text-sm text-[#ABA293]">Ready-to-run curated scripts</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {expansionScripts.map((script) => (
              <button
                key={script.id}
                type="button"
                onClick={() => dispatch({ type: 'SELECT_SCRIPT', script })}
                className="group text-left rounded-2xl border border-[#C8A253]/20 bg-[#181620] p-4 hover:border-[#C8A253]/55 hover:bg-[#1E1B28] transition-colors duration-150 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#F2EAD8] group-hover:text-[#C8A253] transition-colors duration-150">
                      {script.name}
                    </h3>
                    <span className="text-xs text-[#ABA293]">{script.editionTag}</span>
                  </div>
                  <p className="text-sm text-[#ABA293] leading-relaxed">
                    {script.description}
                  </p>
                </div>
                <div className="text-xs text-[#C8A253] tabular-nums">
                  {script.characterIds.length} roles
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Saved Custom Scripts Library */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F2EAD8] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#C8A253]" />
              <span>Saved custom scripts</span>
            </h2>
            <span className="text-sm text-[#ABA293] tabular-nums">
              {savedScripts.length} saved locally
            </span>
          </div>

          {savedScripts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#C8A253]/25 bg-[#14121B] p-6 text-center space-y-2">
              <ScrollText className="w-7 h-7 text-[#C8A253]/60 mx-auto" />
              <p className="text-sm text-[#ABA293]">
                No custom scripts saved yet. Build one from all 181 bundled roles or import a standard BotC JSON script.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#C8A253]/15 rounded-2xl border border-[#C8A253]/20 bg-[#181620] overflow-hidden">
              {savedScripts.map((script) => (
                <div
                  key={script.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-display text-base font-semibold text-[#F2EAD8] truncate">
                      {script.name}
                    </div>
                    <div className="text-xs text-[#ABA293] tabular-nums">
                      {script.characterIds.length} roles
                      {script.customCharacters?.length
                        ? ` (${script.customCharacters.length} homebrew)`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingScript(script);
                        setBuilderOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg text-sm border border-[#C8A253]/30 text-[#F2EAD8] hover:bg-[#221F2D] transition-colors duration-150"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'SELECT_SCRIPT', script })}
                      className="px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464] transition-colors duration-150"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${script.name}`}
                      onClick={() => deleteCustomScript(script.id)}
                      className="p-2 rounded-lg text-[#ABA293] hover:text-[#E02847] hover:bg-[#221F2D] transition-colors duration-150"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <CustomScriptBuilder
        open={builderOpen}
        initialScript={editingScript}
        onClose={() => setBuilderOpen(false)}
      />

      <ModalSheet
        open={resumeUnlockOpen}
        onClose={() => setResumeUnlockOpen(false)}
        title="Storyteller PIN Required"
      >
        <div className="py-3 text-center space-y-4">
          <p className="text-sm text-[#ABA293]">
            Enter the 4-digit Storyteller PIN to resume the active Grimoire session.
          </p>
          <HoldToUnlockButton
            pin={state.gmPin}
            onUnlock={() => {
              setResumeUnlockOpen(false);
              dispatch({ type: 'UNLOCK_GRIMOIRE' });
            }}
          />
        </div>
      </ModalSheet>

      <ModalSheet
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportError('');
          setImportWarning('');
        }}
        title="Import BotC Script JSON"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#ABA293]">
            Paste a standard Blood on the Clocktower script JSON array (supports official compact IDs, snake_case IDs, and inline homebrew character objects).
          </p>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={8}
            placeholder='[{"id":"_meta","name":"My Script"},"washerwoman","imp"]'
            className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-3 text-sm text-[#F2EAD8] placeholder:text-[#ABA293]/50 focus:outline-none focus:border-[#C8A253]"
          />
          {importError && (
            <p role="alert" className="text-sm text-[#E02847]">
              {importError}
            </p>
          )}
          {importWarning && (
            <p className="text-xs text-[#C8A253]">{importWarning}</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setImportOpen(false);
                setImportError('');
              }}
              className="px-4 py-2 rounded-xl text-sm text-[#ABA293] hover:text-[#F2EAD8]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportSubmit}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464] transition-colors duration-150"
            >
              Import and Setup
            </button>
          </div>
        </div>
      </ModalSheet>

      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <GameHistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </div>
  );
}
