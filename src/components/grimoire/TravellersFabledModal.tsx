import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { Alignment } from '../../types/botc';
import { FABLED_CHARACTERS, LORIC_CHARACTERS, TRAVELLERS } from '../../data/catalog';
import { useGame } from '../../state/GameContext';
import { ModalSheet } from '../ui/ModalSheet';

interface TravellersFabledModalProps {
  open: boolean;
  onClose: () => void;
}

export function TravellersFabledModal({ open, onClose }: TravellersFabledModalProps) {
  const { state, dispatch } = useGame();
  const [travellerId, setTravellerId] = useState(TRAVELLERS[0]?.id ?? 'scapegoat');
  const [travellerName, setTravellerName] = useState('');
  const [alignment, setAlignment] = useState<Alignment>('good');

  const handleAddTraveller = () => {
    dispatch({
      type: 'ADD_TRAVELLER',
      characterId: travellerId,
      name: travellerName.trim() || `Traveller ${state.seats.length + 1}`,
      alignment,
    });
    setTravellerName('');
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
          <h3 className="font-display text-base font-semibold text-[#9B6BFF] flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            <span>Add late-joining Traveller</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={travellerId}
              onChange={(e) => setTravellerId(e.target.value)}
              className="rounded-xl bg-[#181620] border border-[#C8A253]/25 px-3 py-2 text-sm text-[#F2EAD8]"
            >
              {TRAVELLERS.map((t) => (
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
          <p className="text-xs text-[#ABA293]">
            {TRAVELLERS.find((t) => t.id === travellerId)?.ability}
          </p>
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
            {FABLED_CHARACTERS.map((f) => {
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
            {LORIC_CHARACTERS.map((l) => {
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
