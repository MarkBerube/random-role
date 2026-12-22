import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Crosshair, Eye, Info, RotateCcw } from 'lucide-react';
import type { FlashCardPayload } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { buildNightSteps } from '../../engine/nightOrder';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { ModalSheet } from '../ui/ModalSheet';
import { TEAM_COLORS } from '../icons/CharacterSigil';

interface NightOrderDrawerProps {
  open: boolean;
  onClose: () => void;
  onLaunchFlashCard: (payload: FlashCardPayload) => void;
}

const MULTI_PICK_2 = new Set(['fortuneteller', 'innkeeper', 'shabaloth', 'seamstress', 'harpy', 'chambermaid']);
const MULTI_PICK_3 = new Set(['alhadikhia', 'po']);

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

  const firstSteps = buildNightSteps(
    'first',
    state.activeScript?.characterIds ?? [],
    state.seats,
    fabledAndLoric,
    customChars,
    inPlayOnly,
    {
      hasLilMonsta: state.hasLilMonsta,
      dayNumber: 1,
      startingOutsiderCount: state.startingOutsiderCount,
      nominations: state.nominations,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    }
  );

  const otherSteps = buildNightSteps(
    'other',
    state.activeScript?.characterIds ?? [],
    state.seats,
    fabledAndLoric,
    customChars,
    inPlayOnly,
    {
      hasLilMonsta: state.hasLilMonsta,
      dayNumber: Math.max(2, state.dayNumber),
      startingOutsiderCount: state.startingOutsiderCount,
      nominations: state.nominations,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    }
  );

  const steps = nightTab === 'first' ? firstSteps : otherSteps;
  const firstDoneCount = firstSteps.filter((s) =>
    state.checkedNightIds.includes(`first:${s.id}`)
  ).length;
  const otherDoneCount = otherSteps.filter((s) =>
    state.checkedNightIds.includes(`other:${s.id}`)
  ).length;
  const activeDoneCount = nightTab === 'first' ? firstDoneCount : otherDoneCount;

  const launchStepCard = (stepId: string, title: string) => {
    const magicianSeats = state.seats.filter(
      (s) => s.characterId === 'magician' && !s.isDead && !isSeatDroisoned(s)
    );

    if (stepId === 'minioninfo') {
      const demonSeats = state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      );
      const shownDemons = Array.from(new Set([...demonSeats, ...magicianSeats]));
      onLaunchFlashCard({
        preset: 'demon',
        headline: 'This is the Demon',
        playerNames: shownDemons.length
          ? shownDemons.map((s) => `#${s.index + 1} ${s.name}`)
          : ['No Demon in play'],
      });
      return;
    }
    if (stepId === 'demoninfo') {
      const minionSeats = state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'minion' &&
          s.characterId !== 'marionette'
      );
      const shownMinions = Array.from(new Set([...minionSeats, ...magicianSeats]));
      onLaunchFlashCard({
        preset: 'bluffs',
        headline: 'Demon Info — Minions & Bluffs',
        subtext:
          shownMinions.length > 0
            ? `Minions: ${shownMinions.map((s) => `#${s.index + 1} ${s.name}`).join(', ')}`
            : 'No Minions in play',
        characterIds: state.demonBluffs,
      });
      return;
    }
    onLaunchFlashCard({
      preset: 'make_choice',
      headline: title,
      subtext: 'Make your choice / Night action',
      characterIds: [stepId],
    });
  };

  const launchTargetPicker = (stepId: string, team?: string) => {
    const pickerMax = MULTI_PICK_3.has(stepId) ? 3 : MULTI_PICK_2.has(stepId) ? 2 : 1;
    const isDemonKill = team === 'demon' && nightTab === 'other';
    const headline = isDemonKill
      ? pickerMax > 1
        ? `Choose up to ${pickerMax} players tonight`
        : 'Choose who dies tonight'
      : pickerMax > 1
        ? `Choose ${pickerMax} players`
        : 'Choose a player';

    onLaunchFlashCard({
      preset: 'pick_player',
      headline,
      pickerMax,
      pickerSourceCharacterId: stepId,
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
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 tabular-nums',
                nightTab === 'first'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              First Night ({firstDoneCount}/{firstSteps.length})
            </button>
            <button
              type="button"
              onClick={() => setNightTab('other')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 tabular-nums',
                nightTab === 'other'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              Other Nights ({otherDoneCount}/{otherSteps.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            {activeDoneCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'CLEAR_NIGHT_CHECKS',
                    prefix: nightTab === 'first' ? 'first:' : 'other:',
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-[#ABA293] hover:text-[#F2EAD8]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear tab</span>
              </button>
            )}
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
        </div>

        <ol className="space-y-2">
          {steps.map((step) => {
            const checkKey = `${nightTab}:${step.id}`;
            const checked = state.checkedNightIds.includes(checkKey);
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
                  onClick={() => dispatch({ type: 'TOGGLE_NIGHT_CHECK', stepId: checkKey })}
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
                      <div className="flex items-center gap-1.5">
                        {!step.isMeta && state.seats.length > 0 && (
                          <button
                            type="button"
                            aria-label={`Pick target for ${step.title}`}
                            onClick={() => launchTargetPicker(step.id, step.team)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E0D12] border border-[#E02847]/40 text-[11px] text-[#F2EAD8] hover:border-[#E02847]"
                          >
                            <Crosshair className="w-3 h-3 text-[#E02847]" />
                            <span>Pick</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => launchStepCard(step.id, step.title)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/30 text-[11px] text-[#C8A253] hover:border-[#C8A253]"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Card</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-[#ABA293] leading-relaxed">{step.reminder}</p>

                  {step.warnings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {step.warnings.map((w, idx) => {
                        const isRefHint = w.startsWith('ST Ref');
                        return (
                          <span
                            key={idx}
                            className={
                              isRefHint
                                ? 'inline-flex items-center gap-1 text-[11px] font-medium text-[#C8A253] bg-[#221F2D] border border-[#C8A253]/40 rounded px-2 py-0.5'
                                : 'inline-flex items-center gap-1 text-[11px] font-medium text-[#E02847] bg-[#2A1118] border border-[#E02847]/40 rounded px-2 py-0.5'
                            }
                          >
                            {isRefHint ? (
                              <Info className="w-3 h-3 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            )}
                            <span>{w}</span>
                          </span>
                        );
                      })}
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
