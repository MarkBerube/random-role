import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, UserPlus } from 'lucide-react';
import type { Alignment, FlashCardPayload } from '../../types/botc';
import {
  FABLED_CHARACTERS,
  LORIC_CHARACTERS,
  TRAVELLERS,
  resolveCharacter,
} from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { ModalSheet } from '../ui/ModalSheet';

interface TravellersFabledModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchFlashCard?: (payload: FlashCardPayload) => void;
}

export function TravellersFabledModal({
  open,
  onClose,
  onLaunchFlashCard,
}: TravellersFabledModalProps) {
  const { state, dispatch } = useGame();
  const [travellerId, setTravellerId] = useState(TRAVELLERS[0]?.id ?? 'scapegoat');
  const [travellerName, setTravellerName] = useState('');
  const [alignment, setAlignment] = useState<Alignment>('good');
  const [insertAt, setInsertAt] = useState<number | 'end'>('end');

  useEffect(() => {
    if (!open || (insertAt !== 'end' && insertAt >= state.seats.length)) {
      setInsertAt('end');
    }
  }, [open, state.seats.length, insertAt]);

  const customChars = state.activeScript?.customCharacters ?? [];
  const allTravellers = [
    ...TRAVELLERS,
    ...customChars.filter(
      (c) => c.team === 'traveller' && !TRAVELLERS.some((t) => t.id === c.id)
    ),
  ];
  const allFabled = [
    ...FABLED_CHARACTERS,
    ...customChars.filter((c) => c.team === 'fabled' && !FABLED_CHARACTERS.some((f) => f.id === c.id)),
  ];
  const allLoric = [
    ...LORIC_CHARACTERS,
    ...customChars.filter((c) => c.team === 'loric' && !LORIC_CHARACTERS.some((l) => l.id === c.id)),
  ];
  const currentTravellerCount = state.seats.filter((s) => s.isTraveller).length;
  const atTravellerCap = currentTravellerCount >= 5 || state.seats.length >= 20;
  const duplicateTraveller = state.seats.some((s) => s.characterId === travellerId);

  const handleAddTraveller = () => {
    dispatch({
      type: 'ADD_TRAVELLER',
      characterId: travellerId,
      name: travellerName.trim() || `Traveller ${state.seats.length + 1}`,
      alignment,
      insertAt: insertAt === 'end' ? undefined : insertAt,
    });
    setTravellerName('');
  };

  const handleShowDemonToEvilTraveller = () => {
    if (!onLaunchFlashCard) return;
    const demonSeats = state.seats.filter(
      (s) =>
        resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
        s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
    );
    onClose();
    onLaunchFlashCard({
      preset: 'demon',
      headline: 'This is the Demon',
      subtext: 'Evil Traveller Info (do NOT show Minions)',
      playerNames: demonSeats.length
        ? demonSeats.map((s) => `#${s.index + 1} ${s.name}`)
        : ['No Demon in play'],
    });
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Travellers, Fabled, and Loric"
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-6">
        {/* Add Traveller */}
        <section className="space-y-3 rounded-xl bg-[#0E0D12] border border-[#9B6BFF]/30 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#9B6BFF] flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              <span>Add late-joining Traveller</span>
            </h3>
            <span className="text-xs text-[#ABA293] tabular-nums">
              {currentTravellerCount}/5 Travellers · {state.seats.length}/20 seats
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Traveller character"
              value={travellerId}
              onChange={(e) => setTravellerId(e.target.value)}
              className="rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8]"
            >
              {allTravellers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.edition.toUpperCase()})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={travellerName}
              onChange={(e) => setTravellerName(e.target.value)}
              placeholder="Player name"
              className="rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8]"
            />
            <div className="flex rounded-xl bg-[#181620] border border-[#C8A253]/25 p-1">
              <button
                type="button"
                onClick={() => setAlignment('good')}
                className={[
                  'flex-1 rounded-lg text-xs font-semibold py-1.5',
                  alignment === 'good' ? 'bg-[#4B8BF5] text-white' : 'text-[#ABA293]',
                ].join(' ')}
              >
                Good
              </button>
              <button
                type="button"
                onClick={() => setAlignment('evil')}
                className={[
                  'flex-1 rounded-lg text-xs font-semibold py-1.5',
                  alignment === 'evil' ? 'bg-[#D94848] text-white' : 'text-[#ABA293]',
                ].join(' ')}
              >
                Evil
              </button>
            </div>
          </div>

          {/* Seat Position Selector (affects neighbor abilities) */}
          <label className="space-y-1 block">
            <span className="text-xs text-[#ABA293]">
              Seat position in circle (impacts neighbor abilities like Empath, Chef, Tea Lady)
            </span>
            <select
              aria-label="Seat position"
              value={insertAt === 'end' ? 'end' : String(insertAt)}
              onChange={(e) =>
                setInsertAt(e.target.value === 'end' ? 'end' : Number(e.target.value))
              }
              className="w-full rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-xs text-[#F2EAD8]"
            >
              <option value="end">End of circle (after #{state.seats.length})</option>
              {state.seats.map((s) => (
                <option key={s.index} value={s.index}>
                  Before #{s.index + 1} {s.name}
                </option>
              ))}
            </select>
          </label>

          <p className="text-xs text-[#ABA293]">
            {allTravellers.find((t) => t.id === travellerId)?.ability}
          </p>

          {alignment === 'evil' && (
            <div className="rounded-lg bg-[#2A1118] border border-[#E02847]/45 px-3 py-2 text-xs text-[#F2EAD8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                <strong className="text-[#E02847]">Evil Traveller rule:</strong> When an Evil Traveller joins mid-game, privately show them <strong>who the Demon is (NOT the Minions)</strong>.
              </span>
              {onLaunchFlashCard && (
                <button
                  type="button"
                  onClick={handleShowDemonToEvilTraveller}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C8A253] text-[#0E0D12] font-bold text-[11px]"
                >
                  <Eye className="w-3 h-3" />
                  <span>Show Demon Card</span>
                </button>
              )}
            </div>
          )}

          {(atTravellerCap || duplicateTraveller) && (
            <div className="rounded-lg bg-[#241B2F] border border-[#C8A253]/45 px-3 py-2 text-xs text-[#C8A253] flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {atTravellerCap && (
                  <div>
                    Official cap reached (max 5 Travellers / 20 total players). You may still override if running a larger group.
                  </div>
                )}
                {duplicateTraveller && (
                  <div>
                    {allTravellers.find((t) => t.id === travellerId)?.name} is already seated in the circle.
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleAddTraveller}
            className="px-4 py-2 rounded-xl bg-[#9B6BFF] text-[#0E0D12] font-bold text-xs hover:opacity-90"
          >
            Seat Traveller in Circle
          </button>
        </section>

        {/* Fabled */}
        <section className="space-y-2.5">
          <h3 className="font-display text-base font-semibold text-[#D4AF37]">Fabled</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {allFabled.map((f) => {
              const active = state.activeFabledIds.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_FABLED', id: f.id })}
                  className={[
                    'text-left p-3 rounded-xl border transition-colors duration-150',
                    active
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                      : 'bg-[#181620] border-[#C8A253]/20 hover:border-[#C8A253]/50',
                  ].join(' ')}
                >
                  <div className="text-sm font-semibold text-[#F2EAD8]">{f.name}</div>
                  <div className="text-xs text-[#ABA293] mt-0.5 leading-relaxed">{f.ability}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Loric */}
        <section className="space-y-2.5">
          <h3 className="font-display text-base font-semibold text-[#2E9E6B]">Loric</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {allLoric.map((l) => {
              const active = state.activeLoricIds.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_LORIC', id: l.id })}
                  className={[
                    'text-left p-3 rounded-xl border transition-colors duration-150',
                    active
                      ? 'bg-[#2E9E6B]/15 border-[#2E9E6B]'
                      : 'bg-[#181620] border-[#C8A253]/20 hover:border-[#C8A253]/50',
                  ].join(' ')}
                >
                  <div className="text-sm font-semibold text-[#F2EAD8]">{l.name}</div>
                  <div className="text-xs text-[#ABA293] mt-0.5 leading-relaxed">{l.ability}</div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </ModalSheet>
  );
}
