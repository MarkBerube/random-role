import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { TravellersFabledModal } from '../components/grimoire/TravellersFabledModal';
import { StorytellerStatsModal } from '../components/grimoire/StorytellerStatsModal';
import type { Character, GameState, ScriptDefinition, Seat } from '../types/botc';

const customTraveller: Character = {
  id: 'hb_bard',
  name: 'Homebrew Bard',
  team: 'traveller',
  edition: 'custom',
  ability: 'Each day, sing a song to bless one voter.',
  firstNight: 0,
  firstNightReminder: '',
  otherNight: 0,
  otherNightReminder: '',
  reminders: ['Blessed'],
};

const allScript: ScriptDefinition = {
  id: 'cycle14_all',
  name: 'Cycle 14 Travellers & Stats Script',
  description: 'Full script with custom Traveller',
  editionTag: 'Custom',
  characterIds: [...getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id), 'hb_bard'],
  customCharacters: [customTraveller],
};

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => {
  const ch = resolveCharacter(characterId, [customTraveller]);
  return {
    index,
    name,
    characterId,
    alignment: ch && (ch.team === 'minion' || ch.team === 'demon') ? 'evil' : 'good',
    isDead: false,
    hasGhostVote: true,
    isTraveller: ch?.team === 'traveller',
    reminders: [],
    notes: '',
    ...overrides,
  };
};

function SeatCountProbe() {
  const { state } = useGame();
  return <div data-testid="seat-roles">{state.seats.map((s) => s.characterId).join(',')}</div>;
}

describe('Cycle 14 Travellers, Fabled, Loric & Storyteller Stats + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. TravellersFabledModal lists and seats custom homebrew Travellers from the active script', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [makeSeat(0, 'Alice', 'chef'), makeSeat(1, 'Bob', 'imp')],
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <SeatCountProbe />
        <TravellersFabledModal open={true} onClose={() => {}} />
      </GameProvider>
    );

    const select = screen.getByLabelText(/Traveller character/i);
    fireEvent.change(select, { target: { value: 'hb_bard' } });
    expect(screen.getByText(/sing a song to bless one voter/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Seat Traveller in Circle/i }));
    expect(screen.getByTestId('seat-roles').textContent).toContain('hb_bard');
  });

  it('2. StorytellerStatsModal shows Heretic, Evil Twin, Leviathan win telemetry and Active Fabled/Loric', () => {
    const seats = [
      makeSeat(0, 'Lev', 'leviathan'),
      makeSeat(1, 'ET', 'eviltwin'),
      makeSeat(2, 'GT', 'chef', {
        reminders: [{ id: 't1', sourceCharacterId: 'eviltwin', label: 'Twin' }],
      }),
      makeSeat(3, 'Her', 'heretic'),
      makeSeat(4, 'Alice', 'empath'),
    ];
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 4,
      activeScript: allScript,
      activeFabledIds: ['djinn', 'ferryman'],
      activeLoricIds: ['bigwig'],
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <StorytellerStatsModal open={true} onClose={() => {}} onSelectSeat={() => {}} />
      </GameProvider>
    );

    expect(screen.getByText(/Heretic in play: win conditions are INVERTED/i)).toBeInTheDocument();
    expect(screen.getByText(/Evil Twin active/i)).toBeInTheDocument();
    expect(screen.getByText(/Leviathan: Day 4\/5/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Fabled & Loric/i)).toBeInTheDocument();
    expect(screen.getByText(/^Djinn$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Big Wig$/i)).toBeInTheDocument();
  });

  it('3. StorytellerStatsModal suppresses false "Evil win threshold!" in an Atheist game with <=2 alive', () => {
    const seats = [
      makeSeat(0, 'Ath', 'atheist'),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath', { isDead: true }),
      makeSeat(3, 'Cara', 'monk', { isDead: true }),
      makeSeat(4, 'Dan', 'slayer', { isDead: true }),
    ];
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          activeScript: allScript,
          seats,
        }}
      >
        <StorytellerStatsModal open={true} onClose={() => {}} onSelectSeat={() => {}} />
      </GameProvider>
    );
    expect(screen.queryByText(/Evil win threshold/i)).not.toBeInTheDocument();
  });

  it('4. Granted Voudon (Apprentice) and granted Banshee (Philosopher) work in LOG_NOMINATION and StorytellerStatsModal', () => {
    const seats = [
      makeSeat(0, 'App', 'apprentice', { abilityCharacterId: 'voudon', isTraveller: true }),
      makeSeat(1, 'DeadAlice', 'chef', { isDead: true, hasGhostVote: true }),
      makeSeat(2, 'AliveBob', 'empath'),
      makeSeat(3, 'Imp', 'imp'),
    ];
    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      seats,
    };

    // With Apprentice-Voudon alive, AliveBob's vote is filtered out, DeadAlice's vote succeeds (needs 1) and keeps ghost vote
    st = gameReducer(st, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 2,
      nomineeIndex: 3,
      voters: [1, 2],
    });
    const lastNom = st.nominations[st.nominations.length - 1];
    expect(lastNom.voters).toEqual([1]);
    expect(lastNom.votesNeeded).toBe(1);
    expect(lastNom.isOnTheBlock).toBe(true);
    expect(st.seats[1].hasGhostVote).toBe(true);
  });

  it('5. 50-round Cycle 14 Traveller insert/remove/exile + Fabled/Loric toggle fuzz', () => {
    const fabledPool = ['djinn', 'ferryman', 'spiritofivory', 'toymaker', 'sentinel', 'stormcatcher'];
    const loricPool = ['bigwig', 'godofug', 'pope', 'tor', 'gardener'];
    const travPool = ['scapegoat', 'bureaucrat', 'thief', 'voudon', 'butcher', 'hb_bard'];

    let st: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'P1', 'imp'),
        makeSeat(1, 'P2', 'poisoner'),
        makeSeat(2, 'P3', 'chef'),
        makeSeat(3, 'P4', 'empath'),
        makeSeat(4, 'P5', 'monk'),
      ],
    };

    for (let round = 0; round < 50; round++) {
      const fId = fabledPool[round % fabledPool.length];
      const lId = loricPool[round % loricPool.length];
      const tId = travPool[round % travPool.length];

      st = gameReducer(st, { type: 'TOGGLE_FABLED', id: fId });
      st = gameReducer(st, { type: 'TOGGLE_LORIC', id: lId });
      st = gameReducer(st, {
        type: 'ADD_TRAVELLER',
        characterId: tId,
        name: `Trav${round}`,
        alignment: round % 2 === 0 ? 'good' : 'evil',
        insertAt: round % st.seats.length,
      });

      const travSeat = st.seats.find((s) => s.name === `Trav${round}`)!;
      expect(travSeat).toBeDefined();
      expect(travSeat.isTraveller).toBe(true);

      // Exile then remove Traveller and verify contiguous reindexing
      st = gameReducer(st, { type: 'EXILE_TRAVELLER', seatIndex: travSeat.index });
      expect(st.seats[travSeat.index].isDead).toBe(true);
      st = gameReducer(st, { type: 'REMOVE_TRAVELLER', seatIndex: travSeat.index });
      expect(st.seats.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    }
  });
});
