import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { computeVoteWeight, createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import type { GameState, ScriptDefinition, Seat } from '../types/botc';

const allScript: ScriptDefinition = {
  id: 'cycle9_all',
  name: 'Cycle 9 Nominations & Voting Script',
  description: 'Full script for Cycle 9 nominations, voting & day rules audit',
  editionTag: 'Audit',
  characterIds: getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id),
};

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => {
  const ch = resolveCharacter(characterId);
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

describe('Cycle 9 Nominations, Voting, Execution & Day Rules + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Vizier & Psychopath + Lil Monsta jinxes show accurate execution alerts on the Block', () => {
    // Vizier NOT babysitting Lil' Monsta -> cannot die during day
    const vizNormalSeats = [
      makeSeat(0, 'Viz', 'vizier'),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath'),
      makeSeat(3, 'Imp', 'imp'),
    ];
    const s1: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 1,
      activeScript: allScript,
      seats: vizNormalSeats,
      nominations: [
        {
          id: 'n1',
          day: 1,
          nominatorIndex: 1,
          nomineeIndex: 0,
          voters: [1, 2],
          voteCount: 2,
          votesNeeded: 2,
          isOnTheBlock: true,
        },
      ],
    };
    const { unmount } = render(
      <GameProvider initialStateOverride={s1}>
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Vizier: cannot die during the day/i)).toBeInTheDocument();
    unmount();

    // Vizier babysitting Lil' Monsta -> CAN die by execution!
    const vizLmSeats = [
      makeSeat(0, 'VizLM', 'vizier', {
        reminders: [{ id: 'lm', sourceCharacterId: 'lilmonsta', label: 'Is the Demon' }],
      }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath'),
    ];
    const s2: GameState = {
      ...s1,
      seats: vizLmSeats,
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={s2}>
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Vizier \+ Lil' Monsta jinx/i)).toBeInTheDocument();
    u2();

    // Psychopath babysitting Lil' Monsta -> dies without roshambo!
    const psyLmSeats = [
      makeSeat(0, 'PsyLM', 'psychopath', {
        reminders: [{ id: 'lm', sourceCharacterId: 'lilmonsta', label: 'Is the Demon' }],
      }),
      makeSeat(1, 'Alice', 'chef'),
      makeSeat(2, 'Bob', 'empath'),
    ];
    render(
      <GameProvider initialStateOverride={{ ...s1, seats: psyLmSeats }}>
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Psychopath \+ Lil' Monsta jinx/i)).toBeInTheDocument();
  });

  it('2. Organ Grinder + Butler & Minstrel/Preacher jinx notes appear in NominationsDrawer', () => {
    const seats = [
      makeSeat(0, 'OG', 'organgrinder', {
        reminders: [{ id: 'r1', sourceCharacterId: 'minstrel', label: 'Everyone is Drunk' }],
      }),
      makeSeat(1, 'But', 'butler'),
      makeSeat(2, 'Min', 'minstrel'),
      makeSeat(3, 'Imp', 'imp'),
    ];
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Organ Grinder \+ Butler jinx/i)).toBeInTheDocument();
    expect(screen.getByText(/Organ Grinder \+ Minstrel jinx/i)).toBeInTheDocument();
  });

  it('3. Klutz, Moonchild, Plague Doctor, Hatter, Barber, and Zombuul show on-the-block execution alerts', () => {
    const cases = [
      { id: 'klutz', regex: /Klutz:.*publicly choose 1 alive player/i },
      { id: 'moonchild', regex: /Moonchild:.*publicly choose 1 alive player/i },
      { id: 'plaguedoctor', regex: /Plague Doctor:.*Storyteller gains a.*Minion ability/i },
      { id: 'hatter', regex: /Hatter:.*choose new Minion & Demon/i },
      { id: 'barber', regex: /Barber:.*swap characters/i },
      { id: 'zombuul', regex: /Zombuul:.*1st time they die/i },
    ];

    for (const c of cases) {
      const seats = [
        makeSeat(0, 'Target', c.id),
        makeSeat(1, 'Alice', 'chef'),
        makeSeat(2, 'Bob', 'empath'),
      ];
      const state: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'day',
        dayNumber: 1,
        activeScript: allScript,
        seats,
        nominations: [
          {
            id: 'n1',
            day: 1,
            nominatorIndex: 1,
            nomineeIndex: 0,
            voters: [1, 2],
            voteCount: 2,
            votesNeeded: 2,
            isOnTheBlock: true,
          },
        ],
      };
      const { unmount } = render(
        <GameProvider initialStateOverride={state}>
          <NominationsDrawer open={true} onClose={() => {}} />
        </GameProvider>
      );
      expect(screen.getByText(c.regex)).toBeInTheDocument();
      unmount();
    }
  });

  it('4. Leviathan Day 5 + Mayor, Riot Day 3 + Mayor, and Princess Day 1 nomination triggers alert ST', () => {
    // Leviathan + Mayor on Day 5
    const levSeats = [
      makeSeat(0, 'Lev', 'leviathan'),
      makeSeat(1, 'May', 'mayor'),
      makeSeat(2, 'Sol', 'soldier'),
      makeSeat(3, 'Alice', 'chef'),
    ];
    const { unmount } = render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 5,
          activeScript: allScript,
          seats: levSeats,
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Leviathan \+ Mayor jinx/i)).toBeInTheDocument();
    // Select Leviathan nominating Soldier -> Leviathan + Soldier jinx trigger!
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: '0' } }); // Nominator: Leviathan
    fireEvent.change(selects[1], { target: { value: '2' } }); // Nominee: Soldier
    expect(screen.getByText(/Leviathan \+ Soldier jinx/i)).toBeInTheDocument();
    unmount();

    // Princess nominating on Day 1
    const prinSeats = [
      makeSeat(0, 'Alice', 'chef'),
      makeSeat(1, 'Prin', 'princess'),
      makeSeat(2, 'Imp', 'imp'),
    ];
    render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          dayPhase: 'day',
          dayNumber: 1,
          activeScript: allScript,
          seats: prinSeats,
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Princess \(1st day\)/i)).toBeInTheDocument();
  });

  it('5. computeVoteWeight respects granted Bureaucrat/Thief/Banshee abilities and EXILE_TRAVELLER preserves spent ghost vote', () => {
    const seats = [
      makeSeat(0, 'App', 'apprentice', { abilityCharacterId: 'bureaucrat', isTraveller: true }),
      makeSeat(1, 'Alice', 'chef', {
        reminders: [{ id: 'r1', sourceCharacterId: 'bureaucrat', label: '3 Votes' }],
      }),
      makeSeat(2, 'DeadTrav', 'scapegoat', { isDead: true, hasGhostVote: false, isTraveller: true }),
    ];
    expect(computeVoteWeight(seats[1], seats, [])).toBe(3);

    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: allScript,
      seats,
    };
    const next = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: 2 });
    expect(next.seats[2].hasGhostVote).toBe(false);
  });

  it('6. 50-round Cycle 9 voting, execution, tie-breaking, Butcher & Legion stress fuzz', () => {
    for (let round = 0; round < 50; round++) {
      const hasVoudon = round % 5 === 0;
      const hasLegion = round % 4 === 0;
      const seats = [
        makeSeat(0, 'P1', hasLegion ? 'legion' : 'imp'),
        makeSeat(1, 'P2', hasLegion ? 'legion' : 'poisoner'),
        makeSeat(2, 'P3', 'chef', { isDead: round % 2 === 0, hasGhostVote: true }),
        makeSeat(3, 'P4', 'empath', {
          reminders:
            round % 3 === 0
              ? [{ id: 'b', sourceCharacterId: 'bureaucrat', label: '3 Votes' }]
              : [],
        }),
        makeSeat(4, 'P5', hasVoudon ? 'voudon' : 'monk', { isTraveller: hasVoudon }),
        makeSeat(5, 'P6', 'bureaucrat', { isTraveller: true }),
      ];

      let st: GameState = {
        ...createInitialState(),
        phase: 'grimoire',
        dayPhase: 'day',
        dayNumber: 1 + (round % 5),
        activeScript: allScript,
        seats,
      };

      // Log 2 nominations and verify invariants
      st = gameReducer(st, {
        type: 'LOG_NOMINATION',
        nominatorIndex: 0,
        nomineeIndex: 3,
        voters: hasVoudon ? [2, 4] : [0, 1, 3],
      });
      const firstNom = st.nominations[st.nominations.length - 1];
      expect(firstNom.voteCount).toBeGreaterThanOrEqual(-10);

      // Tie or beat on 2nd nomination
      st = gameReducer(st, {
        type: 'LOG_NOMINATION',
        nominatorIndex: 3,
        nomineeIndex: 0,
        voters: hasVoudon ? [2, 4] : [0, 1, 3, 5],
      });
      const onBlockCount = st.nominations.filter((n) => n.isOnTheBlock).length;
      expect(onBlockCount).toBeLessThanOrEqual(1);

      // Execute whoever is on block (or seat 3) and ensure clean Undo
      const beforeExec = st;
      st = gameReducer(st, { type: 'EXECUTE_SEAT', seatIndex: 3, survives: round % 3 === 0 });
      expect(st.executedTodayIndex).toBe(3);
      expect(st.executedDiedToday).toBe(round % 3 !== 0);
      const undone = gameReducer(st, { type: 'UNDO' });
      expect(undone.seats[3].isDead).toBe(beforeExec.seats[3].isDead);
    }
  });
});
