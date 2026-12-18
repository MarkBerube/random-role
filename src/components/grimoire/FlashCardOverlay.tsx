import { useEffect, useState } from 'react';
import { X, Eye } from 'lucide-react';
import type { FlashCardPayload, FlashCardPreset } from '../../types/botc';
import { resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { CharacterSigil, TEAM_COLORS } from '../icons/CharacterSigil';
import { ModalSheet } from '../ui/ModalSheet';

interface FlashCardOverlayProps {
  open: boolean;
  initialPayload?: FlashCardPayload | null;
  onClose: () => void;
}

const PRESETS: { id: FlashCardPreset; label: string; headline: string }[] = [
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

export function FlashCardOverlay({ open, initialPayload, onClose }: FlashCardOverlayProps) {
  const { state } = useGame();
  const [showing, setShowing] = useState<FlashCardPayload | null>(initialPayload ?? null);
  const [preset, setPreset] = useState<FlashCardPreset>('bluffs');
  const [customText, setCustomText] = useState('');
  const [pickedCharIds, setPickedCharIds] = useState<string[]>([]);
  const [pickedSeatIndices, setPickedSeatIndices] = useState<number[]>([]);

  useEffect(() => {
    if (open) {
      setShowing(initialPayload ?? null);
    } else {
      // Clear draft selections on close so stale data never bleeds into a later card
      setCustomText('');
      setPickedCharIds([]);
      setPickedSeatIndices([]);
    }
  }, [open, initialPayload]);

  // Dismiss full-screen silent display on Escape
  useEffect(() => {
    if (!open || !showing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (initialPayload) onClose();
        else setShowing(null);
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
  };

  // Full-screen Silent Night Display Mode
  if (showing) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Storyteller flash card"
        onClick={() => {
          if (initialPayload) onClose();
          else setShowing(null);
        }}
        className="fixed inset-0 z-50 bg-[#050408] text-[#F2EAD8] flex flex-col items-center justify-center p-6 text-center cursor-pointer select-none"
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
            if (initialPayload) onClose();
            else setShowing(null);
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
    preset === 'make_choice';

  return (
    <ModalSheet open={open} onClose={onClose} title="Storyteller Night Flash Cards">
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
                  preset === 'custom'
                    ? 'Enter message to show player silently...'
                    : 'Optional note or number...'
                }
                className="w-full rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 px-3.5 py-2.5 text-sm text-[#F2EAD8]"
              />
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
          <Eye className="w-4 h-4" />
          <span>Show Full-Screen Flash Card</span>
        </button>
      </div>
    </ModalSheet>
  );
}
