import { useEffect, useRef, useState } from 'react';
import { Check, Crosshair, Eye, Plus, Shield, Skull, X } from 'lucide-react';
import type { FlashCardPayload, FlashCardPreset } from '../../types/botc';
import { resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import {
  computeMagicianAwareEvilSeats,
  FLASH_CARD_PRESETS as PRESETS,
  isLethalPickerRole,
  isOncePerGamePickerRole,
  NON_PICKER_PRESETS,
  PICK_ORDINALS as ORDINALS,
} from '../../engine/flashCardHints';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { setPlayerPickerLock } from '../../state/storage';
import { CharacterSigil, TEAM_COLORS } from '../icons/CharacterSigil';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';

interface FlashCardOverlayProps {
  open: boolean;
  initialPayload?: FlashCardPayload | null;
  returnToNightOrder?: boolean;
  onInspectSeat?: (seatIndex: number) => void;
  onClose: () => void;
}

type TargetPickStage = 'selecting' | 'locked' | 'revealed';

export function FlashCardOverlay({
  open,
  initialPayload,
  returnToNightOrder = false,
  onInspectSeat,
  onClose,
}: FlashCardOverlayProps) {
  const { state, dispatch } = useGame();
  const [showing, setShowing] = useState<FlashCardPayload | null>(initialPayload ?? null);
  const [preset, setPreset] = useState<FlashCardPreset>('bluffs');
  const [customText, setCustomText] = useState('');
  const [pickedCharIds, setPickedCharIds] = useState<string[]>([]);
  const [pickedSeatIndices, setPickedSeatIndices] = useState<number[]>([]);

  // Silent Player Picker state (for passing device to Demon / Poisoner / Monk / FT / Cerenovus / Ojo / etc.)
  const [pickerMax, setPickerMax] = useState<number>(1);
  const [pickerAliveOnly, setPickerAliveOnly] = useState<boolean>(false);
  const [pickerPickChar, setPickerPickChar] = useState<boolean>(false);
  const [pickerCharOnly, setPickerCharOnly] = useState<boolean>(false);
  const [playerPickedIndices, setPlayerPickedIndices] = useState<number[]>([]);
  const [playerPickedCharIds, setPlayerPickedCharIds] = useState<string[]>([]);
  const [pickStage, setPickStage] = useState<TargetPickStage>('selecting');
  const [falsifySeatIndex, setFalsifySeatIndex] = useState<number | null>(null);
  const [falsifySearch, setFalsifySearch] = useState('');
  const [dreamerPickedIds, setDreamerPickedIds] = useState<string[]>([]);

  const pickerDialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setShowing(initialPayload ?? null);
      setPlayerPickedIndices([]);
      setPlayerPickedCharIds([]);
      setPickStage('selecting');
      setFalsifySeatIndex(null);
      setFalsifySearch('');
      setDreamerPickedIds([]);
      if (initialPayload?.preset === 'pick_player') {
        setPickerMax(initialPayload.pickerMax ?? 1);
        setPickerAliveOnly(Boolean(initialPayload.pickerAliveOnly));
        setPickerPickChar(Boolean(initialPayload.pickerPickCharacter));
        setPickerCharOnly(Boolean(initialPayload.pickerCharacterOnly));
      }
    } else {
      // Clear showing + all draft selections immediately on close so zero stale cards/picks bleed across opens
      setShowing(null);
      setCustomText('');
      setPickedCharIds([]);
      setPickedSeatIndices([]);
      setPlayerPickedIndices([]);
      setPlayerPickedCharIds([]);
      setPickStage('selecting');
      setFalsifySeatIndex(null);
      setFalsifySearch('');
      setDreamerPickedIds([]);
      setPickerMax(1);
      setPickerAliveOnly(false);
      setPickerPickChar(false);
      setPickerCharOnly(false);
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

  const { minionSeats, demonSeats } = computeMagicianAwareEvilSeats(state.seats, customChars);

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
      setPickerPickChar(false);
      setPickerCharOnly(false);
    }
  };

  const exitShowing = () => {
    setPlayerPickerLock(false);
    setShowing(null);
    setPlayerPickedIndices([]);
    setPlayerPickedCharIds([]);
    setPickStage('selecting');
    setFalsifySeatIndex(null);
    setFalsifySearch('');
    setDreamerPickedIds([]);
    if (initialPayload) onClose();
  };

  // Interactive Spoiler-Free Silent Player / Character Target Picker Mode
  if (showing && showing.preset === 'pick_player') {
    const maxPicks = Math.max(1, Math.min(3, showing.pickerMax ?? pickerMax));
    const exactPicks = Boolean(showing.pickerExact) && maxPicks > 1;
    const aliveOnly = showing.pickerAliveOnly ?? pickerAliveOnly;
    const deadOnly = Boolean(showing.pickerDeadOnly);
    const excludeTravellers = Boolean(showing.pickerExcludeTravellers);
    const excludeSet = new Set(showing.pickerExcludeSeatIndices ?? []);
    const isCharOnly = Boolean(showing.pickerCharacterOnly ?? pickerCharOnly);
    const needsCharPick = isCharOnly || Boolean(showing.pickerPickCharacter ?? pickerPickChar);
    const charMax = Math.max(1, Math.min(3, showing.pickerCharMax ?? 1));
    const pickerCharacters =
      showing.pickerCharacterIds && showing.pickerCharacterIds.length > 0
        ? showing.pickerCharacterIds
            .map((id) => resolveCharacter(id, customChars))
            .filter((c): c is NonNullable<typeof c> => Boolean(c))
        : scriptChars;
    const sourceChar = showing.pickerSourceCharacterId
      ? resolveCharacter(showing.pickerSourceCharacterId, customChars)
      : undefined;
    const isLethalRole = !sourceChar || isLethalPickerRole(sourceChar.id, state.dayNumber);

    const togglePlayerTarget = (seatIdx: number) => {
      setPlayerPickedIndices((prev) => {
        if (prev.includes(seatIdx)) return prev.filter((x) => x !== seatIdx);
        if (maxPicks === 1) return [seatIdx];
        if (prev.length >= maxPicks) return [...prev.slice(1), seatIdx];
        return [...prev, seatIdx];
      });
    };

    const toggleCharacterTarget = (charId: string) => {
      setPlayerPickedCharIds((prev) => {
        if (prev.includes(charId)) return prev.filter((x) => x !== charId);
        if (charMax === 1) return [charId];
        if (prev.length >= charMax) return [...prev.slice(1), charId];
        return [...prev, charId];
      });
    };

    const playerSelectionValid = exactPicks
      ? playerPickedIndices.length === maxPicks
      : playerPickedIndices.length >= 1;
    const canConfirm =
      (isCharOnly || playerSelectionValid) &&
      (!needsCharPick || playerPickedCharIds.length >= 1);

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
              {showing.headline || (isCharOnly ? 'Choose a character' : 'Choose a player')}
            </h1>
            {!isCharOnly && (
              <p className="text-sm text-[#ABA293] tabular-nums">
                Tap{' '}
                {maxPicks === 1
                  ? '1 player'
                  : exactPicks
                    ? `${maxPicks} players (in order)`
                    : `up to ${maxPicks} players`}{' '}
                ({playerPickedIndices.length} / {maxPicks} selected)
              </p>
            )}
          </div>

          <div className="w-full max-w-xl space-y-5 my-5">
            {!isCharOnly && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {state.seats.map((s) => {
                  const disabled =
                    (aliveOnly && s.isDead) ||
                    (deadOnly && !s.isDead) ||
                    (excludeTravellers && s.isTraveller) ||
                    excludeSet.has(s.index);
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
            )}

            {needsCharPick && (
              <div className={isCharOnly ? 'space-y-2.5' : 'space-y-2.5 pt-3 border-t border-[#C8A253]/20'}>
                <div className="text-center text-xs uppercase tracking-widest text-[#D8B4FE] font-semibold">
                  {charMax > 1
                    ? `Choose up to ${charMax} Characters (${playerPickedCharIds.length} / ${charMax} selected)`
                    : `Choose 1 Character (${playerPickedCharIds.length} / 1 selected)`}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {pickerCharacters.map((ch) => {
                    const selected = playerPickedCharIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleCharacterTarget(ch.id)}
                        className={[
                          'px-3 py-2.5 rounded-xl border-2 text-left text-sm transition-colors duration-150 flex items-center justify-between gap-2',
                          selected
                            ? 'bg-[#C084FC] border-[#C084FC] text-[#0E0D12] font-bold shadow-[0_0_18px_rgba(192,132,252,0.35)]'
                            : 'bg-[#181620] border-[#C8A253]/20 text-[#F2EAD8] hover:border-[#C084FC]/60',
                        ].join(' ')}
                      >
                        <span className="truncate">{ch.name}</span>
                        {selected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
                setPlayerPickedCharIds([]);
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
    const chosenChars = playerPickedCharIds
      .map((id) => resolveCharacter(id, customChars))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const chosenChar = chosenChars[0];

    // Role-specific reminder suggestions (exclude actor-self "No Ability" unless Preacher, and exclude redundant "Dead" since lethal roles have "Mark Dead Now")
    const rawReminders: string[] = sourceChar
      ? Array.from(new Set([...sourceChar.reminders, ...(sourceChar.remindersGlobal ?? [])]))
      : [];
    const suggestedReminders = rawReminders.filter((r) => {
      const lower = r.toLowerCase();
      if (lower === 'no ability' && sourceChar?.id !== 'preacher') return false;
      if (lower === 'dead') return false;
      return true;
    });

    // Automatic Storyteller Answer Helpers (Fortune Teller, Seamstress, Goon, etc.)
    const resultHelpers: string[] = [];
    if (sourceChar?.id === 'fortuneteller' && chosenSeats.length === 2) {
      const hit = chosenSeats.some(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => {
            const l = r.label.toLowerCase();
            return l === 'red herring' || l === 'is the demon';
          })
      );
      resultHelpers.push(
        `ST Ref: ${hit ? 'YES (Demon or Red Herring selected)' : 'NO'} — adjust for Recluse/Vortox/droisoning.`
      );
    }
    if (sourceChar?.id === 'seamstress' && chosenSeats.length === 2) {
      const same = chosenSeats[0].alignment === chosenSeats[1].alignment;
      resultHelpers.push(
        `ST Ref: ${same ? 'SAME alignment' : 'DIFFERENT alignment'} — adjust for Spy/Recluse/Vortox/droisoning.`
      );
    }
    if (sourceChar?.id === 'barber' && chosenSeats.length === 2) {
      // Official Wiki: Demon MAY choose themselves to swap with a non-Demon, just NOT another Demon
      const demonCountPicked = chosenSeats.filter(
        (s) => resolveCharacter(s.characterId, customChars)?.team === 'demon'
      ).length;
      if (demonCountPicked >= 2) {
        resultHelpers.push(
          'Barber rule warning: The Demon cannot choose another Demon to swap characters!'
        );
      }
    }
    if (sourceChar?.id === 'lunatic' && (chosenSeats.length > 0 || chosenChars.length > 0)) {
      resultHelpers.push(
        'Lunatic fake attack: nobody dies from this choice — wake the real Demon and show them who the Lunatic chose!'
      );
    }
    if (sourceChar?.id === 'alhadikhia' && chosenSeats.length > 0) {
      resultHelpers.push(
        'Al-Hadikhia: Enforce absolute silence! Announce all 3 names in order; wake each silently to nod (live / resurrect) or shake (die). If all 3 choose live, all 3 die!'
      );
    }
    if (sourceChar?.id === 'fearmonger' && chosenSeats.length === 1) {
      const picked = chosenSeats[0];
      const alreadyHasFear = picked.reminders.some(
        (r) => r.label.toLowerCase() === 'fear'
      );
      resultHelpers.push(
        alreadyHasFear
          ? `Same Fear target (${picked.name}) as before — do NOT announce a new Fearmonger choice.`
          : `NEW Fear target (${picked.name}) — announce at dawn that the Fearmonger has chosen a new player!`
      );
    }
    if (
      sourceChar?.id !== 'goon' &&
      chosenSeats.some((s) => s.characterId === 'goon' && !s.isDead)
    ) {
      resultHelpers.push(
        'Goon targeted! If this is the 1st player to choose Goon tonight, attacker becomes Drunk until dusk & Goon flips to their alignment.'
      );
    }

    const matchingActingSeats = sourceChar
      ? state.seats.filter(
          (s) =>
            s.characterId === sourceChar.id ||
            s.abilityCharacterId === sourceChar.id ||
            s.perceivedCharacterId === sourceChar.id
        )
      : [];
    const actingSeat = sourceChar
      ? state.seats.find(
          (s) => s.characterId === sourceChar.id || s.abilityCharacterId === sourceChar.id
        ) ?? matchingActingSeats[0]
      : undefined;

    const drunkActingSeats = matchingActingSeats.filter(
      (s) => s.characterId === 'drunk' || s.characterId === 'marionette'
    );
    const droisonedActingSeats = matchingActingSeats.filter(
      (s) => s.characterId !== 'drunk' && s.characterId !== 'marionette' && isSeatDroisoned(s)
    );
    const vortoxAliveSober = state.seats.some(
      (s) => s.characterId === 'vortox' && !s.isDead && !isSeatDroisoned(s)
    );
    const shouldFalsify = Boolean(
      drunkActingSeats.length > 0 ||
        droisonedActingSeats.length > 0 ||
        (vortoxAliveSober && sourceChar?.team === 'townsfolk')
    );

    if (sourceChar) {
      for (const ds of drunkActingSeats) {
        const label = ds.characterId === 'marionette' ? 'the Marionette' : 'the Drunk';
        resultHelpers.unshift(
          `${ds.name} is ${label} (thinks ${sourceChar.name}) — give FALSE / arbitrary info!`
        );
      }
      for (const ps of droisonedActingSeats) {
        resultHelpers.unshift(
          `${ps.name} (${sourceChar.name}) is Drunk/Poisoned — you may give FALSE / arbitrary info!`
        );
      }
      if (vortoxAliveSober && sourceChar.team === 'townsfolk') {
        resultHelpers.unshift(
          `Vortox in play: ${sourceChar.name} (Townsfolk) MUST receive FALSE info!`
        );
      }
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
            {chosenChars.length > 0 && (
              <div className="pt-1 flex flex-wrap justify-center gap-1.5">
                {chosenChars.map((ch) => (
                  <span
                    key={ch.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#241B2F] border border-[#C084FC]/60 text-sm font-semibold text-[#D8B4FE]"
                  >
                    Character: {ch.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {resultHelpers.length > 0 && (
            <div className="space-y-1.5 text-left">
              {resultHelpers.map((h, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-[#221F2D] border border-[#C8A253]/50 px-3.5 py-2 text-xs font-semibold text-[#C8A253]"
                >
                  {h}
                </div>
              ))}
            </div>
          )}

          {sourceChar?.id === 'fearmonger' &&
            chosenSeats.length === 1 &&
            (() => {
              const oldFearEntries = state.seats
                .filter((o) => o.index !== chosenSeats[0].index)
                .flatMap((o) =>
                  o.reminders
                    .filter((r) => r.label.toLowerCase() === 'fear')
                    .map((r) => ({ seat: o, reminderId: r.id }))
                );
              if (oldFearEntries.length === 0) return null;
              return (
                <div className="flex flex-wrap justify-center gap-2">
                  {oldFearEntries.map(({ seat: oldSeat, reminderId }) => (
                    <button
                      key={reminderId}
                      type="button"
                      onClick={() =>
                        dispatch({
                          type: 'REMOVE_REMINDER',
                          seatIndex: oldSeat.index,
                          reminderId,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-[#181620] border border-[#C8A253]/50 text-xs font-semibold text-[#C8A253] hover:border-[#E02847]"
                    >
                      Clear old Fear ({oldSeat.name})
                    </button>
                  ))}
                </div>
              );
            })()}

          {sourceChar?.id === 'cerenovus' &&
            chosenSeats.length > 0 &&
            (() => {
              const chosenIdxSet = new Set(chosenSeats.map((x) => x.index));
              const prevMadSeats = state.seats.filter(
                (o) =>
                  Boolean(o.madCharacterId) &&
                  o.characterId !== 'pixie' &&
                  !chosenIdxSet.has(o.index)
              );
              if (prevMadSeats.length === 0) return null;
              return (
                <div className="flex flex-wrap justify-center gap-2">
                  {prevMadSeats.map((o) => {
                    const prevName =
                      resolveCharacter(o.madCharacterId!, customChars)?.name ?? o.madCharacterId;
                    return (
                      <button
                        key={o.index}
                        type="button"
                        onClick={() =>
                          dispatch({
                            type: 'SET_MAD_ROLE',
                            seatIndex: o.index,
                            madCharacterId: undefined,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#181620] border border-[#C084FC]/50 text-xs font-semibold text-[#D8B4FE] hover:border-[#E02847]"
                      >
                        Clear previous Mad ({o.name}: {prevName})
                      </button>
                    );
                  })}
                </div>
              );
            })()}

          {sourceChar &&
            isOncePerGamePickerRole(sourceChar.id) &&
            actingSeat &&
            (chosenSeats.length > 0 || chosenChars.length > 0) && (() => {
              const hasNoAbility = actingSeat.reminders.some(
                (r) => r.label.toLowerCase() === 'no ability'
              );
              return (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={hasNoAbility}
                    onClick={() =>
                      dispatch({
                        type: 'ADD_REMINDER',
                        seatIndex: actingSeat.index,
                        label: 'No Ability',
                        sourceCharacterId: sourceChar.id,
                      })
                    }
                    className={[
                      'px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5',
                      hasNoAbility
                        ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B]'
                        : 'bg-[#221F2D] border-[#C8A253]/60 text-[#C8A253] hover:border-[#C8A253]',
                    ].join(' ')}
                  >
                    {hasNoAbility ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>
                      {hasNoAbility
                        ? `${actingSeat.name} Marked No Ability`
                        : `Mark ${actingSeat.name} No Ability`}
                    </span>
                  </button>
                </div>
              );
            })()}

          {sourceChar?.id === 'lunatic' && (chosenSeats.length > 0 || chosenChars.length > 0) && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setShowing({
                    preset: 'selected_you',
                    headline: 'The Lunatic chose',
                    subtext: 'Show to the real Demon',
                    characterIds:
                      chosenChars.length > 0 ? chosenChars.map((c) => c.id) : ['lunatic'],
                    playerNames:
                      chosenSeats.length > 0
                        ? chosenSeats.map((s) => `#${s.index + 1} ${s.name}`)
                        : undefined,
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#d8b464]"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Show Choice to Real Demon</span>
              </button>
            </div>
          )}

          {sourceChar?.id === 'barber' && chosenSeats.length === 2 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'SWAP_CHARACTERS',
                    seatA: chosenSeats[0].index,
                    seatB: chosenSeats[1].index,
                    swapAlignments: false,
                    sourceCharacterId: 'barber',
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#241B2F] border border-[#C084FC]/70 text-xs font-bold text-[#D8B4FE] hover:border-[#C084FC]"
              >
                Swap {chosenSeats[0].name} &amp; {chosenSeats[1].name} (Keep Alignments)
              </button>
            </div>
          )}

          {isCharOnly ? (
            chosenChars.length === 0 ? (
              <div className="rounded-2xl bg-[#181620] border border-[#C8A253]/30 p-6 text-base text-[#ABA293]">
                No character selected (chose none).
              </div>
            ) : (
              <div className="space-y-3">
                {chosenChars.map((ch) => {
                  const holders = state.seats.filter(
                    (s) =>
                      s.characterId === ch.id &&
                      (sourceChar?.id !== 'philosopher' || s.index !== actingSeat?.index)
                  );
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl bg-[#181620] border-2 border-[#C084FC]/70 p-4 space-y-3 text-left"
                    >
                      <div className="font-display text-xl font-bold text-[#F2EAD8]">
                        {ch.name}
                      </div>

                      {sourceChar?.id === 'hatter' && ch.id === 'leviathan' && state.dayNumber > 5 && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                          Leviathan jinx: The Leviathan cannot enter play via Hatter after Day 5!
                        </div>
                      )}
                      {sourceChar?.id === 'hatter' && ch.id === 'legion' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                          Legion jinx: If an evil player chooses Legion via Hatter, ALL current evil players become Legion (if Legion is already in play, nothing happens).
                        </div>
                      )}
                      {sourceChar?.id === 'hatter' && ch.id === 'lilmonsta' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                          Lil&apos; Monsta jinx: The Demon also chooses a Minion to become and babysit Lil&apos; Monsta tonight.
                        </div>
                      )}

                      {sourceChar?.id === 'engineer' && ch.id === 'legion' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                          Legion jinx: Most players (including all evil players) become evil Legion!
                        </div>
                      )}
                      {sourceChar?.id === 'engineer' &&
                        state.seats.some((x) => x.characterId === 'summoner' && !x.isDead) && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                            Summoner jinx: If the living Summoner is removed from play, the Storyteller has the Summoner ability!
                          </div>
                        )}
                      {sourceChar?.id === 'philosopher' && ch.id === 'bountyhunter' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                          Bounty Hunter jinx: If the Philosopher gains the Bounty Hunter ability, a Townsfolk might turn evil!
                        </div>
                      )}
                      {sourceChar?.id === 'philosopher' && actingSeat && (() => {
                        const granted = actingSeat.abilityCharacterId === ch.id;
                        return (
                          <button
                            type="button"
                            disabled={granted}
                            onClick={() =>
                              dispatch({
                                type: 'SET_ABILITY_ROLE',
                                seatIndex: actingSeat.index,
                                abilityCharacterId: ch.id,
                              })
                            }
                            className={[
                              'px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1',
                              granted
                                ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B]'
                                : 'bg-[#13222C] border-[#38BDF8]/70 text-[#38BDF8] hover:bg-[#193040]',
                            ].join(' ')}
                          >
                            {granted ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>
                              {granted
                                ? `Granted ${ch.name} to ${actingSeat.name}`
                                : `Grant ${ch.name} to ${actingSeat.name}`}
                            </span>
                          </button>
                        );
                      })()}

                      {holders.length === 0 ? (
                        <div className="text-xs text-[#C8A253]">
                          Not in play
                          {sourceChar?.id === 'ojo'
                            ? ' — Storyteller chooses who dies tonight.'
                            : '.'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="text-xs text-[#ABA293]">In play on:</div>
                          {sourceChar?.id === 'ojo' && holders.every((h) => h.isDead) && (
                            <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/60 text-[#C8A253]">
                              Already Dead (still in play): Ojo kill sinks — NO new death tonight!
                            </div>
                          )}
                          {holders.map((h) => {
                            const remLabel =
                              sourceChar?.id === 'courtier'
                                ? 'Drunk 3'
                                : sourceChar?.id === 'philosopher'
                                  ? 'Drunk'
                                  : 'Dead';
                            const alreadyMarked = h.reminders.some(
                              (r) =>
                                r.label.toLowerCase() === remLabel.toLowerCase() &&
                                (!showing.pickerSourceCharacterId ||
                                  r.sourceCharacterId === showing.pickerSourceCharacterId)
                            );
                            return (
                              <div
                                key={h.index}
                                className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-3 space-y-2"
                              >
                                <div className="text-sm font-bold text-[#F2EAD8]">
                                  #{h.index + 1} {h.name}{' '}
                                  <span className="text-xs font-normal text-[#ABA293]">
                                    ({h.isDead ? 'Dead' : 'Alive'})
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {(sourceChar?.id === 'ojo' ||
                                    sourceChar?.id === 'courtier' ||
                                    sourceChar?.id === 'philosopher') && (
                                    <button
                                      type="button"
                                      disabled={alreadyMarked}
                                      onClick={() =>
                                        dispatch({
                                          type: 'ADD_REMINDER',
                                          seatIndex: h.index,
                                          label: remLabel,
                                          sourceCharacterId: showing.pickerSourceCharacterId,
                                        })
                                      }
                                      className={[
                                        'px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1',
                                        alreadyMarked
                                          ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B]'
                                          : 'bg-[#221F2D] border-[#C8A253]/50 text-[#F2EAD8] hover:border-[#C8A253]',
                                      ].join(' ')}
                                    >
                                      {alreadyMarked ? (
                                        <Check className="w-3.5 h-3.5" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5 text-[#C8A253]" />
                                      )}
                                      <span>
                                        {alreadyMarked ? `${remLabel} Added` : `+ ${remLabel} Reminder`}
                                      </span>
                                    </button>
                                  )}
                                  {sourceChar?.id === 'ojo' && !h.isDead && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        dispatch({ type: 'TOGGLE_DEAD', seatIndex: h.index })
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
                                      onClick={() => onInspectSeat(h.index)}
                                      className="px-3 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/40 text-xs font-semibold text-[#C8A253]"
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
                    </div>
                  );
                })}
              </div>
            )
          ) : chosenSeats.length === 0 ? (
            <div className="rounded-2xl bg-[#181620] border border-[#C8A253]/30 p-6 space-y-3 text-base text-[#ABA293]">
              <div>No player selected (chose nobody).</div>
              {sourceChar?.id === 'po' && actingSeat && (() => {
                const alreadyCharged = actingSeat.reminders.some(
                  (r) => r.sourceCharacterId === 'po' && r.label.toLowerCase().includes('3 attacks')
                );
                return (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-[#C8A253]">
                      Po chose no one — Po charges 3 Attacks for tomorrow night!
                    </div>
                    <button
                      type="button"
                      disabled={alreadyCharged}
                      onClick={() =>
                        dispatch({
                          type: 'ADD_REMINDER',
                          seatIndex: actingSeat.index,
                          label: '3 Attacks',
                          sourceCharacterId: 'po',
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#221F2D] border border-[#C8A253]/60 text-xs font-bold text-[#C8A253] disabled:opacity-50"
                    >
                      {alreadyCharged
                        ? `3 Attacks Charged on ${actingSeat.name}`
                        : `+ Charge 3 Attacks on ${actingSeat.name}`}
                    </button>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="space-y-3">
              {chosenSeats.map((s, orderIdx) => {
                const targetChar = resolveCharacter(s.characterId, customChars);
                const isDemonTarget =
                  targetChar?.team === 'demon' ||
                  s.reminders.some((r) => r.label.toLowerCase() === 'is the demon');
                const villageIdiotCount = state.seats.filter(
                  (x) => x.characterId === 'villageidiot'
                ).length;
                const pitHagVillageIdiotAllowed =
                  sourceChar?.id === 'pithag' &&
                  chosenChar?.id === 'villageidiot' &&
                  villageIdiotCount > 0 &&
                  villageIdiotCount < 3;
                const pitHagInPlay =
                  sourceChar?.id === 'pithag' &&
                  chosenChar &&
                  !pitHagVillageIdiotAllowed &&
                  state.seats.some((x) => x.characterId === chosenChar.id);
                const pitHagLeviathanBlocked =
                  sourceChar?.id === 'pithag' &&
                  chosenChar?.id === 'leviathan' &&
                  state.dayNumber > 5;
                const pitHagHereticBlocked =
                  sourceChar?.id === 'pithag' && chosenChar?.id === 'heretic';
                const pitHagEvilNoFlipJinx =
                  sourceChar?.id === 'pithag' &&
                  s.alignment === 'evil' &&
                  chosenChar !== undefined &&
                  ['cultleader', 'goon', 'ogre', 'politician'].includes(chosenChar.id);
                const summonerInPlayDemon =
                  sourceChar?.id === 'summoner' &&
                  chosenChar !== undefined &&
                  state.seats.some((x) => x.characterId === chosenChar.id);
                const fangGuUsedOnce = state.seats.some((x) =>
                  x.reminders.some(
                    (r) => r.label.toLowerCase() === 'once' && r.sourceCharacterId === 'fanggu'
                  )
                );
                const fangGuCanJump =
                  sourceChar?.id === 'fanggu' &&
                  targetChar?.team === 'outsider' &&
                  !s.isDead &&
                  !fangGuUsedOnce &&
                  actingSeat !== undefined &&
                  actingSeat.index !== s.index;
                const fangGuHasScarletWoman = state.seats.some(
                  (x) => x.characterId === 'scarletwoman' && !x.isDead && !isSeatDroisoned(x)
                );
                const isImpSelfKill =
                  sourceChar?.id === 'imp' &&
                  actingSeat !== undefined &&
                  s.index === actingSeat.index &&
                  !s.isDead;
                const aliveMinionsForStarpass = isImpSelfKill
                  ? state.seats.filter(
                      (x) =>
                        x.index !== actingSeat.index &&
                        !x.isDead &&
                        resolveCharacter(x.characterId, customChars)?.team === 'minion'
                    )
                  : [];
                const aliveNonTravsForStarpass = state.seats.filter(
                  (x) => !x.isDead && !x.isTraveller
                ).length;
                const swMustReceiveStarpass =
                  aliveNonTravsForStarpass >= 5 &&
                  aliveMinionsForStarpass.some(
                    (x) => x.characterId === 'scarletwoman' && !isSeatDroisoned(x)
                  );
                const gamblerCorrect =
                  sourceChar?.id === 'gambler' && chosenChar
                    ? chosenChar.id === s.characterId
                    : null;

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

                    {/* Role-specific target callouts */}
                    {gamblerCorrect !== null && (
                      <div
                        className={[
                          'rounded-lg px-3 py-1.5 text-xs font-semibold border',
                          gamblerCorrect
                            ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B]'
                            : 'bg-[#2A1118] border-[#E02847]/60 text-[#E02847]',
                        ].join(' ')}
                      >
                        {gamblerCorrect
                          ? 'ST Ref: CORRECT guess — Gambler lives (adjust for Spy/Recluse/droisoning).'
                          : 'ST Ref: WRONG guess — Gambler dies tonight (adjust for Spy/Recluse/droisoning).'}
                        {chosenChar && s.perceivedCharacterId === chosenChar.id && (
                          <div className="mt-1 text-[#C8A253]">
                            Note: {s.name} thinks they are {chosenChar.name}, but is truly{' '}
                            {targetChar?.name ?? s.characterId}!
                          </div>
                        )}
                        {(s.characterId === 'recluse' || s.characterId === 'spy') && (
                          <div className="mt-1 text-[#C8A253]">
                            Misregistration: {targetChar?.name ?? s.characterId} may register as another character (even if dead) — ST discretion.
                          </div>
                        )}
                      </div>
                    )}
                    {pitHagInPlay && chosenChar && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        {chosenChar.name} is already in play — Pit-Hag makes no change!
                      </div>
                    )}
                    {pitHagVillageIdiotAllowed && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                        Village Idiot jinx: up to 3 Village Idiots may be in play ({villageIdiotCount}/3 currently) — Pit-Hag can create an extra copy (the drunk copy may change).
                      </div>
                    )}
                    {pitHagLeviathanBlocked && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        Leviathan jinx: After Day 5, the Pit-Hag cannot choose Leviathan!
                      </div>
                    )}
                    {pitHagHereticBlocked && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        Heretic jinx: The Pit-Hag cannot create a Heretic!
                      </div>
                    )}
                    {pitHagEvilNoFlipJinx && chosenChar && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                        Pit-Hag + {chosenChar.name} jinx: Because {s.name} is Evil, they cannot turn good due to their own ability.
                      </div>
                    )}
                    {sourceChar?.id === 'summoner' && chosenChar && (
                      <>
                        {summonerInPlayDemon && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                            Summoner jinx: Cannot create an already in-play Demon ({chosenChar.name})!
                          </div>
                        )}
                        {chosenChar.id === 'zombuul' && s.isDead && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                            Zombuul jinx: Turning dead {s.name} into Zombuul treats them as a Zombuul that has already died once!
                          </div>
                        )}
                        {chosenChar.id === 'legion' && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                            Legion jinx: Most players (including all evil players) become evil Legion.
                          </div>
                        )}
                        {chosenChar.id === 'lordoftyphon' && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                            Lord of Typhon jinx: Must neighbor a Minion; the other neighbor becomes a not-in-play evil Minion.
                          </div>
                        )}
                        {chosenChar.id === 'kazali' && (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                            Kazali jinx: No extra Minions are created when summoned.
                          </div>
                        )}
                      </>
                    )}
                    {sourceChar?.id === 'pithag' && chosenChar?.id === 'damsel' && !pitHagInPlay && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                        Damsel jinx: Storyteller chooses which player becomes the Damsel (not necessarily {s.name}).
                      </div>
                    )}
                    {sourceChar?.id === 'pithag' &&
                      !pitHagInPlay &&
                      !pitHagLeviathanBlocked &&
                      chosenChar?.team === 'demon' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253]">
                          Demon created! Deaths tonight are ARBITRARY (Storyteller chooses any number of deaths, including 0).
                        </div>
                      )}
                    {fangGuCanJump && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/70 text-[#F2EAD8] space-y-1">
                        <div className="text-[#E02847]">
                          Fang Gu Jump! {s.name} is an Outsider — {s.name} becomes an Evil Fang Gu &amp; {actingSeat.name} dies instead!
                        </div>
                        {fangGuHasScarletWoman && (
                          <div className="text-[#C8A253]">
                            Scarlet Woman jinx: Scarlet Woman does NOT become Fang Gu when Fang Gu jumps to an Outsider.
                          </div>
                        )}
                      </div>
                    )}
                    {isImpSelfKill && (
                      <div className="rounded-lg px-3 py-2 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/70 text-[#F2EAD8] space-y-2">
                        <div className="text-[#E02847]">
                          Imp Starpass! {s.name} chose themselves — a living Minion becomes the new Imp!
                        </div>
                        {swMustReceiveStarpass && (
                          <div className="text-[#C8A253]">
                            Scarlet Woman active ({aliveNonTravsForStarpass} non-Travellers alive): Scarlet Woman MUST receive the Imp!
                          </div>
                        )}
                        {aliveMinionsForStarpass.length === 0 ? (
                          <div className="text-[#ABA293]">
                            No living Minions to starpass to — if Imp dies, Good wins!
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {aliveMinionsForStarpass.map((m) => (
                              <button
                                key={m.index}
                                type="button"
                                onClick={() =>
                                  dispatch({
                                    type: 'IMP_STARPASS',
                                    oldDemonIndex: actingSeat.index,
                                    newDemonIndex: m.index,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold hover:bg-[#c81f3b]"
                              >
                                Starpass Imp to {m.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {sourceChar?.id === 'kazali' && state.dayNumber === 1 && (() => {
                      const kazNotes: string[] = [];
                      if (
                        s.characterId === 'king' &&
                        state.seats.some((x) => x.characterId === 'choirboy')
                      ) {
                        kazNotes.push(
                          'Choirboy jinx: Kazali CANNOT choose the King to become a Minion while Choirboy is in play!'
                        );
                      }
                      if (
                        s.characterId === 'damsel' &&
                        state.seats.some((x) => x.characterId === 'huntsman')
                      ) {
                        kazNotes.push(
                          'Huntsman jinx: If Kazali turns Damsel into a Minion while Huntsman is in play, a good player becomes the Damsel!'
                        );
                      }
                      if (s.characterId === 'bountyhunter') {
                        kazNotes.push(
                          'Bounty Hunter jinx: If Kazali turns Bounty Hunter into a Minion, an evil Townsfolk is NOT created!'
                        );
                      }
                      if (s.characterId === 'soldier' || s.characterId === 'goon') {
                        kazNotes.push(
                          `Kazali jinx: Kazali CAN choose ${targetChar?.name ?? s.characterId} to become an evil Minion.`
                        );
                      }
                      if (kazNotes.length === 0) return null;
                      return (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253] space-y-1">
                          {kazNotes.map((kn, idx) => (
                            <div key={idx}>{kn}</div>
                          ))}
                        </div>
                      );
                    })()}
                    {sourceChar?.id === 'lilmonsta' && (() => {
                      const oldHolders = state.seats
                        .filter((o) => o.index !== s.index)
                        .flatMap((o) =>
                          o.reminders
                            .filter((r) => r.label.toLowerCase() === 'is the demon')
                            .map((r) => ({ seat: o, reminderId: r.id }))
                        );
                      const alreadyHolder = s.reminders.some(
                        (r) => r.label.toLowerCase() === 'is the demon'
                      );
                      if (oldHolders.length === 0 || alreadyHolder) return null;
                      return (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              for (const oh of oldHolders) {
                                dispatch({
                                  type: 'REMOVE_REMINDER',
                                  seatIndex: oh.seat.index,
                                  reminderId: oh.reminderId,
                                });
                              }
                              dispatch({
                                type: 'ADD_REMINDER',
                                seatIndex: s.index,
                                label: 'Is the Demon',
                                sourceCharacterId: 'lilmonsta',
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold hover:bg-[#c81f3b]"
                          >
                            Move &quot;Is the Demon&quot; to {s.name}
                          </button>
                        </div>
                      );
                    })()}
                    {sourceChar?.id === 'assassin' && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        Assassin bypasses ALL death protection (Soldier, Monk, Innkeeper, Sailor, Fool, Tea Lady)!
                      </div>
                    )}
                    {isLethalRole &&
                      sourceChar?.id !== 'assassin' &&
                      sourceChar?.id !== 'gambler' &&
                      !s.isDead && (() => {
                        const protNotes: string[] = [];
                        if (s.characterId === 'mayor' && !isSeatDroisoned(s)) {
                          protNotes.push(
                            'Mayor bounce: Mayor might not die at night — Storyteller may kill another player instead!'
                          );
                        }
                        if (s.characterId === 'soldier' && !isSeatDroisoned(s) && sourceChar?.team === 'demon') {
                          protNotes.push('Soldier: safe from the Demon (does not die while sober/healthy)!');
                        }
                        if (s.characterId === 'sailor' && !isSeatDroisoned(s)) {
                          protNotes.push('Sailor: cannot die while sober & healthy!');
                        }
                        if (
                          s.characterId === 'fool' &&
                          !isSeatDroisoned(s) &&
                          !s.reminders.some((r) => r.label.toLowerCase() === 'no ability')
                        ) {
                          protNotes.push('Fool: survives their 1st death (mark No Ability instead of Dead)!');
                        }
                        if (
                          s.reminders.some((r) =>
                            r.label.toLowerCase().includes('stormcaught')
                          )
                        ) {
                          protNotes.push(
                            'Stormcaught: can ONLY die by execution (immune to night deaths)!'
                          );
                        }
                        if (
                          s.reminders.some((r) => {
                            const l = r.label.toLowerCase();
                            return l.includes('safe') || l.includes('protected') || l.includes('cannot die');
                          })
                        ) {
                          protNotes.push(`${s.name} carries a protection reminder (Safe / Protected / Cannot Die)!`);
                        }
                        if (protNotes.length === 0) return null;
                        return (
                          <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/70 text-[#C8A253] space-y-1">
                            {protNotes.map((pn, idx) => (
                              <div key={idx}>{pn}</div>
                            ))}
                          </div>
                        );
                      })()}
                    {sourceChar?.id === 'sailor' && actingSeat && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/60 text-[#C8A253] space-y-1.5">
                        <div>
                          ST Ref: Make either Sailor or {s.name} Drunk until dusk
                          {s.alignment === 'evil' ? ' (target is Evil — usually make Sailor Drunk!)' : '.'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            dispatch({
                              type: 'ADD_REMINDER',
                              seatIndex: actingSeat.index,
                              label: 'Drunk',
                              sourceCharacterId: 'sailor',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#181620] border border-[#C8A253]/50 text-[11px] font-bold text-[#F2EAD8] hover:border-[#C8A253]"
                        >
                          + Drunk on {actingSeat.name}
                        </button>
                      </div>
                    )}
                    {sourceChar?.id === 'innkeeper' && orderIdx === 0 && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/50 text-[#C8A253]">
                        ST Ref: Mark BOTH chosen players Safe tonight, and mark 1 of them Drunk until dusk.
                      </div>
                    )}
                    {sourceChar?.id === 'professor' &&
                      s.isDead &&
                      targetChar &&
                      targetChar.team !== 'townsfolk' && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                          ST Ref: {s.name} is NOT a Townsfolk ({targetChar.team}) — Professor fails (no resurrection)!
                        </div>
                      )}
                    {sourceChar?.id === 'snakecharmer' && isDemonTarget && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        DEMON HIT! Swap Snake Charmer &amp; Demon characters and alignments (new Demon is poisoned).
                      </div>
                    )}
                    {sourceChar?.id === 'exorcist' && isDemonTarget && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/60 text-[#C8A253]">
                        DEMON HIT! Wake Demon, show Exorcist token &amp; point to Exorcist — Demon does NOT kill tonight.
                      </div>
                    )}
                    {sourceChar?.id === 'huntsman' && s.characterId === 'damsel' && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#16231D] border border-[#2E9E6B]/60 text-[#2E9E6B]">
                        DAMSEL FOUND! Change Damsel into a not-in-play Townsfolk &amp; wake them.
                      </div>
                    )}
                    {sourceChar?.id === 'lycanthrope' && (() => {
                      const isFauxPaw = s.reminders.some((r) =>
                        r.label.toLowerCase().includes('faux paw')
                      );
                      const kills = s.alignment === 'good' && !isFauxPaw;
                      return (
                        <div
                          className={[
                            'rounded-lg px-3 py-1.5 text-xs font-semibold border',
                            kills
                              ? 'bg-[#2A1118] border-[#E02847]/60 text-[#E02847]'
                              : 'bg-[#221F2D] border-[#C8A253]/60 text-[#C8A253]',
                          ].join(' ')}
                        >
                          {kills
                            ? `ST Ref: ${s.name} is Good — ${s.name} dies tonight and the Demon does NOT kill tonight!`
                            : `ST Ref: ${s.name} is ${isFauxPaw ? 'Faux Paw (registers Evil)' : 'Evil'} — Lycanthrope does NOT kill tonight (Demon kills normally).`}
                        </div>
                      );
                    })()}
                    {sourceChar?.id === 'preacher' &&
                      (targetChar?.team === 'minion' || s.characterId === 'legion') && (
                        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/60 text-[#C8A253] space-y-1">
                          <div>
                            {s.characterId === 'legion'
                              ? 'Legion jinx: Legion keeps their ability, but Preacher might learn they are Legion.'
                              : 'MINION HIT! Mark At a Sermon / No Ability and wake Minion to show Preacher token.'}
                          </div>
                          {s.characterId === 'organgrinder' && (
                            <div className="text-[#F2EAD8]">
                              Organ Grinder jinx: Organ Grinder keeps eyes-closed voting, but Preacher keeps eyes open when voting!
                            </div>
                          )}
                          {s.characterId === 'summoner' && (
                            <div className="text-[#F2EAD8]">
                              Summoner jinx: If living Summoner has no ability, the Storyteller has the Summoner ability!
                            </div>
                          )}
                          {s.characterId === 'vizier' && (
                            <div className="text-[#F2EAD8]">
                              Vizier jinx: Vizier learns they lost their ability, and still cannot die during the day!
                            </div>
                          )}
                        </div>
                      )}
                    {sourceChar?.id === 'ogre' && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/50 text-[#C8A253] space-y-1">
                        <div>
                          ST Ref: {s.name} is {s.alignment === 'evil' ? 'Evil' : 'Good'} — Ogre becomes{' '}
                          {s.alignment === 'evil' ? 'Evil' : 'Good'} (even if droisoned).
                        </div>
                        {s.characterId === 'recluse' && (
                          <div className="text-[#F2EAD8]">
                            Recluse + Ogre jinx: If Recluse registers as evil to Ogre, Ogre learns that they are evil.
                          </div>
                        )}
                        {s.characterId === 'spy' && (
                          <div className="text-[#F2EAD8]">
                            Spy + Ogre jinx: The Spy MUST register as evil to the Ogre.
                          </div>
                        )}
                      </div>
                    )}
                    {sourceChar?.id === 'acrobat' && (() => {
                      const targetDroisoned =
                        isSeatDroisoned(s) ||
                        s.characterId === 'drunk' ||
                        s.characterId === 'marionette';
                      return (
                        <div
                          className={[
                            'rounded-lg px-3 py-1.5 text-xs font-semibold border',
                            targetDroisoned
                              ? 'bg-[#2A1118] border-[#E02847]/60 text-[#E02847]'
                              : 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B]',
                          ].join(' ')}
                        >
                          {targetDroisoned
                            ? `ST Ref: ${s.name} is currently droisoned — Acrobat dies tonight!`
                            : `ST Ref: ${s.name} is currently sober & healthy (re-check if droisoned later tonight).`}
                        </div>
                      );
                    })()}
                    {sourceChar?.id === 'dreamer' && targetChar && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/50 text-[#C8A253] space-y-1">
                        <div>
                          ST Ref: True role is {targetChar.name} ({targetChar.team}) — show 1 Good &amp; 1 Evil character (1 correct).
                        </div>
                        {(s.characterId === 'spy' || s.characterId === 'recluse') && (
                          <div className="text-[#F2EAD8]">
                            Misregistration: {targetChar.name} may register as the opposite alignment &amp; another character.
                          </div>
                        )}
                      </div>
                    )}
                    {sourceChar?.id === 'villageidiot' && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/50 text-[#C8A253]">
                        ST Ref: {s.name} is {s.alignment === 'evil' ? 'Evil' : 'Good'} (adjust if this Village Idiot is the Drunk copy / Recluse / Spy / Vortox).
                      </div>
                    )}
                    {((sourceChar?.id === 'exorcist' &&
                      s.reminders.some(
                        (r) =>
                          r.sourceCharacterId === 'exorcist' &&
                          r.label.toLowerCase() === 'chosen'
                      )) ||
                      (sourceChar?.id === 'devilsadvocate' &&
                        s.reminders.some(
                          (r) =>
                            r.sourceCharacterId === 'devilsadvocate' &&
                            r.label.toLowerCase().includes('survives')
                        ))) && (
                      <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#2A1118] border border-[#E02847]/60 text-[#E02847]">
                        Warning: {s.name} already carries last night&apos;s reminder — must choose a different player!
                      </div>
                    )}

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
                      {/* Pit-Hag one-tap character swap (preserving alignment) */}
                      {sourceChar?.id === 'pithag' && chosenChar && (
                        <>
                          <button
                            type="button"
                            disabled={
                              s.characterId === chosenChar.id ||
                              pitHagHereticBlocked ||
                              pitHagLeviathanBlocked
                            }
                            onClick={() =>
                              dispatch({
                                type: 'CHANGE_SEAT_ROLE',
                                seatIndex: s.index,
                                characterId: chosenChar.id,
                                resetAlignment: false,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#241B2F] border border-[#C084FC]/70 text-xs font-semibold text-[#D8B4FE] hover:border-[#C084FC] disabled:opacity-50"
                          >
                            {s.characterId === chosenChar.id
                              ? `Changed to ${chosenChar.name}`
                              : `Change to ${chosenChar.name}`}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'you_are',
                                headline: 'You are',
                                characterIds: [chosenChar.id],
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show Card to {s.name}</span>
                          </button>
                        </>
                      )}

                      {/* Summoner one-tap Make Evil <Demon> */}
                      {sourceChar?.id === 'summoner' && chosenChar && (
                        <>
                          <button
                            type="button"
                            disabled={s.characterId === chosenChar.id && s.alignment === 'evil'}
                            onClick={() =>
                              dispatch({
                                type: 'CHANGE_SEAT_ROLE',
                                seatIndex: s.index,
                                characterId: chosenChar.id,
                                resetAlignment: true,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#2A1118] border border-[#E02847]/70 text-xs font-bold text-[#F2EAD8] hover:bg-[#E02847]/30 disabled:opacity-50"
                          >
                            {s.characterId === chosenChar.id && s.alignment === 'evil'
                              ? `Evil ${chosenChar.name} Set`
                              : `Make Evil ${chosenChar.name}`}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'you_are',
                                headline: 'You are',
                                subtext: 'You are Evil',
                                characterIds: [chosenChar.id],
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show Card to {s.name}</span>
                          </button>
                        </>
                      )}

                      {/* Gambler wrong-guess one-tap Mark Gambler Dead */}
                      {sourceChar?.id === 'gambler' &&
                        gamblerCorrect === false &&
                        actingSeat &&
                        !actingSeat.isDead && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatch({ type: 'TOGGLE_DEAD', seatIndex: actingSeat.index })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Skull className="w-3.5 h-3.5" />
                            <span>Mark {actingSeat.name} Dead</span>
                          </button>
                        )}

                      {/* Cerenovus / generic Player + Character one-tap Set Mad & Show Card */}
                      {chosenChar &&
                        sourceChar?.id !== 'pithag' &&
                        sourceChar?.id !== 'gambler' &&
                        sourceChar?.id !== 'summoner' && (() => {
                          const madSet = s.madCharacterId === chosenChar.id;
                          return (
                            <>
                              <button
                                type="button"
                                disabled={madSet}
                                onClick={() =>
                                  dispatch({
                                    type: 'SET_MAD_ROLE',
                                    seatIndex: s.index,
                                    madCharacterId: chosenChar.id,
                                  })
                                }
                                className={[
                                  'px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors',
                                  madSet
                                    ? 'bg-[#16231D] border-[#2E9E6B]/60 text-[#2E9E6B] cursor-default'
                                    : 'bg-[#241B2F] border-[#C084FC]/70 text-[#D8B4FE] hover:border-[#C084FC]',
                                ].join(' ')}
                              >
                                {madSet ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {madSet
                                    ? `Mad as ${chosenChar.name} Set`
                                    : `Set Mad as ${chosenChar.name}`}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowing({
                                    preset: 'selected_you',
                                    headline: 'This character selected you',
                                    subtext: `You are mad that you are ${chosenChar.name}`,
                                    characterIds: sourceChar
                                      ? [sourceChar.id, chosenChar.id]
                                      : [chosenChar.id],
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Show Card to {s.name}</span>
                              </button>
                            </>
                          );
                        })()}

                      {/* Ravenkeeper one-tap show target character + Falsify / Other Character picker */}
                      {sourceChar?.id === 'ravenkeeper' && targetChar && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'this_player_is',
                                headline: 'This player is',
                                playerNames: [`#${s.index + 1} ${s.name}`],
                                characterIds: [targetChar.id],
                              })
                            }
                            className={[
                              'px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors',
                              shouldFalsify
                                ? 'bg-[#181620] border border-[#C8A253]/40 text-[#ABA293] hover:text-[#F2EAD8]'
                                : 'bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464]',
                            ].join(' ')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show &quot;{targetChar.name}&quot; Card</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFalsifySearch('');
                              setFalsifySeatIndex(falsifySeatIndex === s.index ? null : s.index);
                            }}
                            className={[
                              'px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors',
                              shouldFalsify
                                ? 'bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464]'
                                : 'bg-[#221F2D] border border-[#C8A253]/45 text-[#C8A253] hover:border-[#C8A253]',
                            ].join(' ')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show False / Other Character</span>
                          </button>
                        </>
                      )}

                      {/* Dreamer 2-role card picker (supports true+false or 2 false roles when droisoned/Vortox) */}
                      {sourceChar?.id === 'dreamer' && targetChar && (
                        <button
                          type="button"
                          onClick={() => {
                            setFalsifySearch('');
                            if (falsifySeatIndex === s.index) {
                              setFalsifySeatIndex(null);
                            } else {
                              setDreamerPickedIds(shouldFalsify ? [] : [targetChar.id]);
                              setFalsifySeatIndex(s.index);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show Dreamer Card</span>
                        </button>
                      )}

                      {/* Preacher one-tap Show Card to hit Minion */}
                      {sourceChar?.id === 'preacher' && targetChar?.team === 'minion' && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowing({
                              preset: 'selected_you',
                              headline: 'This character selected you',
                              subtext: 'You have no ability',
                              characterIds: ['preacher'],
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show Preacher Card to {s.name}</span>
                        </button>
                      )}

                      {/* Harlot one-tap show target character + Falsify / Other Character picker */}
                      {sourceChar?.id === 'harlot' && targetChar && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'this_player_is',
                                headline: 'This player is',
                                subtext: 'Show to Harlot if target agreed (both might die)',
                                playerNames: [`#${s.index + 1} ${s.name}`],
                                characterIds: [targetChar.id],
                              })
                            }
                            className={[
                              'px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors',
                              shouldFalsify
                                ? 'bg-[#181620] border border-[#C8A253]/40 text-[#ABA293] hover:text-[#F2EAD8]'
                                : 'bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464]',
                            ].join(' ')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show &quot;{targetChar.name}&quot; to Harlot</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFalsifySearch('');
                              setFalsifySeatIndex(falsifySeatIndex === s.index ? null : s.index);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#221F2D] border border-[#C8A253]/45 text-xs font-bold text-[#C8A253] inline-flex items-center gap-1 hover:border-[#C8A253]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show False / Other Character</span>
                          </button>
                        </>
                      )}

                      {/* Inline Falsify / Dreamer Character Picker */}
                      {falsifySeatIndex === s.index &&
                        (sourceChar?.id === 'ravenkeeper' ||
                          sourceChar?.id === 'harlot' ||
                          sourceChar?.id === 'dreamer') && (() => {
                          const isDreamer = sourceChar.id === 'dreamer';
                          const q = falsifySearch.trim().toLowerCase();
                          const choices = scriptChars.filter(
                            (c) =>
                              !q ||
                              c.name.toLowerCase().includes(q) ||
                              c.team.toLowerCase().includes(q)
                          );
                          return (
                            <div className="w-full mt-2 rounded-xl bg-[#0E0D12] border border-[#C8A253]/45 p-3 space-y-2.5 text-left">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#C8A253]">
                                  {isDreamer
                                    ? `Pick 2 roles to show Dreamer (${dreamerPickedIds.length}/2):`
                                    : `Pick character card to show for #${s.index + 1} ${s.name}:`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setFalsifySeatIndex(null)}
                                  className="text-xs text-[#ABA293] hover:text-[#F2EAD8]"
                                >
                                  Close
                                </button>
                              </div>
                              <input
                                type="text"
                                value={falsifySearch}
                                onChange={(e) => setFalsifySearch(e.target.value)}
                                placeholder="Filter script characters..."
                                className="w-full rounded-lg bg-[#181620] border border-[#C8A253]/25 px-2.5 py-1.5 text-xs text-[#F2EAD8] focus:outline-none focus:border-[#C8A253]"
                              />
                              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                                {choices.map((c) => {
                                  const isTrueRole = c.id === targetChar?.id;
                                  const isPicked = isDreamer && dreamerPickedIds.includes(c.id);
                                  return (
                                    <button
                                      key={c.id}
                                      type="button"
                                      onClick={() => {
                                        if (isDreamer) {
                                          setDreamerPickedIds((prev) =>
                                            prev.includes(c.id)
                                              ? prev.filter((x) => x !== c.id)
                                              : prev.length >= 2
                                                ? [prev[1], c.id]
                                                : [...prev, c.id]
                                          );
                                        } else {
                                          setFalsifySeatIndex(null);
                                          setShowing({
                                            preset: 'this_player_is',
                                            headline: 'This player is',
                                            subtext:
                                              sourceChar.id === 'harlot'
                                                ? 'Show to Harlot if target agreed (both might die)'
                                                : undefined,
                                            playerNames: [`#${s.index + 1} ${s.name}`],
                                            characterIds: [c.id],
                                          });
                                        }
                                      }}
                                      className={[
                                        'px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors',
                                        isPicked
                                          ? 'bg-[#C8A253]/25 border-[#C8A253] text-[#F2EAD8] font-bold'
                                          : isTrueRole
                                            ? 'bg-[#181620] border-[#4B8BF5]/50 text-[#F2EAD8]'
                                            : 'bg-[#181620] border-[#C8A253]/20 text-[#F2EAD8] hover:border-[#C8A253]',
                                      ].join(' ')}
                                    >
                                      <span style={{ color: TEAM_COLORS[c.team] }}>{c.name}</span>
                                      {isTrueRole && (
                                        <span className="ml-1 text-[10px] text-[#ABA293]">(True)</span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              {isDreamer && (
                                <button
                                  type="button"
                                  disabled={dreamerPickedIds.length !== 2}
                                  onClick={() => {
                                    const ids = [...dreamerPickedIds];
                                    setFalsifySeatIndex(null);
                                    setShowing({
                                      preset: 'this_player_is',
                                      headline: 'This player is one of these',
                                      playerNames: [`#${s.index + 1} ${s.name}`],
                                      characterIds: ids,
                                    });
                                  }}
                                  className="w-full py-2 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold disabled:opacity-40 hover:bg-[#d8b464]"
                                >
                                  Show 2-Role Card
                                </button>
                              )}
                            </div>
                          );
                        })()}

                      {/* Nightwatchman one-tap Show Card to target */}
                      {sourceChar?.id === 'nightwatchman' && actingSeat && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowing({
                              preset: 'this_player_is',
                              headline: 'This player is',
                              playerNames: [`#${actingSeat.index + 1} ${actingSeat.name}`],
                              characterIds: ['nightwatchman'],
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show Nightwatchman Card to {s.name}</span>
                        </button>
                      )}

                      {/* Professor one-tap Revive dead Townsfolk */}
                      {sourceChar?.id === 'professor' &&
                        s.isDead &&
                        targetChar?.team === 'townsfolk' && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatch({ type: 'TOGGLE_DEAD', seatIndex: s.index })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#2E9E6B] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Revive {s.name}</span>
                          </button>
                        )}

                      {/* Fang Gu one-tap Jump to Outsider + Show Card */}
                      {fangGuCanJump && actingSeat && (
                        <button
                          type="button"
                          onClick={() =>
                            dispatch({
                              type: 'FANG_GU_JUMP',
                              oldDemonIndex: actingSeat.index,
                              newDemonIndex: s.index,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold"
                        >
                          Jump Fang Gu to {s.name}
                        </button>
                      )}
                      {sourceChar?.id === 'fanggu' &&
                        s.characterId === 'fanggu' &&
                        fangGuUsedOnce && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'you_are',
                                headline: 'You are',
                                subtext: 'You are Evil',
                                characterIds: ['fanggu'],
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show &quot;You are Evil Fang Gu&quot; Card</span>
                          </button>
                        )}

                      {/* Snake Charmer one-tap swap with Demon (+ Poison) */}
                      {sourceChar?.id === 'snakecharmer' &&
                        isDemonTarget &&
                        actingSeat &&
                        actingSeat.index !== s.index && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatch({
                                type: 'SWAP_CHARACTERS',
                                seatA: actingSeat.index,
                                seatB: s.index,
                                swapAlignments: true,
                                poisonSeatB: true,
                                sourceCharacterId: 'snakecharmer',
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold"
                          >
                            Swap with Demon (+ Poison)
                          </button>
                        )}

                      {/* Ogre one-tap flip Evil if target is Evil */}
                      {sourceChar?.id === 'ogre' &&
                        s.alignment === 'evil' &&
                        actingSeat &&
                        actingSeat.alignment !== 'evil' && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatch({
                                type: 'FLIP_ALIGNMENT',
                                seatIndex: actingSeat.index,
                                alignment: 'evil',
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#E02847] text-white text-xs font-bold"
                          >
                            Make {actingSeat.name} Evil
                          </button>
                        )}

                      {/* Harpy one-tap Show Card to 1st player */}
                      {sourceChar?.id === 'harpy' &&
                        orderIdx === 0 &&
                        chosenSeats.length === 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowing({
                                preset: 'selected_you',
                                headline: 'This character selected you',
                                subtext: 'Tomorrow, you are mad this player is Evil',
                                characterIds: ['harpy'],
                                playerNames: [
                                  `#${chosenSeats[1].index + 1} ${chosenSeats[1].name}`,
                                ],
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#C8A253] text-[#0E0D12] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#d8b464]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Show Harpy Card to {s.name}</span>
                          </button>
                        )}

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

                      {!s.isDead && isLethalRole && sourceChar?.id !== 'gambler' && (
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
            {returnToNightOrder
              ? 'Done — Return to Night Order'
              : initialPayload
                ? 'Done — Return to Grimoire'
                : 'Done — Back to Flash Cards'}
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
          <span>
            {returnToNightOrder
              ? 'Tap anywhere to return to Night Order'
              : 'Tap anywhere to dismiss'}
          </span>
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
      setPlayerPickedCharIds([]);
      setPickStage('selecting');
      setShowing({
        preset: 'pick_player',
        headline:
          customText.trim() ||
          (pickerCharOnly
            ? 'Choose a character'
            : pickerPickChar
              ? 'Choose a player & a character'
              : 'Choose who dies tonight'),
        pickerMax,
        pickerAliveOnly,
        pickerPickCharacter: pickerPickChar,
        pickerCharacterOnly: pickerCharOnly,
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
                  <label className="inline-flex items-center gap-2 text-xs text-[#F2EAD8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pickerPickChar}
                      onChange={(e) => {
                        setPickerPickChar(e.target.checked);
                        if (e.target.checked) setPickerCharOnly(false);
                      }}
                      className="accent-[#C084FC] w-3.5 h-3.5"
                    />
                    <span>Also pick a character (e.g. Cerenovus / Pit-Hag)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-[#F2EAD8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pickerCharOnly}
                      onChange={(e) => {
                        setPickerCharOnly(e.target.checked);
                        if (e.target.checked) setPickerPickChar(false);
                      }}
                      className="accent-[#38BDF8] w-3.5 h-3.5"
                    />
                    <span>Character only (e.g. Ojo / Philosopher / Courtier)</span>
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
