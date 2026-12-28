import { useEffect, useRef, useState } from 'react';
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
  RotateCw,
  Trash2,
  Eye,
  History,
  Trophy,
  Timer,
  QrCode,
  Archive,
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
import { GameHistoryModal } from './GameHistoryModal';
import { DayTimerModal, formatTimerMMSS, playTimerChime } from './DayTimerModal';
import { ShareScriptModal } from './ShareScriptModal';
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareScriptOpen, setShareScriptOpen] = useState(false);
  const [nightOrderOpen, setNightOrderOpen] = useState(false);
  const [nominationsOpen, setNominationsOpen] = useState(false);
  const [modifiersOpen, setModifiersOpen] = useState(false);
  const [flashCardOpen, setFlashCardOpen] = useState(false);
  const [flashCardPayload, setFlashCardPayload] = useState<FlashCardPayload | null>(null);
  const [pendingNightStepKey, setPendingNightStepKey] = useState<string | null>(null);
  const [importSessionText, setImportSessionText] = useState('');
  const [importError, setImportError] = useState('');

  // Day Discussion Countdown Timer state (persists while drawers open/close)
  const [timerOpen, setTimerOpen] = useState(false);
  const [timerTotalSec, setTimerTotalSec] = useState(300);
  const [timerRemainingSec, setTimerRemainingSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSoundEnabled, setTimerSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(timerSoundEnabled);
  soundEnabledRef.current = timerSoundEnabled;

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (soundEnabledRef.current) playTimerChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Desktop/iPad Storyteller keyboard shortcuts (strictly disabled during Flash Cards or while typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (flashCardOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        if (state.undoStack.length > 0) {
          e.preventDefault();
          dispatch({ type: 'UNDO' });
        }
        return;
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        if (state.redoStack.length > 0) {
          e.preventDefault();
          dispatch({ type: 'REDO' });
        }
        return;
      }

      if (mod || e.altKey) return;
      if (key === 'n') {
        e.preventDefault();
        setNightOrderOpen((v) => !v);
      } else if (key === 'f') {
        e.preventDefault();
        setPendingNightStepKey(null);
        setFlashCardPayload(null);
        setFlashCardOpen(true);
      } else if (key === 'v') {
        e.preventDefault();
        setNominationsOpen((v) => !v);
      } else if (key === 't') {
        e.preventDefault();
        setTimerOpen((v) => !v);
      } else if (key === 's') {
        e.preventDefault();
        setStatsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flashCardOpen, state.undoStack.length, state.redoStack.length, dispatch]);

  const openFlashCard = (payload?: FlashCardPayload, nightStepKey?: string) => {
    setFlashCardPayload(payload ?? null);
    setPendingNightStepKey(nightStepKey ?? null);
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
            onClick={() => setTimerOpen(true)}
            aria-label="Day discussion timer"
            title="Day discussion countdown timer (shortcut: T)"
            className={[
              'inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors duration-150 tabular-nums',
              timerRemainingSec === 0 && timerTotalSec > 0
                ? 'bg-[#2A1118] border-[#E02847] text-[#E02847] animate-pulse'
                : timerRunning
                  ? 'bg-[#221F2D] border-[#C8A253] text-[#C8A253]'
                  : 'bg-[#181620] border-[#C8A253]/25 text-[#F2EAD8] hover:border-[#C8A253]',
            ].join(' ')}
          >
            <Timer className="w-4 h-4 shrink-0" />
            {(timerRunning || timerRemainingSec !== timerTotalSec) && (
              <span>{formatTimerMMSS(timerRemainingSec)}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            aria-label="Storyteller stats"
            title="Live Storyteller stats (shortcut: S)"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/30 text-xs font-medium text-[#C8A253] hover:border-[#C8A253] transition-colors duration-150"
          >
            <BarChart3 className="w-4 h-4" />
            <span className="hidden sm:inline">Stats</span>
          </button>

          <button
            type="button"
            disabled={state.undoStack.length === 0}
            onClick={() => dispatch({ type: 'UNDO' })}
            aria-label="Undo"
            title="Undo last Grimoire action (Ctrl/Cmd+Z)"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
          >
            <Undo2 className="w-4 h-4" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            disabled={state.redoStack.length === 0}
            onClick={() => dispatch({ type: 'REDO' })}
            aria-label="Redo"
            title="Redo last undone Grimoire action (Ctrl/Cmd+Shift+Z)"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] disabled:opacity-35 hover:border-[#C8A253] transition-colors duration-150"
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
        onSelectSeat={(idx) => setSelectedSeatIndex(idx)}
        onClose={() => setSelectedSeatIndex(null)}
      />

      {/* Storyteller Tool Drawers & Overlays */}
      <NightOrderDrawer
        open={nightOrderOpen}
        onClose={() => setNightOrderOpen(false)}
        onLaunchFlashCard={(payload, stepKey) => {
          setNightOrderOpen(false);
          openFlashCard(payload, stepKey);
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
        returnToNightOrder={Boolean(pendingNightStepKey)}
        onInspectSeat={(idx) => setSelectedSeatIndex(idx)}
        onClose={() => {
          setFlashCardOpen(false);
          setFlashCardPayload(null);
          if (pendingNightStepKey) {
            if (!state.checkedNightIds.includes(pendingNightStepKey)) {
              dispatch({ type: 'TOGGLE_NIGHT_CHECK', stepId: pendingNightStepKey });
            }
            setPendingNightStepKey(null);
            setNightOrderOpen(true);
          }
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
            {/* Circle Orientation */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'ROTATE_SEATS', direction: 'ccw' })}
                className="py-2 px-3 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] inline-flex items-center justify-center gap-1.5 hover:border-[#C8A253]"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#C8A253]" />
                <span>Rotate Circle CCW</span>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'ROTATE_SEATS', direction: 'cw' })}
                className="py-2 px-3 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 text-xs font-medium text-[#F2EAD8] inline-flex items-center justify-center gap-1.5 hover:border-[#C8A253]"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#C8A253]" />
                <span>Rotate Circle CW</span>
              </button>
            </div>

            {state.activeScript && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShareScriptOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0E0D12] border border-[#C8A253]/30 text-sm font-medium text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
              >
                <QrCode className="w-4 h-4 text-[#C8A253]" />
                <span>Share Player Script (QR Code)</span>
              </button>
            )}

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
                setHistoryOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 text-sm text-[#F2EAD8] inline-flex items-center justify-center gap-2 hover:border-[#C8A253]"
            >
              <Archive className="w-4 h-4 text-[#C8A253]" />
              <span>Past Game History</span>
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
      <GameHistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <DayTimerModal
        open={timerOpen}
        onClose={() => setTimerOpen(false)}
        remainingSeconds={timerRemainingSec}
        totalSeconds={timerTotalSec}
        isRunning={timerRunning}
        soundEnabled={timerSoundEnabled}
        onToggleSound={() => setTimerSoundEnabled((v) => !v)}
        onSelectPreset={(sec) => {
          setTimerRunning(false);
          setTimerTotalSec(sec);
          setTimerRemainingSec(sec);
        }}
        onToggleRunning={() => {
          if (timerRemainingSec === 0) {
            setTimerRemainingSec(timerTotalSec);
            setTimerRunning(true);
          } else {
            setTimerRunning((v) => !v);
          }
        }}
        onAddMinute={() => {
          setTimerTotalSec((t) => t + 60);
          setTimerRemainingSec((r) => r + 60);
        }}
        onReset={() => {
          setTimerRunning(false);
          setTimerRemainingSec(timerTotalSec);
        }}
      />
      {state.activeScript && (
        <ShareScriptModal
          open={shareScriptOpen}
          onClose={() => setShareScriptOpen(false)}
          script={state.activeScript}
          fabledIds={state.activeFabledIds}
          loricIds={state.activeLoricIds}
        />
      )}
    </div>
  );
}
