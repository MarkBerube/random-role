import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye } from 'lucide-react';
import type { FlashCardPayload } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { buildNightSteps } from '../../engine/nightOrder';
import { useGame } from '../../state/GameContext';
import { ModalSheet } from '../ui/ModalSheet';
import { TEAM_COLORS } from '../icons/CharacterSigil';

interface NightOrderDrawerProps {
  open: boolean;
  onClose: () => void;
  onLaunchFlashCard: (payload: FlashCardPayload) => void;
}

export function NightOrderDrawer({
  open,
  onClose,
  onLaunchFlashCard,
}: NightOrderDrawerProps) {
  const { state, dispatch } = useGame();
  const [nightTab, setNightTab] = useState<'first' | 'other'>(
    state.dayNumber === 1 ? 'first' : 'other'
  );
  const [inPlayOnly, setInPlayOnly] = useState(true);

  useEffect(() => {
    if (open) {
      setNightTab(state.dayNumber === 1 ? 'first' : 'other');
    }
  }, [open, state.dayNumber]);

  const customChars = state.activeScript?.customCharacters ?? [];
  const fabledAndLoric = [...state.activeFabledIds, ...state.activeLoricIds];

  const steps = buildNightSteps(
    nightTab,
    state.activeScript?.characterIds ?? [],
    state.seats,
    fabledAndLoric,
    customChars,
    inPlayOnly,
    { hasLilMonsta: state.hasLilMonsta }
  );

  const launchStepCard = (stepId: string, title: string) => {
    if (stepId === 'minioninfo') {
      const demonSeats = state.seats.filter(
        (s) => resolveCharacter(s.characterId, customChars)?.team === 'demon'
      );
      onLaunchFlashCard({
        preset: 'demon',
        headline: 'This is the Demon',
        playerNames: demonSeats.map((s) => `#${s.index + 1} ${s.name}`),
      });
      return;
    }
    if (stepId === 'demoninfo') {
      onLaunchFlashCard({
        preset: 'bluffs',
        headline: 'These characters are not in play',
        characterIds: state.demonBluffs,
      });
      return;
    }
    onLaunchFlashCard({
      preset: 'selected_you',
      headline: 'This character selected you',
      subtext: title,
      characterIds: [stepId],
    });
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`Night Order (${nightTab === 'first' ? 'First Night' : 'Other Nights'})`}
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-1">
            <button
              type="button"
              onClick={() => setNightTab('first')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150',
                nightTab === 'first'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              First Night
            </button>
            <button
              type="button"
              onClick={() => setNightTab('other')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150',
                nightTab === 'other'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              Other Nights
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#F2EAD8] cursor-pointer">
            <input
              type="checkbox"
              checked={inPlayOnly}
              onChange={(e) => setInPlayOnly(e.target.checked)}
              className="accent-[#C8A253] w-4 h-4"
            />
            <span>In-play roles only</span>
          </label>
        </div>

        <ol className="space-y-2">
          {steps.map((step) => {
            const checked = state.checkedNightIds.includes(step.id);
            const accent = step.team ? TEAM_COLORS[step.team] : '#C8A253';
            return (
              <li
                key={step.id}
                className={[
                  'rounded-xl border p-3.5 flex items-start gap-3 transition-colors duration-150',
                  checked
                    ? 'bg-[#121018] border-[#C8A253]/12 opacity-60'
                    : 'bg-[#181620] border-[#C8A253]/25',
                ].join(' ')}
              >
                <button
                  type="button"
                  aria-label={`Mark ${step.title} done`}
                  onClick={() => dispatch({ type: 'TOGGLE_NIGHT_CHECK', stepId: step.id })}
                  className={[
                    'mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150',
                    checked
                      ? 'bg-[#2E9E6B] border-[#2E9E6B] text-[#0E0D12]'
                      : 'bg-[#0E0D12] border-[#C8A253]/40 text-transparent',
                  ].join(' ')}
                >
                  <Check className="w-4 h-4" />
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-display text-sm font-bold"
                        style={{ color: step.isMeta ? '#C8A253' : accent }}
                      >
                        {step.title}
                      </span>
                      {step.seats.map((s) => (
                        <span
                          key={s.index}
                          className="text-xs px-2 py-0.5 rounded bg-[#0E0D12] border border-[#C8A253]/25 text-[#F2EAD8]"
                        >
                          #{s.index + 1} {s.name}
                        </span>
                      ))}
                    </div>

                    {step.id !== 'dusk' && step.id !== 'dawn' && (
                      <button
                        type="button"
                        onClick={() => launchStepCard(step.id, step.title)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/30 text-[11px] text-[#C8A253] hover:border-[#C8A253]"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Card</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#ABA293] leading-relaxed">{step.reminder}</p>

                  {step.warnings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {step.warnings.map((w, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E02847] bg-[#2A1118] border border-[#E02847]/40 rounded px-2 py-0.5"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>{w}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </ModalSheet>
  );
}
