import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Gavel,
  ListChecks,
  Menu,
  MessageSquare,
  Sparkles,
  Undo2,
  Redo2,
  Download,
  Upload,
  RotateCcw,
  Trash2,
  Eye,
  History,
  Trophy,
} from 'lucide-react';
import type { FlashCardPayload } from '../../types/botc';
import { resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import { sanitizeGameState } from '../../state/storage';
import { useGame } from '../../state/GameContext';
import { TownSquareRing } from './TownSquareRing';
import { SeatInspectorSheet } from './SeatInspectorSheet';
import { NightOrderDrawer } from './NightOrderDrawer';
import { FlashCardOverlay } from './FlashCardOverlay';
import { NominationsDrawer } from './NominationsDrawer';
import { TravellersFabledModal } from './TravellersFabledModal';
import { StorytellerStatsModal } from './StorytellerStatsModal';
import { GrimRevealModal } from './GrimRevealModal';
import { ModalSheet } from '../ui/ModalSheet';
import { ChangelogModal } from '../ui/ChangelogModal';

export function GrimoireScreen() {
  const { state, dispatch, clearAllData } = useGame();
  const [selectedSeatIndex, setSelectedSeatIndex] = useState<number | null>(null);
  const [bluffsOpen, setBluffsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [nightOrderOpen, setNightOrderOpen] = useState(false);
  const [nominationsOpen, setNominationsOpen] = useState(false);
  const [modifiersOpen, setModifiersOpen] = useState(false);
  const [flashCardOpen, setFlashCardOpen] = useState(false);
  const [flashCardPayload, setFlashCardPayload] = useState<FlashCardPayload | null>(null);
  const [importSessionText, setImportSessionText] = useState('');
  const [importError, setImportError] = useState('');

  const openFlashCard = (payload?: FlashCardPayload) => {
    setFlashCardPayload(payload ?? null);
    setFlashCardOpen(true);
  };

  const customChars = state.activeScript?.customCharacters ?? [];

  const handleExportSession = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `botc-session-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportSession = () => {
    setImportError('');
    try {
      const sanitized = sanitizeGameState(JSON.parse(importSessionText));
      if (!sanitized) {
        setImportError('Invalid or incomplete session JSON file.');
        return;
      }
      dispatch({ type: 'IMPORT_SESSION', session: sanitized });
      setImportSessionText('');
      setMenuOpen(false);
    } catch {
      setImportError('Could not parse session JSON.');
    }
  };

  const goodScriptRoles = sortCharactersSAO(
    (state.activeScript?.characterIds ?? [])
      .map((id) => resolveCharacter(id, customChars))
      .filter(
        (c): c is NonNullable<typeof c> =>
          Boolean(
            c &&
              (c.team === 'townsfolk' || c.team === 'outsider') &&
              c.id !== 'drunk' &&
              c.id !== 'atheist'
          )
      )
  );

  const toggleBluff = (id: string) => {
    if (state.demonBluffs.includes(id)) {
      dispatch({ type: 'SET_BLUFFS', bluffs: state.demonBluffs.filter((b) => b !== id) });
    } else if (state.demonBluffs.length < 3) {
      dispatch({ type: 'SET_BLUFFS', bluffs: [...state.demonBluffs, id] });
    }
  };

  return (
    <div className="min-h-dvh grimoire-felt text-[#F2EAD8] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 border-b border-[#C8A253]/20 bg-[#0E0D12]/90 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5">
          <img src="/icon.svg" alt="" className="w-7 h-7 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-[#F2EAD8] truncate leading-tight">
              {state.activeScript?.name ?? 'Grimoire'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            aria-label="Storyteller stats"
            title="Live Storyteller stats (ghost votes, voting power, roles)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#C8A253] hover:border-[#C8A253] transition-colors duration-150"
          >
            <BarChart3 className="w-4 h-4" />
            <span className="hidden sm:inline">Stats</span>
          </button>

          <button
            type="button"
            disabled={state.undoStack.length === 0}
            onClick={() => dispatch({ type: 'UNDO' })}
            aria-label="Undo"
            title="Undo last Grimoire action"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
          >
            <Undo2 className="w-4 h-4" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            disabled={state.redoStack.length === 0}
            onClick={() => dispatch({ type: 'REDO' })}
            aria-label="Redo"
            title="Redo last undone Grimoire action"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
          >
            <Redo2 className="w-4 h-4" />
            <span className="hidden sm:inline">Redo</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Session menu"
            className="w-9 h-9 rounded-lg bg-[#181620] border border-[#C8A253]/25 flex items-center justify-center text-[#F2EAD8] hover:border-[#C8A253] transition-colors duration-150"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Circular Town Square */}
      <TownSquareRing
        onSelectSeat={(idx) => setSelectedSeatIndex(idx)}
        onOpenBluffs={() => setBluffsOpen(true)}
        onOpenModifiers={() => setModifiersOpen(true)}
        onOpenStats={() => setStatsOpen(true)}
      />

      {/* Sticky Storyteller Utility Dock */}
      <nav
        aria-label="Storyteller tools"
        className="sticky bottom-0 z-30 border-t border-[#C8A253]/25 bg-[#0E0D12]/95 backdrop-blur-md px-2 py-2"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => setNightOrderOpen(true)}
            className="flex flex-col items-center justify-start gap-1 py-2 px-0.5 rounded-xl text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
          >
            <ListChecks className="w-5 h-5 text-[#4B8BF5] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-medium whitespace-nowrap">Night Order</span>
          </button>

          <button
            type="button"
            onClick={() => openFlashCard()}
            className="flex flex-col items-center justify-start gap-1 py-2 px-0.5 rounded-xl text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
          >
            <MessageSquare className="w-5 h-5 text-[#C8A253] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-medium whitespace-nowrap">Flash Cards</span>
          </button>

          <button
            type="button"
            onClick={() => setNominationsOpen(true)}
            className="flex flex-col items-center justify-start gap-1 py-2 px-0.5 rounded-xl text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
          >
            <Gavel className="w-5 h-5 text-[#E02847] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-medium whitespace-nowrap">Nominate</span>
          </button>

          <button
            type="button"
            onClick={() => setModifiersOpen(true)}
            className="flex flex-col items-center justify-start gap-1 py-2 px-0.5 rounded-xl text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
          >
            <Sparkles className="w-5 h-5 text-[#9B6BFF] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-medium whitespace-nowrap">Travellers</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'OPEN_PLAYER_SCRIPT' })}
            className="flex flex-col items-center justify-start gap-1 py-2 px-0.5 rounded-xl text-[#F2EAD8] hover:bg-[#181620] transition-colors duration-150"
          >
            <BookOpen className="w-5 h-5 text-[#3AA7A3] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-medium whitespace-nowrap">Script</span>
          </button>
        </div>
      </nav>

      {/* Seat Inspector (z-70 so inspecting from multi-pick FlashCardOverlay preserves remaining picks) */}
      <SeatInspectorSheet
        seatIndex={selectedSeatIndex}
        onClose={() => setSelectedSeatIndex(null)}
      />

      {/* Storyteller Tool Drawers & Overlays */}
      <NightOrderDrawer
        open={nightOrderOpen}
        onClose={() => setNightOrderOpen(false)}
        onLaunchFlashCard={(payload) => {
          setNightOrderOpen(false);
          openFlashCard(payload);
        }}
      />

      <StorytellerStatsModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        onSelectSeat={(idx) => setSelectedSeatIndex(idx)}
      />

      <NominationsDrawer
        open={nominationsOpen}
        onClose={() => setNominationsOpen(false)}
      />

      <TravellersFabledModal
        open={modifiersOpen}
        onClose={() => setModifiersOpen(false)}
        onLaunchFlashCard={(payload) => openFlashCard(payload)}
      />

      {/* FlashCardOverlay rendered after other z-50 modals with z-[60] so player picker stays strictly on top */}
      <FlashCardOverlay
        open={flashCardOpen}
        initialPayload={flashCardPayload}
        onInspectSeat={(idx) => setSelectedSeatIndex(idx)}
        onClose={() => {
          setFlashCardOpen(false);
          setFlashCardPayload(null);
        }}
      />

      {/* Demon Bluffs Panel */}
      <ModalSheet
        open={bluffsOpen}
        onClose={() => setBluffsOpen(false)}
        title="Demon Bluffs (Not in Play)"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#ABA293]">
              Selected ({state.demonBluffs.length}/3):{' '}
              <strong className="text-[#F2EAD8]">
                {state.demonBluffs
                  .map((id) => resolveCharacter(id, customChars)?.name ?? id)
                  .join(', ') || 'None'}
              </strong>
            </p>
            {state.demonBluffs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setBluffsOpen(false);
                  openFlashCard({
                    preset: 'bluffs',
                    headline: 'These characters are not in play',
                    characterIds: state.demonBluffs,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Show Flash Card</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto">
            {goodScriptRoles.map((c) => {
              if (!c) return null;
              const active = state.demonBluffs.includes(c.id);
              const inPlay = state.seats.some(
                (s) => s.characterId === c.id || s.perceivedCharacterId === c.id
              );
              const isGranted = !inPlay && state.seats.some((s) => s.abilityCharacterId === c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleBluff(c.id)}
                  className={[
                    'px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150',
                    active
                      ? 'bg-[#4B8BF5]/25 border-[#4B8BF5] text-[#F2EAD8] font-semibold'
                      : inPlay
                        ? 'bg-[#14121B] border-[#C8A253]/10 text-[#ABA293]/50'
                        : 'bg-[#0E0D12] border-[#C8A253]/25 text-[#F2EAD8]',
                  ].join(' ')}
                >
                  {c.name} {inPlay ? '(in play)' : isGranted ? '(granted)' : ''}
                </button>
              );
            })}
          </div>
        </div>
      </ModalSheet>

      {/* Session Management Menu */}
      <ModalSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Session Management"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                dispatch({ type: 'NEW_GAME', keepScript: true, keepNames: true });
              }}
              className="py-3 px-4 rounded-xl bg-[#181620] border border-[#C8A253]/40 text-sm font-semibold text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
            >
              <RotateCcw className="w-4 h-4 text-[#C8A253]" />
              <span>New Round (Keep Script & Names)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                dispatch({ type: 'GO_HOME' });
              }}
              className="py-3 px-4 rounded-xl bg-[#181620] border border-[#C8A253]/25 text-sm font-medium text-[#F2EAD8] hover:border-[#C8A253]"
            >
              Switch Edition / Home
            </button>
          </div>

          <div className="pt-3 border-t border-[#C8A253]/15 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setRevealOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1F1A28] border border-[#C8A253]/45 text-sm font-semibold text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
            >
              <Trophy className="w-4 h-4 text-[#C8A253]" />
              <span>Post-Game Grim Reveal &amp; Event Log</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setChangelogOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 text-sm text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
            >
              <History className="w-4 h-4 text-[#C8A253]" />
              <span>View Changelog & Bug Fixes</span>
            </button>

            <button
              type="button"
              onClick={handleExportSession}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 text-sm text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
            >
              <Download className="w-4 h-4 text-[#C8A253]" />
              <span>Export Session Backup JSON</span>
            </button>

            <div className="space-y-1.5">
              <textarea
                value={importSessionText}
                onChange={(e) => setImportSessionText(e.target.value)}
                rows={3}
                placeholder="Paste exported session JSON to restore..."
                className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-2.5 text-xs text-[#F2EAD8]"
              />
              {importError && <p className="text-xs text-[#E02847]">{importError}</p>}
              <button
                type="button"
                disabled={!importSessionText.trim()}
                onClick={handleImportSession}
                className="w-full py-2 px-4 rounded-xl bg-[#221F2D] border border-[#C8A253]/30 text-xs font-semibold text-[#F2EAD8] disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restore Session JSON</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[#C8A253]/15 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                clearAllData(false);
                setMenuOpen(false);
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#2A1118] border border-[#E02847]/45 text-xs font-semibold text-[#F2EAD8] inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#E02847]" />
              <span>Clear Active Session</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearAllData(true);
                setMenuOpen(false);
              }}
              className="py-2.5 px-3 rounded-xl bg-[#0E0D12] border border-[#E02847]/30 text-xs text-[#E02847]"
            >
              Clear Session + Saved Scripts
            </button>
          </div>
        </div>
      </ModalSheet>

      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <GrimRevealModal open={revealOpen} onClose={() => setRevealOpen(false)} />
    </div>
  );
}
