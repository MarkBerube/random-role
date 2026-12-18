import { useEffect, useState } from 'react';
import { X, Eye } from 'lucide-react';
import type { FlashCardPayload, FlashCardPreset } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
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

export function FlashCardOverlay({ open, initialPayload, onClose }: FlashCardOverlayProps) {
  const { state } = useGame();
  const [showing, setShowing] = useState<FlashCardPayload | null>(initialPayload ?? null);
  const [preset, setPreset] = useState<FlashCardPreset>('bluffs');
  const [customText, setCustomText] = useState('');
  const [pickedCharIds, setPickedCharIds] = useState<string[]>([]);
  const [pickedPlayers, setPickedPlayers] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setShowing(initialPayload ?? null);
    }
  }, [open, initialPayload]);

  if (!open) return null;

  const customChars = state.activeScript?.customCharacters ?? [];
  const scriptChars = (state.activeScript?.characterIds ?? [])
    .map((id) => resolveCharacter(id, customChars))
    .filter((c) => Boolean(c));

  const minions = state.seats
    .filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'minion')
    .map((s) => `#${s.index + 1} ${s.name}`);

  const demons = state.seats
    .filter((s) => resolveCharacter(s.characterId, customChars)?.team === 'demon')
    .map((s) => `#${s.index + 1} ${s.name}`);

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

  const handleLaunchPreset = () => {
    if (preset === 'minions') {
      setShowing({
        preset,
        headline: 'These are your Minions',
        playerNames: minions.length ? minions : ['No Minions in play'],
      });
      return;
    }
    if (preset === 'demon') {
      setShowing({
        preset,
        headline: 'This is the Demon',
        playerNames: demons.length ? demons : ['No Demon in play'],
      });
      return;
    }
    if (preset === 'bluffs') {
      setShowing({
        preset,
        headline: 'These characters are not in play',
        characterIds: state.demonBluffs,
      });
      return;
    }
    const found = PRESETS.find((p) => p.id === preset);
    setShowing({
      preset,
      headline: preset === 'custom' ? customText.trim() || 'Notice' : found?.headline ?? '',
      subtext: preset !== 'custom' && customText.trim() ? customText.trim() : undefined,
      characterIds: pickedCharIds,
      playerNames: pickedPlayers,
    });
  };

  const toggleChar = (id: string) => {
    setPickedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)
    );
  };

  const togglePlayer = (label: string) => {
    setPickedPlayers((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  return (
    <ModalSheet open={open} onClose={onClose} title="Storyteller Night Flash Cards">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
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

        {(preset === 'custom' ||
          preset === 'selected_you' ||
          preset === 'you_are' ||
          preset === 'this_player_is' ||
          preset === 'make_choice') && (
          <div className="space-y-3 pt-2 border-t border-[#C8A253]/15">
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

            <div>
              <div className="text-xs text-[#ABA293] mb-1.5">
                Include character tokens (up to 3):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {scriptChars.map((ch) => {
                  if (!ch) return null;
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

            <div>
              <div className="text-xs text-[#ABA293] mb-1.5">Include player name(s):</div>
              <div className="flex flex-wrap gap-1.5">
                {state.seats.map((s) => {
                  const lbl = `#${s.index + 1} ${s.name}`;
                  const active = pickedPlayers.includes(lbl);
                  return (
                    <button
                      key={s.index}
                      type="button"
                      onClick={() => togglePlayer(lbl)}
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
