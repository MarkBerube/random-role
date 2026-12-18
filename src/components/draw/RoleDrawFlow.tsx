import { useState } from 'react';
import { Eye, EyeOff, RotateCcw, Shield } from 'lucide-react';
import { resolveCharacter } from '../../data/catalog';
import { defaultAlignmentForTeam } from '../../types/botc';
import { useGame } from '../../state/GameContext';
import { CharacterSigil, TEAM_COLORS, TEAM_LABELS } from '../icons/CharacterSigil';
import { HoldToUnlockButton } from '../ui/HoldToUnlockButton';
import { ModalSheet } from '../ui/ModalSheet';

export function RoleDrawFlow() {
  const { state, dispatch } = useGame();
  const [confirmAbort, setConfirmAbort] = useState(false);

  const customChars = state.activeScript?.customCharacters ?? [];

  if (state.phase === 'unlock') {
    return (
      <div className="min-h-dvh grimoire-felt text-[#F2EAD8] flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="w-full max-w-md space-y-8">
          <div className="w-16 h-16 rounded-full mx-auto bg-[#181620] border-2 border-[#C8A253]/60 flex items-center justify-center shadow-[0_0_40px_rgba(200,162,83,0.18)]">
            <Shield className="w-8 h-8 text-[#C8A253]" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold text-[#F2EAD8]">
              All Roles Assigned
            </h1>
            <p className="text-base text-[#ABA293]">
              Return Device to Storyteller before opening the Grimoire.
            </p>
          </div>

          <div className="pt-2">
            <HoldToUnlockButton
              pin={state.gmPin}
              onUnlock={() => dispatch({ type: 'UNLOCK_GRIMOIRE' })}
              label="Hold to Open Grimoire"
            />
          </div>
        </div>
      </div>
    );
  }

  if (state.activeLoricIds.includes('tor') && state.phase === 'draw') {
    return (
      <div className="min-h-dvh grimoire-felt text-[#F2EAD8] flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="w-full max-w-md space-y-6">
          <div className="w-16 h-16 rounded-full mx-auto bg-[#16231D] border-2 border-[#2E9E6B]/70 flex items-center justify-center">
            <Shield className="w-8 h-8 text-[#2E9E6B]" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold text-[#F2EAD8]">
              Tor Loric Active
            </h1>
            <p className="text-sm text-[#ABA293]">
              Players must not draw or see their character or alignment until they die. Return device to the Storyteller to assign roles blind.
            </p>
          </div>
          <HoldToUnlockButton
            pin={state.gmPin}
            onUnlock={() => dispatch({ type: 'JUMP_TO_GRIMOIRE' })}
            label="Hold to Open Blind Grimoire"
          />
        </div>
      </div>
    );
  }

  const total = state.drawDeck.length;
  const cursor = state.drawCursor;
  const currentToken = state.drawDeck[cursor];
  const currentName = state.seatNames[cursor] ?? `Player ${cursor + 1}`;

  if (!currentToken) return null;

  const shownChar = resolveCharacter(currentToken.shownCharacterId, customChars);
  const shownTeam = shownChar?.team ?? 'townsfolk';
  const shownAlignment = defaultAlignmentForTeam(shownTeam);
  const accentColor = TEAM_COLORS[shownTeam];

  return (
    <div className="min-h-dvh grimoire-felt text-[#F2EAD8] flex flex-col">
      {/* Discreet top progress strip (zero spoilers) */}
      <header className="px-5 py-4 flex items-center justify-between">
        <span className="text-sm font-medium text-[#ABA293] tabular-nums">
          Player {cursor + 1} of {total}
        </span>

        <button
          type="button"
          onClick={() => setConfirmAbort(true)}
          className="text-xs text-[#ABA293]/70 hover:text-[#F2EAD8] transition-colors duration-150 inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restart setup</span>
        </button>
      </header>

      <ModalSheet
        open={confirmAbort}
        onClose={() => setConfirmAbort(false)}
        title="Storyteller Verification"
      >
        <div className="py-3 text-center space-y-4">
          <p className="text-sm text-[#ABA293]">
            {state.gmPin.length === 4
              ? 'Enter the Storyteller PIN to abort the role draw and return to Bag Setup.'
              : 'Hold to verify you are the Storyteller before returning to the secret Bag Setup.'}
          </p>
          <HoldToUnlockButton
            pin={state.gmPin}
            label="Hold to Abort Draw"
            onUnlock={() => {
              setConfirmAbort(false);
              dispatch({ type: 'ABORT_DRAW' });
            }}
          />
        </div>
      </ModalSheet>

      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-10">
        {!state.drawRevealed ? (
          /* Privacy Interstitial */
          <div className="w-full max-w-md text-center space-y-8">
            <div className="w-24 h-24 rounded-full mx-auto bg-[#181620] border-2 border-[#C8A253]/50 flex items-center justify-center shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
              <Eye className="w-10 h-10 text-[#C8A253]" />
            </div>

            <div className="space-y-2">
              <p className="text-sm text-[#ABA293]">Pass the device to</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F2EAD8]">
                {currentName}
              </h1>
              <p className="text-sm text-[#ABA293]">
                Make sure no one else can see the screen before tapping.
              </p>
            </div>

            <div className="max-w-xs mx-auto">
              <label className="block text-left space-y-1">
                <span className="text-xs text-[#ABA293]">Your name (optional)</span>
                <input
                  type="text"
                  value={currentName}
                  onChange={(e) =>
                    dispatch({ type: 'SET_SEAT_NAME', index: cursor, name: e.target.value })
                  }
                  className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3.5 py-2.5 text-sm text-[#F2EAD8] text-center focus:outline-none focus:border-[#C8A253]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'REVEAL_CURRENT_DRAW' })}
              className="w-full max-w-xs mx-auto py-4 px-6 rounded-2xl bg-[#C8A253] text-[#0E0D12] font-bold text-base shadow-[0_10px_30px_rgba(200,162,83,0.25)] hover:bg-[#d8b464] active:scale-[0.98] transition-transform duration-150"
            >
              Tap to Draw Your Role
            </button>
          </div>
        ) : (
          /* Private Role Reveal */
          <div className="w-full max-w-md text-center space-y-6">
            <div
              style={{ borderColor: accentColor }}
              className="w-36 h-36 rounded-full mx-auto bg-[#181620] border-[3px] flex items-center justify-center shadow-[0_16px_50px_rgba(0,0,0,0.75)] relative"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full border border-[#C8A253]/30"
              />
              <CharacterSigil
                characterId={shownChar?.id ?? 'unknown'}
                team={shownTeam}
                className="w-20 h-20"
              />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F2EAD8]">
                {shownChar?.name ?? 'Unknown Role'}
              </h1>
              <p className="text-sm font-semibold" style={{ color: accentColor }}>
                {TEAM_LABELS[shownTeam]} · {shownAlignment === 'good' ? 'Good' : 'Evil'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#C8A253]/25 bg-[#181620]/90 p-5 text-base text-[#F2EAD8] leading-relaxed">
              {shownChar?.ability}
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'HIDE_AND_ADVANCE_DRAW' })}
              className="w-full py-4 px-6 rounded-2xl bg-[#F2EAD8] text-[#0E0D12] font-bold text-base inline-flex items-center justify-center gap-2 hover:bg-white active:scale-[0.98] transition-transform duration-150"
            >
              <EyeOff className="w-5 h-5" />
              <span>
                {cursor + 1 >= total
                  ? 'I Remember My Role, Hide Screen'
                  : 'I Remember My Role, Hide and Pass'}
              </span>
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
