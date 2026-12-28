import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Moon, Sun, Sparkles, X } from 'lucide-react';
import type { Seat } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { detectPostDrawPrompts } from '../../engine/bagBuilder';
import { getBaseDistribution } from '../../engine/distribution';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { TokenMedallion } from '../ui/TokenMedallion';

export interface RingPosition {
  x: number;
  y: number;
  innerX: number;
  innerY: number;
  angle: number;
}

export interface RingLayout {
  positions: RingPosition[];
  tokenSize: number;
  centerX: number;
  centerY: number;
  rx: number;
  ry: number;
}

export function computeRingLayout(
  seatCount: number,
  containerWidth: number,
  containerHeight: number
): RingLayout {
  const n = Math.max(1, seatCount);
  const w = Math.max(300, containerWidth);
  const h = Math.max(360, containerHeight);
  const centerX = w / 2;
  const centerY = h / 2;

  const isCompactMobile = w < 440;
  const provisionalSize =
    n <= 8 ? (isCompactMobile ? 68 : 80)
      : n <= 12 ? (isCompactMobile ? 56 : 70)
        : n <= 15 ? (isCompactMobile ? 48 : 60)
          : isCompactMobile ? 44 : 50;

  // Reserve space for the name pill below each token so left/right edges never clip inside overflow-hidden
  const namePillHalfW = n >= 15 ? 36 : isCompactMobile ? 38 : 46;
  const padX = Math.max(10, namePillHalfW - provisionalSize / 2 + 8);
  const padY = Math.max(26, Math.round(provisionalSize * 0.44));

  let rx = Math.max(60, w / 2 - provisionalSize / 2 - padX);
  let ry = Math.max(84, h / 2 - provisionalSize / 2 - padY);

  // Exact minimum chord distance along an ellipse happens at the sharper curvature point
  const stepAngle = (2 * Math.PI) / n;
  const minChord = Math.min(rx, ry) * 2 * Math.sin(stepAngle / 2);
  const minSizeFloor = n >= 16 ? 34 : 40;
  const tokenSize = Math.max(
    minSizeFloor,
    Math.min(82, Math.floor(Math.min(provisionalSize, minChord * 0.94)))
  );

  // Recompute radii with final tokenSize & name-pill clearance so medallions and name labels stay inside bounds
  const horizontalReserve = Math.max(tokenSize / 2, namePillHalfW) + 6;
  rx = Math.max(52, w / 2 - horizontalReserve);
  ry = Math.max(76, h / 2 - tokenSize / 2 - 26);

  // Keep orbiting reminders close to their seat token and clear of the center telemetry hub
  const innerScale = isCompactMobile ? 0.74 : n > 14 ? 0.68 : 0.7;
  const positions: RingPosition[] = [];

  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + i * stepAngle;
    const x = centerX + rx * Math.cos(angle);
    const y = centerY + ry * Math.sin(angle);
    const innerX = centerX + rx * innerScale * Math.cos(angle);
    const innerY = centerY + ry * innerScale * Math.sin(angle);
    positions.push({ x, y, innerX, innerY, angle });
  }

  return { positions, tokenSize, centerX, centerY, rx, ry };
}

interface TownSquareRingProps {
  onSelectSeat: (seatIndex: number) => void;
  onOpenBluffs: () => void;
  onOpenModifiers: () => void;
  onOpenStats?: () => void;
}

export function TownSquareRing({
  onSelectSeat,
  onOpenBluffs,
  onOpenModifiers,
  onOpenStats,
}: TownSquareRingProps) {
  const { state, dispatch } = useGame();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 640, height: 560 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDims({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const customChars = state.activeScript?.customCharacters ?? [];
  const layout = computeRingLayout(state.seats.length, dims.width, dims.height);

  const aliveCount = state.seats.filter((s) => !s.isDead).length;
  const deadSeats = state.seats.filter((s) => s.isDead);
  const aliveNonTravellers = state.seats.filter((s) => !s.isDead && !s.isTraveller).length;
  const aliveTravellersCount = state.seats.filter((s) => !s.isDead && s.isTraveller).length;
  const hasTravellers = state.seats.some((s) => s.isTraveller);
  const hasAliveVoudon = state.seats.some(
    (s) =>
      (s.characterId === 'voudon' || s.abilityCharacterId === 'voudon') &&
      !s.isDead &&
      !isSeatDroisoned(s)
  );
  const ghostVotesAvailable = deadSeats.filter(
    (s) =>
      s.hasGhostVote ||
      hasAliveVoudon ||
      ((s.characterId === 'banshee' || s.abilityCharacterId === 'banshee') &&
        !isSeatDroisoned(s) &&
        s.reminders.some((r) => r.label.toLowerCase() === 'has ability'))
  ).length;
  const hasAtheistInPlay = state.seats.some((s) => s.characterId === 'atheist');
  const votesToExecute = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);
  const evilCount = state.seats.filter((s) => s.alignment === 'evil').length;
  const goodCount = state.seats.length - evilCount;

  // Spirit of Ivory live cap guard (max 1 extra non-Traveller evil beyond base setup)
  const nonTravTotal = state.seats.filter((s) => !s.isTraveller).length || state.seats.length;
  const nonTravEvilCount = state.seats.filter((s) => !s.isTraveller && s.alignment === 'evil').length;
  const baseDist = getBaseDistribution(nonTravTotal);
  const spiritOfIvoryCapped =
    state.activeFabledIds.includes('spiritofivory') &&
    nonTravTotal >= 5 &&
    nonTravEvilCount >= baseDist.minion + baseDist.demon + 1;

  // Mayor + Travellers Final 3 nuance
  const hasAliveMayor = state.seats.some(
    (s) => s.characterId === 'mayor' && !s.isDead && !isSeatDroisoned(s)
  );
  const mayorBlockedByTravellers =
    hasAliveMayor && aliveNonTravellers === 3 && aliveTravellersCount > 0;

  // Active win-condition modifiers strip
  const winModifierLabels: string[] = [];
  if (state.seats.some((s) => s.characterId === 'eviltwin' && !s.isDead)) winModifierLabels.push('Evil Twin');
  if (state.seats.some((s) => s.characterId === 'heretic')) winModifierLabels.push('Heretic');
  if (state.seats.some((s) => s.characterId === 'mastermind' && !s.isDead)) winModifierLabels.push('Mastermind');
  if (state.seats.some((s) => s.characterId === 'vortox' && !s.isDead)) winModifierLabels.push('Vortox');
  if (state.seats.some((s) => s.characterId === 'leviathan' && !s.isDead)) winModifierLabels.push('Leviathan');
  if (state.seats.some((s) => s.characterId === 'riot' && !s.isDead)) winModifierLabels.push('Riot');
  if (hasAliveMayor) winModifierLabels.push('Mayor');
  if (state.seats.some((s) => s.characterId === 'politician')) winModifierLabels.push('Politician');

  const onTheBlockNom = state.nominations.find(
    (n) => n.day === state.dayNumber && n.isOnTheBlock
  );

  const postDrawPrompts = state.postDrawDismissed
    ? []
    : detectPostDrawPrompts(
        state.seats,
        state.hasPendingMarionette,
        state.hasPendingLordOfTyphon,
        customChars,
        state.hasLilMonsta
      ).filter((p) => !state.dismissedPostDrawTypes.includes(p.type));

  const handleAutoMarionette = (eligible: number[]) => {
    if (eligible.length === 0) return;
    const pick = eligible[Math.floor(Math.random() * eligible.length)];
    dispatch({ type: 'ASSIGN_MARIONETTE', seatIndex: pick });
  };

  const nameMaxWidth =
    state.seats.length >= 15
      ? 'max-w-[68px]'
      : dims.width < 440
        ? 'max-w-[74px]'
        : 'max-w-[88px]';

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Night 1 Post-Draw Banners (Marionette / Lord of Typhon / Bounty Hunter) */}
      {postDrawPrompts.length > 0 && (
        <div className="px-4 pt-3 space-y-2 max-w-3xl mx-auto w-full">
          {postDrawPrompts.map((prompt) => (
            <div
              key={prompt.type}
              className="rounded-xl border border-[#C8A253]/45 bg-[#1F1A28] px-4 py-3 text-sm flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#C8A253] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#C8A253]">
                      {prompt.type === 'marionette'
                        ? 'Night 1 Marionette Setup'
                        : prompt.type === 'bountyhunter'
                          ? 'Night 1 Bounty Hunter Setup'
                          : 'Night 1 Lord of Typhon Setup'}
                    </strong>
                    <p className="text-xs text-[#F2EAD8]/90 mt-0.5">
                      {prompt.warning ??
                        (prompt.type === 'marionette'
                          ? "Choose one of the Demon's Good neighbors to secretly become the Marionette."
                          : prompt.type === 'bountyhunter'
                            ? 'Bounty Hunter is in play: pick 1 Townsfolk to start Evil (wake them Night 1 to show Evil).'
                            : 'Verify Evil players sit in a contiguous line with Lord of Typhon in the middle (tap seats to swap).')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss setup prompt"
                  onClick={() =>
                    dispatch({ type: 'DISMISS_POST_DRAW', promptType: prompt.type })
                  }
                  className="text-[#ABA293] hover:text-[#F2EAD8] p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {prompt.type === 'bountyhunter' && prompt.eligibleNeighborIndices.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {prompt.eligibleNeighborIndices.map((idx) => {
                    const seat = state.seats[idx];
                    if (!seat) return null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          dispatch({ type: 'FLIP_ALIGNMENT', seatIndex: idx, alignment: 'evil' })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#221F2D] border border-[#D94848]/50 text-[#F2EAD8] hover:border-[#D94848]"
                      >
                        Make {seat.name} Evil
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      const pick =
                        prompt.eligibleNeighborIndices[
                          Math.floor(Math.random() * prompt.eligibleNeighborIndices.length)
                        ];
                      dispatch({ type: 'FLIP_ALIGNMENT', seatIndex: pick, alignment: 'evil' });
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464]"
                  >
                    Auto-Pick Evil Townsfolk
                  </button>
                </div>
              )}

              {prompt.type === 'marionette' && prompt.eligibleNeighborIndices.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {prompt.eligibleNeighborIndices.map((idx) => {
                    const neighbor = state.seats[idx];
                    if (!neighbor) return null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => dispatch({ type: 'ASSIGN_MARIONETTE', seatIndex: idx })}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#221F2D] border border-[#C8A253]/50 text-[#F2EAD8] hover:border-[#C8A253]"
                      >
                        Make {neighbor.name} Marionette
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleAutoMarionette(prompt.eligibleNeighborIndices)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#C8A253] text-[#0E0D12] hover:bg-[#d8b464]"
                  >
                    Auto-Pick Neighbor
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Circular Felt Stage */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[430px] sm:min-h-[540px] w-full max-w-4xl mx-auto overflow-hidden"
      >
        {/* Subtle circular Grimoire felt guide ring (synced to layout rx/ry) */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <ellipse
            cx={layout.centerX}
            cy={layout.centerY}
            rx={layout.rx}
            ry={layout.ry}
            fill="none"
            stroke="rgba(200,162,83,0.16)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
        </svg>

        {/* Center Live Telemetry Hub (z-30 so orbiting reminder chips never block Phase/Bluffs controls) */}
        <div
          style={{ left: layout.centerX, top: layout.centerY }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center text-center gap-1 sm:gap-1.5 z-30 max-w-[136px] sm:max-w-[230px]"
        >
          <button
            type="button"
            onClick={() => dispatch({ type: 'ADVANCE_PHASE' })}
            title="Advance Night/Day phase"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181620] border border-[#C8A253]/45 text-xs sm:text-sm font-semibold text-[#F2EAD8] hover:border-[#C8A253] transition-colors duration-150 shadow"
          >
            {state.dayPhase === 'night' ? (
              <Moon className="w-3.5 h-3.5 text-[#4B8BF5]" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#C8A253]" />
            )}
            <span className="tabular-nums">
              {state.dayPhase === 'night' ? `Night ${state.dayNumber}` : `Day ${state.dayNumber}`}
            </span>
          </button>

          <div className="text-[11px] sm:text-xs text-[#ABA293] tabular-nums space-y-0.5">
            <div>
              Alive:{' '}
              <strong data-testid="alive-count" className="text-[#F2EAD8]">
                {aliveCount} / {state.seats.length}
              </strong>{' '}
              · Need <strong className="text-[#C8A253]">{votesToExecute}</strong>
            </div>
            <div>
              <span className="text-[#4B8BF5]">{goodCount} Good</span> ·{' '}
              <span className="text-[#D94848]">{evilCount} Evil</span>
            </div>
            {deadSeats.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={onOpenStats}
                  className="text-[11px] text-[#C8A253] hover:underline"
                  title="View detailed ghost vote & Storyteller stats"
                >
                  Ghost votes: <strong>{ghostVotesAvailable}</strong> / {deadSeats.length}
                </button>
              </div>
            )}
            {state.seats.length >= 5 && aliveNonTravellers <= 2 && !hasAtheistInPlay && (
              <div className="text-[10px] sm:text-[11px] font-semibold text-[#E02847]">
                {aliveNonTravellers} non-Travellers alive (Evil wins if Demon lives)
              </div>
            )}
            {state.seats.length >= 5 && aliveNonTravellers === 3 && !hasAtheistInPlay && (
              <div className="text-[10px] sm:text-[11px] font-semibold text-[#C8A253]">
                Final Day (3 non-Travellers alive{hasTravellers ? ', Travellers excluded' : ''})
              </div>
            )}
            {mayorBlockedByTravellers && (
              <div className="text-[10px] font-semibold text-[#4B8BF5]">
                Mayor: Travellers count toward 3-alive win — exile Travellers first!
              </div>
            )}
            {spiritOfIvoryCapped && (
              <div className="text-[10px] font-bold text-[#E02847] bg-[#2A1118] border border-[#E02847]/60 rounded px-1.5 py-0.5">
                Spirit of Ivory: NO MORE EVIL
              </div>
            )}
            {winModifierLabels.length > 0 && (
              <div
                title="Win priority: Good wins ties. Order: Evil Twin (blocks Good) → Heretic (flips winner) → Politician (personal flip)."
                className="text-[10px] text-[#C8A253]/90 truncate max-w-full"
              >
                Win mods: {winModifierLabels.join(' · ')}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onOpenBluffs}
              className="px-2.5 py-1 rounded-lg bg-[#181620] border border-[#4B8BF5]/35 text-[11px] text-[#F2EAD8] hover:border-[#4B8BF5] transition-colors duration-150"
            >
              Bluffs ({state.demonBluffs.length})
            </button>
            {(state.activeFabledIds.length > 0 || state.activeLoricIds.length > 0) && (
              <button
                type="button"
                onClick={onOpenModifiers}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#181620] border border-[#D4AF37]/40 text-[11px] text-[#D4AF37] hover:border-[#D4AF37]"
              >
                <Sparkles className="w-3 h-3" />
                <span>{state.activeFabledIds.length + state.activeLoricIds.length}</span>
              </button>
            )}
          </div>
        </div>

        {/* Seated Players */}
        {state.seats.map((seat: Seat, i: number) => {
          const pos = layout.positions[i];
          if (!pos) return null;
          const char = resolveCharacter(seat.characterId, customChars);
          const perceived = seat.perceivedCharacterId
            ? resolveCharacter(seat.perceivedCharacterId, customChars)
            : undefined;
          const madChar = seat.madCharacterId
            ? resolveCharacter(seat.madCharacterId, customChars)
            : undefined;
          const abilityChar = seat.abilityCharacterId
            ? resolveCharacter(seat.abilityCharacterId, customChars)
            : undefined;
          const isOnBlock = onTheBlockNom?.nomineeIndex === seat.index;

          return (
            <div key={seat.index}>
              {/* Seat Medallion + Name */}
              <div
                style={{ left: pos.x, top: pos.y }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20"
              >
                <TokenMedallion
                  character={char}
                  perceivedCharacter={perceived}
                  madCharacter={madChar}
                  abilityCharacter={abilityChar}
                  alignmentOverride={seat.alignment}
                  size={layout.tokenSize}
                  isDead={seat.isDead}
                  hasGhostVote={seat.hasGhostVote}
                  isOnTheBlock={isOnBlock}
                  ariaLabel={`${seat.name}, ${char?.name ?? 'Unknown'}`}
                  onClick={() => onSelectSeat(seat.index)}
                />
                <span
                  className={`mt-1 px-1.5 py-0.5 rounded bg-[#0E0D12]/85 text-[10px] sm:text-[11px] font-medium text-[#F2EAD8] ${nameMaxWidth} truncate leading-tight`}
                >
                  {seat.index + 1}. {seat.name}
                </span>
              </div>

              {/* Orbiting Reminder Chips (z-25: above tokens, below center hub z-30) */}
              {seat.reminders.length > 0 && (
                <div
                  style={{ left: pos.innerX, top: pos.innerY }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-[25] flex flex-wrap justify-center gap-1 max-w-[80px] pointer-events-auto"
                >
                  {seat.reminders.map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() => onSelectSeat(seat.index)}
                      title={`Reminder: ${rem.label} (tap seat to edit)`}
                      className="px-1.5 py-0.5 rounded-full bg-[#241B2F] border border-[#C8A253]/65 text-[10px] font-semibold text-[#F2EAD8] shadow leading-tight truncate max-w-[78px]"
                    >
                      {rem.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
