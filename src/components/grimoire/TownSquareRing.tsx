import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Moon, Sun, Sparkles, X } from 'lucide-react';
import type { Seat } from '../../types/botc';
import { resolveCharacter } from '../../data/catalog';
import { detectPostDrawPrompts } from '../../engine/bagBuilder';
import { useGame } from '../../state/GameContext';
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

  // Estimate maximum token size that fits without adjacent overlap
  const provisionalSize = n <= 8 ? 80 : n <= 12 ? 70 : n <= 15 ? 60 : 50;
  const padX = Math.max(10, Math.round(provisionalSize * 0.22));
  const padY = Math.max(24, Math.round(provisionalSize * 0.42));

  let rx = Math.max(70, w / 2 - provisionalSize / 2 - padX);
  let ry = Math.max(90, h / 2 - provisionalSize / 2 - padY);

  // Exact minimum chord distance along an ellipse happens at the sharper curvature point
  const stepAngle = (2 * Math.PI) / n;
  const minChord = Math.min(rx, ry) * 2 * Math.sin(stepAngle / 2);
  const tokenSize = Math.max(
    42,
    Math.min(82, Math.floor(Math.min(provisionalSize, minChord * 0.96)))
  );

  // Recompute radii with final tokenSize so medallions never clip container edges
  rx = Math.max(60, w / 2 - tokenSize / 2 - 12);
  ry = Math.max(80, h / 2 - tokenSize / 2 - 26);

  const innerScale = n > 14 ? 0.64 : 0.68;
  const positions: RingPosition[] = [];

  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + i * stepAngle;
    const x = centerX + rx * Math.cos(angle);
    const y = centerY + ry * Math.sin(angle);
    const innerX = centerX + rx * innerScale * Math.cos(angle);
    const innerY = centerY + ry * innerScale * Math.sin(angle);
    positions.push({ x, y, innerX, innerY, angle });
  }

  return { positions, tokenSize, centerX, centerY };
}

interface TownSquareRingProps {
  onSelectSeat: (seatIndex: number) => void;
  onOpenBluffs: () => void;
  onOpenModifiers: () => void;
}

export function TownSquareRing({
  onSelectSeat,
  onOpenBluffs,
  onOpenModifiers,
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
  const aliveNonTravellers = state.seats.filter((s) => !s.isDead && !s.isTraveller).length;
  const hasTravellers = state.seats.some((s) => s.isTraveller);
  const hasAliveVoudon = state.seats.some((s) => s.characterId === 'voudon' && !s.isDead);
  const votesToExecute = hasAliveVoudon ? 1 : Math.ceil(aliveCount / 2);
  const evilCount = state.seats.filter((s) => s.alignment === 'evil').length;
  const goodCount = state.seats.length - evilCount;

  const onTheBlockNom = state.nominations.find(
    (n) => n.day === state.dayNumber && n.isOnTheBlock
  );

  const postDrawPrompts = state.postDrawDismissed
    ? []
    : detectPostDrawPrompts(
        state.seats,
        state.hasPendingMarionette,
        state.hasPendingLordOfTyphon,
        customChars
      );

  const handleAutoMarionette = (eligible: number[]) => {
    if (eligible.length === 0) return;
    const pick = eligible[Math.floor(Math.random() * eligible.length)];
    dispatch({ type: 'ASSIGN_MARIONETTE', seatIndex: pick });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Night 1 Post-Draw Banners (Marionette / Lord of Typhon) */}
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
                          ? 'Choose one of the Demon\'s Good neighbors to secretly become the Marionette.'
                          : prompt.type === 'bountyhunter'
                            ? 'Bounty Hunter is in play: pick 1 Townsfolk to start Evil.'
                            : 'Verify Evil players sit in a contiguous line with Lord of Typhon in the middle (tap seats to swap).')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss setup prompt"
                  onClick={() => dispatch({ type: 'DISMISS_POST_DRAW' })}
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
                    Auto-Pick Demon Neighbor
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
        {/* Subtle circular Grimoire felt guide ring */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <ellipse
            cx={layout.centerX}
            cy={layout.centerY}
            rx={Math.max(40, dims.width / 2 - layout.tokenSize / 2 - 12)}
            ry={Math.max(60, dims.height / 2 - layout.tokenSize / 2 - 26)}
            fill="none"
            stroke="rgba(200,162,83,0.16)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
        </svg>

        {/* Center Live Telemetry Hub */}
        <div
          style={{ left: layout.centerX, top: layout.centerY }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center text-center gap-1.5 z-10 max-w-[175px] sm:max-w-[230px]"
        >
          <button
            type="button"
            onClick={() => dispatch({ type: 'ADVANCE_PHASE' })}
            title="Advance Night/Day phase"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181620] border border-[#C8A253]/45 text-xs sm:text-sm font-semibold text-[#F2EAD8] hover:border-[#C8A253] transition-colors duration-150"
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

          <div className="text-xs text-[#ABA293] tabular-nums space-y-0.5">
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
            {state.seats.length >= 5 && aliveNonTravellers <= 2 && (
              <div className="text-[11px] font-semibold text-[#E02847]">
                {aliveNonTravellers} non-Travellers alive (Evil wins if Demon lives)
              </div>
            )}
            {state.seats.length >= 5 && aliveNonTravellers === 3 && (
              <div className="text-[11px] font-semibold text-[#C8A253]">
                Final Day (3 non-Travellers alive{hasTravellers ? ', Travellers excluded' : ''})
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
                  alignmentOverride={seat.alignment}
                  size={layout.tokenSize}
                  isDead={seat.isDead}
                  hasGhostVote={seat.hasGhostVote}
                  isOnTheBlock={isOnBlock}
                  ariaLabel={`${seat.name}, ${char?.name ?? 'Unknown'}`}
                  onClick={() => onSelectSeat(seat.index)}
                />
                <span className="mt-1 px-1.5 py-0.5 rounded bg-[#0E0D12]/85 text-[11px] font-medium text-[#F2EAD8] max-w-[92px] truncate leading-tight">
                  {seat.index + 1}. {seat.name}
                </span>
              </div>

              {/* Orbiting Reminder Chips */}
              {seat.reminders.length > 0 && (
                <div
                  style={{ left: pos.innerX, top: pos.innerY }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-wrap justify-center gap-1 max-w-[92px] pointer-events-auto"
                >
                  {seat.reminders.map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() => onSelectSeat(seat.index)}
                      title={`Reminder: ${rem.label} (tap seat to edit)`}
                      className="px-1.5 py-0.5 rounded-full bg-[#241B2F] border border-[#C8A253]/65 text-[10px] font-semibold text-[#F2EAD8] shadow leading-tight truncate max-w-[84px]"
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
