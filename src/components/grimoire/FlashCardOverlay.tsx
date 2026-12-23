import { useEffect, useRef, useState } from 'react';
import { Check, Crosshair, Eye, Plus, Shield, Skull, X } from 'lucide-react';
import type { FlashCardPayload, FlashCardPreset } from '../../types/botc';
import { resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { setPlayerPickerLock } from '../../state/storage';
import { CharacterSigil, TEAM_COLORS } from '../icons/CharacterSigil';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';

interface FlashCardOverlayProps {
  open: boolean;
  initialPayload?: FlashCardPayload | null;
  onInspectSeat?: (seatIndex: number) => void;
  onClose: () => void;
}

const PRESETS: { id: FlashCardPreset; label: string; headline: string }[] = [
  { id: 'pick_player', label: 'Silent Player Picker (Pass to Pick)', headline: 'Choose who dies tonight' },
  { id: 'minions', label: 'These are your Minions', headline: 'These are your Minions' },
  { id: 'demon', label: 'This is the Demon', headline: 'This is the Demon' },
  { id: 'bluffs', label: 'These characters are not in play', headline: 'These characters are not in play' },
  { id: 'selected_you', label: 'This character selected you', headline: 'This character selected you' },
  { id: 'you_are', label: 'You are...', headline: 'You are' },
  { id: 'this_player_is', label: 'This player is...', headline: 'This player is' },
  { id: 'make_choice', label: 'Make your choice', headline: 'Make your choice' },
  { id: 'use_ability', label: 'Use your ability?', headline: 'Use your ability?' },
  { id: 'did_nominate', label: 'Did you nominate today?', headline: 'Did you nominate today?' },
  { id: 'did_vote', label: 'Did you vote today?', headline: 'Did you vote today?' },
  { id: 'custom', label: 'Custom text card', headline: '' },
];

const NON_PICKER_PRESETS = new Set<FlashCardPreset>(['use_ability', 'did_nominate', 'did_vote']);

const LETHAL_PICKER_ROLES = new Set([
  'imp',
  'zombuul',
  'pukka',
  'shabaloth',
  'po',
  'fanggu',
  'vigormortis',
  'nodashii',
  'vortox',
  'lleech',
  'alhadikhia',
  'kazali',
  'lordoftyphon',
  'assassin',
  'godfather',
  'gossip',
  'gambler',
  'lycanthrope',
  'moonchild',
  'grandmother',
]);

const ORDINALS = ['1st', '2nd', '3rd'];

type TargetPickStage = 'selecting' | 'locked' | 'revealed';

export function FlashCardOverlay({
  open,
  initialPayload,
  onInspectSeat,
  onClose,
}: FlashCardOverlayProps) {
  const { state, dispatch } = useGame();
  const [showing, setShowing] = useState<FlashCardPayload | null>(initialPayload ?? null);
  const [preset, setPreset] = useState<FlashCardPreset>('bluffs');
  const [customText, setCustomText] = useState('');
  const [pickedCharIds, setPickedCharIds] = useState<string[]>([]);
  const [pickedSeatIndices, setPickedSeatIndices] = useState<number[]>([]);

  // Silent Player Picker state (for passing device to Demon / Poisoner / Monk / FT / etc.)
  const [pickerMax, setPickerMax] = useState<number>(1);
  const [pickerAliveOnly, setPickerAliveOnly] = useState<boolean>(false);
  const [playerPickedIndices, setPlayerPickedIndices] = useState<number[]>([]);
  const [pickStage, setPickStage] = useState<TargetPickStage>('selecting');

  const pickerDialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setShowing(initialPayload ?? null);
      setPlayerPickedIndices([]);
      setPickStage('selecting');
      if (initialPayload?.preset === 'pick_player') {
        setPickerMax(initialPayload.pickerMax ?? 1);
        setPickerAliveOnly(Boolean(initialPayload.pickerAliveOnly));
      }
    } else {
      // Clear showing + all draft selections immediately on close so zero stale cards/picks bleed across opens
      setShowing(null);
      setCustomText('');
      setPickedCharIds([]);
      setPickedSeatIndices([]);
      setPlayerPickedIndices([]);
      setPickStage('selecting');
      setPickerMax(1);
      setPickerAliveOnly(false);
    }
  }, [open, initialPayload]);

  // Persist reload-lock flag whenever the device is handed to a player on selecting/locked screens
  const isPlayerHoldingDevice =
    open &&
    showing?.preset === 'pick_player' &&
    (pickStage === 'selecting' || pickStage === 'locked');

  useEffect(() => {
    setPlayerPickerLock(isPlayerHoldingDevice);
    return () => {
      setPlayerPickerLock(false);
    };
  }, [isPlayerHoldingDevice]);

  // Trap keyboard Tab focus inside selecting/locked dialogs so players cannot tab into Grimoire behind overlay
  useEffect(() => {
    if (!isPlayerHoldingDevice) return;
    const container = pickerDialogRef.current;
    const getFocusable = () => {
      if (!container) return [] as HTMLElement[];
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };
    const first = getFocusable()[0];
    first?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const idx = active ? items.indexOf(active) : -1;
      if (e.shiftKey) {
        if (idx <= 0) {
          e.preventDefault();
          items[items.length - 1].focus();
        }
      } else if (idx === -1 || idx >= items.length - 1) {
        e.preventDefault();
        items[0].focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlayerHoldingDevice, pickStage]);

  // Dismiss non-interactive full-screen silent display on Escape (never bypass player lock screen!)
  useEffect(() => {
    if (!open || !showing || showing.preset === 'pick_player') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowing(null);
        if (initialPayload) onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showing, initialPayload, onClose]);

  if (!open) return null;

  const customChars = state.activeScript?.customCharacters ?? [];
  const scriptChars = sortCharactersSAO(
    (state.activeScript?.characterIds ?? [])
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
  );

  // Account for alive sober Magician, exclude Marionette from Minions, include Lil' Monsta babysitter in Demons
  const magicianSeats = state.seats.filter(
    (s) => s.characterId === 'magician' && !s.isDead && !isSeatDroisoned(s)
  );
  const minionSeats = Array.from(
    new Set([
      ...state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'minion' &&
          s.characterId !== 'marionette'
      ),
      ...magicianSeats,
    ])
  );
  const demonSeats = Array.from(
    new Set([
      ...state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      ),
      ...magicianSeats,
    ])
  );

  const minions = minionSeats.map((s) => `#${s.index + 1} ${s.name}`);
  const demons = demonSeats.map((s) => `#${s.index + 1} ${s.name}`);

  const selectPreset = (next: FlashCardPreset) => {
    setPreset(next);
    setCustomText('');
    setPickedCharIds([]);
    setPickedSeatIndices([]);
    if (next === 'pick_player') {
      setPickerMax(1);
      setPickerAliveOnly(false);
    }
  };

  const exitShowing = () => {
    setPlayerPickerLock(false);
    setShowing(null);
    setPlayerPickedIndices([]);
    setPickStage('selecting');
    if (initialPayload) onClose();
  };

  // Interactive Spoiler-Free Silent Player Target Picker Mode
  if (showing && showing.preset === 'pick_player') {
    const maxPicks = Math.max(1, Math.min(3, showing.pickerMax ?? pickerMax));
    const exactPicks = Boolean(showing.pickerExact) && maxPicks > 1;
    const aliveOnly = showing.pickerAliveOnly ?? pickerAliveOnly;
    const sourceChar = showing.pickerSourceCharacterId
      ? resolveCharacter(showing.pickerSourceCharacterId, customChars)
      : undefined;
    const isLethalRole =
      !sourceChar || LETHAL_PICKER_ROLES.has(sourceChar.id);

    const togglePlayerTarget = (seatIdx: number) => {
      setPlayerPickedIndices((prev) => {
        if (prev.includes(seatIdx)) return prev.filter((x) => x !== seatIdx);
        if (maxPicks === 1) return [seatIdx];
        if (prev.length >= maxPicks) return [...prev.slice(1), seatIdx];
        return [...prev, seatIdx];
      });
    };

    const canConfirm = exactPicks
      ? playerPickedIndices.length === maxPicks
      : playerPickedIndices.length >= 1;

    if (pickStage === 'selecting') {
      return (
        <div
          ref={pickerDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Silent player target picker"
          className="fixed inset-0 z-[60] bg-[#050408] text-[#F2EAD8] flex flex-col items-center justify-between p-6 select-none overflow-y-auto"
        >
          <div className="w-full max-w-xl text-center space-y-2 pt-2">
            <p className="text-xs uppercase tracking-widest text-[#C8A253]">
              Silent Night Choice · Spoiler-Free
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#F2EAD8]">
              {showing.headline || 'Choose a player'}
            </h1>
            <p className="text-sm text-[#ABA293] tabular-nums">
              Tap{' '}
              {maxPicks === 1
                ? '1 player'
                : exactPicks
                  ? `${maxPicks} players (in order)`
                  : `up to ${maxPicks} players`}{' '}
              ({playerPickedIndices.length} / {maxPicks} selected)
            </p>
          </div>

          <div className="w-full max-w-xl grid grid-cols-2 sm:grid-cols-3 gap-2.5 my-6">
            {state.seats.map((s) => {
              const disabled = aliveOnly && s.isDead;
              const pickOrderIdx = playerPickedIndices.indexOf(s.index);
              const selected = pickOrderIdx >= 0;
              return (
                <button
                  key={s.index}
                  type="button"
                  disabled={disabled}
                  onClick={() => togglePlayerTarget(s.index)}
                  className={[
                    'px-3.5 py-4 rounded-2xl border-2 text-left transition-colors duration-150 disabled:opacity-30 flex items-center justify-between gap-2',
                    selected
                      ? 'bg-[#C8A253] border-[#C8A253] text-[#0E0D12] font-bold shadow-[0_0_24px_rgba(200,162,83,0.35)]'
                      : 'bg-[#181620] border-[#C8A253]/25 text-[#F2EAD8] hover:border-[#C8A253]/60',
                  ].join(' ')}
                >
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-semibold truncate">
                      #{s.index + 1} {s.name}
                    </div>
                    {s.isDead && (
                      <div className={`text-[11px] ${selected ? 'text-[#0E0D12]/80' : 'text-[#ABA293]'}`}>
                        Dead
                      </div>
                    )}
                  </div>
                  {selected &&
                    (maxPicks > 1 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#0E0D12]/20 text-xs font-extrabold shrink-0">
                        {ORDINALS[pickOrderIdx] ?? `#${pickOrderIdx + 1}`}
                      </span>
                    ) : (
                      <Check className="w-5 h-5 shrink-0" />
                    ))}
                </button>
              );
            })}
          </div>

          <div className="w-full max-w-xl space-y-2.5 pb-2">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => setPickStage('locked')}
              className="w-full py-4 px-6 rounded-2xl bg-[#F2EAD8] text-[#0E0D12] font-bold text-base disabled:opacity-35 hover:bg-white transition-colors"
            >
              Confirm Selection &amp; Hide Screen
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayerPickedIndices([]);
                setPickStage('locked');
              }}
              className="w-full py-2.5 text-xs text-[#ABA293] hover:text-[#F2EAD8]"
            >
              Skip / Choose No One &amp; Return Device
            </button>
          </div>
        </div>
      );
    }

    if (pickStage === 'locked') {
      return (
        <div
          ref={pickerDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Return device to Storyteller"
          className="fixed inset-0 z-[60] bg-[#050408] text-[#F2EAD8] flex flex-col items-center justify-center p-6 text-center select-none"
        >
          <div className="max-w-md w-full space-y-6">
            <div className="w-16 h-16 rounded-full mx-auto bg-[#181620] border-2 border-[#C8A253]/60 flex items-center justify-center">
              <Shield className="w-8 h-8 text-[#C8A253]" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-3xl font-bold text-[#F2EAD8]">
                Selection Recorded
              </h1>
              <p className="text-sm text-[#ABA293]">
                Hand the device back to the Storyteller before viewing the choice.
              </p>
            </div>
            <HoldToUnlockButton
              pin={state.gmPin}
              holdDurationMs={1000}
              label="Hold to View Selection"
              onUnlock={() => setPickStage('revealed')}
            />
          </div>
        </div>
      );
    }

    // Storyteller Result View
    const chosenSeats = playerPickedIndices
      .map((idx) => state.seats[idx])
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    // Role-specific reminder suggestions (deduplicated)
    const suggestedReminders: string[] = sourceChar
      ? Array.from(new Set([...sourceChar.reminders, ...(sourceChar.remindersGlobal ?? [])]))
      : ['Dead'];
    if (isLethalRole && !suggestedReminders.some((r) => r.toLowerCase() === 'dead')) {
      suggestedReminders.unshift('Dead');
    }

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Storyteller target selection result"
        className="fixed inset-0 z-[60] bg-[#050408] text-[#F2EAD8] flex flex-col items-center justify-center p-6 text-center select-none overflow-y-auto"
      >
        <div className="max-w-lg w-full space-y-6">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-widest text-[#C8A253]">
              Storyteller Eyes Only
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F2EAD8]">
              {sourceChar ? `${sourceChar.name} chose:` : 'Player selected:'}
            </h1>
          </div>

          {chosenSeats.length === 0 ? (
            <div className="rounded-2xl bg-[#181620] border border-[#C8A253]/30 p-6 text-base text-[#ABA293]">
              No player selected (chose nobody).
            </div>
          ) : (
            <div className="space-y-3">
              {chosenSeats.map((s, orderIdx) => {
                const targetChar = resolveCharacter(s.characterId, customChars);
                return (
                  <div
                    key={s.index}
                    className="rounded-2xl bg-[#181620] border-2 border-[#C8A253] p-4 space-y-3 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-xl font-bold text-[#F2EAD8] flex items-center gap-2">
                          {chosenSeats.length > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#C8A253]/20 border border-[#C8A253]/50 text-xs text-[#C8A253]">
                              {ORDINALS[orderIdx] ?? `#${orderIdx + 1}`}
                            </span>
                          )}
                          <span>
                            #{s.index + 1} {s.name}
                          </span>
                        </div>
                        <div className="text-xs text-[#ABA293] mt-0.5">
                          {targetChar?.name ?? s.characterId} ·{' '}
                          <span className={s.alignment === 'evil' ? 'text-[#E02847]' : 'text-[#4B8BF5]'}>
                            {s.alignment === 'evil' ? 'Evil' : 'Good'}
                          </span>
                          {s.isDead ? ' · Dead' : ' · Alive'}
                        </div>
                      </div>
                    </div>

                    {/* Show existing reminders on the target seat so ST doesn't miss Safe / Red Herring / Poisoned */}
                    {s.reminders.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {s.reminders.map((r) => (
                          <span
                            key={r.id}
                            className="px-2 py-0.5 rounded-full bg-[#241B2F] border border-[#C8A253]/50 text-[11px] text-[#F2EAD8]"
                          >
                            {r.label}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {suggestedReminders.slice(0, 4).map((label) => {
                        const alreadyAttached = s.reminders.some(
                          (r) =>
                            r.label.toLowerCase() === label.toLowerCase() &&
                            (!showing.pickerSourceCharacterId ||
                              r.sourceCharacterId === showing.pickerSourceCharacterId)
                        );
                        return (
                          <button
                            key={label}
                            type="button"
                            disabled={alreadyAttached}
                            onClick={() =>
                              dispatch({
                                type: 'ADD_REMINDER',
                                seatIndex: s.index,
                                label,
                                sourceCharacterId: showing.pickerSourceCharacterId,
                              })
                            }
                            className={[
                              'px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors',
                              alreadyAttached
                                ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B] cursor-default'
                                : label.toLowerCase() === 'dead'
                                  ? 'bg-[#2A1118] border-[#E02847]/60 text-[#F2EAD8] hover:bg-[#E02847]/25'
                                  : 'bg-[#221F2D] border-[#C8A253]/50 text-[#F2EAD8] hover:border-[#C8A253]',
                            ].join(' ')}
                          >
                            {alreadyAttached ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : label.toLowerCase() === 'dead' ? (
                              <Skull className="w-3.5 h-3.5 text-[#E02847]" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 text-[#C8A253]" />
                            )}
                            <span>
                              {alreadyAttached ? `${label} Added` : `+ ${label} Reminder`}
                            </span>
                          </button>
                        );
                      })}

                      {!s.isDead && isLethalRole && (
                        <button
                          type="button"
                          onClick={() =>
                            dispatch({ type: 'TOGGLE_DEAD', seatIndex: s.index })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Skull className="w-3.5 h-3.5" />
                          <span>Mark Dead Now</span>
                        </button>
                      )}

                      {onInspectSeat && (
                        <button
                          type="button"
                          onClick={() => onInspectSeat(s.index)}
                          className="px-3 py-1.5 rounded-lg bg-[#0E0D12] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253]"
                        >
                          Inspect Seat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={exitShowing}
            className="w-full py-3.5 px-6 rounded-2xl bg-[#C8A253] text-[#0E0D12] font-bold text-sm hover:bg-[#d8b464]"
          >
            {initialPayload ? 'Done — Return to Grimoire' : 'Done — Back to Flash Cards'}
          </button>
        </div>
      </div>
    );
  }

  // Full-screen Silent Night Display Mode
  if (showing) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Storyteller flash card"
        onClick={exitShowing}
        className="fixed inset-0 z-[60] bg-[#050408] text-[#F2EAD8] flex flex-col items-center justify-center p-6 text-center cursor-pointer select-none"
      >
        <div className="max-w-xl w-full space-y-8">
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#F2EAD8] leading-tight">
            {showing.headline}
          </h1>

          {showing.subtext && (
            <p className="text-xl sm:text-2xl text-[#C8A253] font-medium">
              {showing.subtext}
            </p>
          )}

          {showing.playerNames && showing.playerNames.length > 0 && (
            <div className="flex flex-wrap justify-center gap-3">
              {showing.playerNames.map((p, i) => (
                <div
                  key={i}
                  className="px-6 py-3 rounded-2xl bg-[#181620] border-2 border-[#C8A253] text-2xl sm:text-3xl font-bold text-[#F2EAD8]"
                >
                  {p}
                </div>
              ))}
            </div>
          )}

          {showing.characterIds && showing.characterIds.length > 0 && (
            <div className="flex flex-wrap justify-center gap-5">
              {showing.characterIds.map((cid) => {
                const ch = resolveCharacter(cid, customChars);
                if (!ch) return null;
                return (
                  <div
                    key={cid}
                    style={{ borderColor: TEAM_COLORS[ch.team] }}
                    className="w-36 sm:w-44 rounded-2xl bg-[#181620] border-2 p-4 flex flex-col items-center gap-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)]"
                  >
                    <CharacterSigil
                      characterId={ch.id}
                      team={ch.team}
                      className="w-16 h-16"
                    />
                    <div className="font-display text-lg font-bold text-[#F2EAD8]">
                      {ch.name}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            exitShowing();
          }}
          className="fixed bottom-8 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#181620] border border-[#C8A253]/40 text-sm text-[#ABA293] hover:text-[#F2EAD8]"
        >
          <X className="w-4 h-4" />
          <span>Tap anywhere to dismiss</span>
        </button>
      </div>
    );
  }

  const resolvedPickedPlayers = pickedSeatIndices
    .map((idx) => state.seats[idx])
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .map((s) => `#${s.index + 1} ${s.name}`);

  const handleLaunchPreset = () => {
    if (preset === 'pick_player') {
      setPlayerPickedIndices([]);
      setPickStage('selecting');
      setShowing({
        preset: 'pick_player',
        headline: customText.trim() || 'Choose who dies tonight',
        pickerMax,
        pickerAliveOnly,
      });
      return;
    }
    if (preset === 'minions') {
      const shownPlayers = resolvedPickedPlayers.length > 0 ? resolvedPickedPlayers : minions;
      setShowing({
        preset,
        headline: 'These are your Minions',
        playerNames: shownPlayers.length ? shownPlayers : ['No Minions in play'],
      });
      return;
    }
    if (preset === 'demon') {
      const shownPlayers = resolvedPickedPlayers.length > 0 ? resolvedPickedPlayers : demons;
      setShowing({
        preset,
        headline: 'This is the Demon',
        playerNames: shownPlayers.length ? shownPlayers : ['No Demon in play'],
      });
      return;
    }
    if (preset === 'bluffs') {
      const shownBluffs = pickedCharIds.length > 0 ? pickedCharIds : state.demonBluffs;
      setShowing({
        preset,
        headline: 'These characters are not in play',
        subtext:
          shownBluffs.length === 0
            ? 'No bluffs assigned (e.g. 5–6 player game without Toymaker)'
            : undefined,
        characterIds: shownBluffs,
      });
      return;
    }
    if (NON_PICKER_PRESETS.has(preset)) {
      const found = PRESETS.find((p) => p.id === preset);
      setShowing({
        preset,
        headline: found?.headline ?? '',
      });
      return;
    }
    const found = PRESETS.find((p) => p.id === preset);
    setShowing({
      preset,
      headline: preset === 'custom' ? customText.trim() || 'Notice' : found?.headline ?? '',
      subtext: preset !== 'custom' && customText.trim() ? customText.trim() : undefined,
      characterIds: pickedCharIds,
      playerNames: resolvedPickedPlayers,
    });
  };

  const toggleChar = (id: string) => {
    setPickedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)
    );
  };

  const toggleSeatIndex = (idx: number) => {
    setPickedSeatIndices((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const showCharPicker =
    preset === 'custom' ||
    preset === 'selected_you' ||
    preset === 'you_are' ||
    preset === 'this_player_is' ||
    preset === 'make_choice' ||
    preset === 'bluffs';

  const showPlayerPicker =
    preset === 'custom' ||
    preset === 'selected_you' ||
    preset === 'you_are' ||
    preset === 'this_player_is' ||
    preset === 'make_choice' ||
    preset === 'minions' ||
    preset === 'demon';

  const showTextInput =
    preset === 'custom' ||
    preset === 'selected_you' ||
    preset === 'you_are' ||
    preset === 'this_player_is' ||
    preset === 'make_choice' ||
    preset === 'pick_player';

  return (
    <ModalSheet open={open} onClose={onClose} title="Storyteller Night Flash Cards" zIndexClass="z-[60]">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(p.id)}
              className={[
                'text-left px-3.5 py-2.5 rounded-xl border text-sm transition-colors duration-150',
                preset === p.id
                  ? 'bg-[#221F2D] border-[#C8A253] text-[#F2EAD8] font-semibold'
                  : 'bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              {p.label}
            </button>
          ))}
        </div>

        {(showTextInput || showCharPicker || showPlayerPicker) && (
          <div className="space-y-3 pt-2 border-t border-[#C8A253]/15">
            {showTextInput && (
              <input
                type="text"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder={
                  preset === 'pick_player'
                    ? 'Prompt shown to player (default: "Choose who dies tonight")...'
                    : preset === 'custom'
                      ? 'Enter message to show player silently...'
                      : 'Optional note or number...'
                }
                className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 px-3.5 py-2.5 text-sm text-[#F2EAD8]"
              />
            )}

            {preset === 'pick_player' && (
              <div className="space-y-2.5 rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 p-3">
                <p className="text-xs text-[#ABA293]">
                  Shows a full-screen spoiler-free list of player names only (no roles or alignments). After the player taps their target(s), the screen locks until handed back to the Storyteller.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[#ABA293]">Max targets:</span>
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPickerMax(n)}
                        className={[
                          'px-2.5 py-1 rounded-lg border font-semibold',
                          pickerMax === n
                            ? 'bg-[#C8A253] border-[#C8A253] text-[#0E0D12]'
                            : 'bg-[#181620] border-[#C8A253]/25 text-[#F2EAD8]',
                        ].join(' ')}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#F2EAD8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pickerAliveOnly}
                      onChange={(e) => setPickerAliveOnly(e.target.checked)}
                      className="accent-[#C8A253] w-3.5 h-3.5"
                    />
                    <span>Living players only</span>
                  </label>
                </div>
              </div>
            )}

            {showCharPicker && (
              <div>
                <div className="text-xs text-[#ABA293] mb-1.5">
                  {preset === 'bluffs'
                    ? 'Optional custom bluffs override (leave empty to use Demon Bluffs — useful for Lunatic fake bluffs):'
                    : 'Include character tokens (up to 3):'}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {scriptChars.map((ch) => {
                    const active = pickedCharIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleChar(ch.id)}
                        className={[
                          'px-2.5 py-1 rounded-lg text-xs border',
                          active
                            ? 'bg-[#C8A253]/25 border-[#C8A253] text-[#F2EAD8] font-semibold'
                            : 'bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293]',
                        ].join(' ')}
                      >
                        {ch.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showPlayerPicker && (
              <div>
                <div className="text-xs text-[#ABA293] mb-1.5">
                  {preset === 'minions' || preset === 'demon'
                    ? `Optional player override (default: ${(preset === 'minions' ? minions : demons).join(', ') || 'None'} — override for Lunatic fake info):`
                    : 'Include player name(s):'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {state.seats.map((s) => {
                    const lbl = `#${s.index + 1} ${s.name}`;
                    const active = pickedSeatIndices.includes(s.index);
                    return (
                      <button
                        key={s.index}
                        type="button"
                        onClick={() => toggleSeatIndex(s.index)}
                        className={[
                          'px-2.5 py-1 rounded-lg text-xs border',
                          active
                            ? 'bg-[#4B8BF5]/25 border-[#4B8BF5] text-[#F2EAD8] font-semibold'
                            : 'bg-[#0E0D12] border-[#C8A253]/20 text-[#ABA293]',
                        ].join(' ')}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleLaunchPreset}
          className="w-full py-3.5 rounded-xl bg-[#C8A253] text-[#0E0D12] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#d8b464] transition-colors duration-150"
        >
          {preset === 'pick_player' ? (
            <>
              <Crosshair className="w-4 h-4" />
              <span>Open Spoiler-Free Target Picker</span>
            </>
          ) : (
            <>
              <Eye className="w-4 h-4" />
              <span>Show Full-Screen Flash Card</span>
            </>
          )}
        </button>
      </div>
    </ModalSheet>
  );
}
