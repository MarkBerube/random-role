import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { autoBuildBalancedBag, pickDemonBluffs } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { TownSquareRing } from '../components/grimoire/TownSquareRing';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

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

function SeatProbe() {
  const { state } = useGame();
  return (
    <div>
      <span data-testid="dead3-ghost">{String(state.seats[3]?.hasGhostVote)}</span>
      <span data-testid="trav-dead">{String(state.seats.find((s) => s.isTraveller)?.isDead)}</span>
      <span data-testid="executed-today">{String(state.executedTodayIndex)}</span>
    </div>
  );
}

describe('Official Blood on the Clocktower Wiki Rules', () => {
  it('1. Exile Traveller requires ceil(totalPlayers / 2), does not spend dead ghost votes, and does not count as execution', () => {
    // 6 total players (4 alive, 2 dead with 1 already spent ghost vote, 1 alive Traveller)
    // Normal execution would need ceil(4/2) = 2, Exile needs ceil(6/2) = 3!
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'Carol', 'imp'),
        makeSeat(3, 'DeadWithVote', 'chef', { isDead: true, hasGhostVote: true }),
        makeSeat(4, 'DeadNoVote', 'monk', { isDead: true, hasGhostVote: false }),
        makeSeat(5, 'Trav', 'scapegoat', { isTraveller: true }),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <NominationsDrawer open onClose={() => {}} />
        <SeatProbe />
      </GameProvider>
    );

    // Switch to Exile Traveller tab
    fireEvent.click(screen.getByRole('button', { name: /Exile Traveller/i }));
    expect(screen.getByText(/Support needed: 3/i)).toBeInTheDocument();

    // Even DeadNoVote can support an exile, and DeadWithVote does NOT lose their ghost vote
    fireEvent.click(screen.getByRole('button', { name: /Support: Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Support: DeadWithVote/i }));
    fireEvent.click(screen.getByRole('button', { name: /Support: DeadNoVote/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Exile Trav$/i }));

    expect(screen.getByTestId('trav-dead')).toHaveTextContent('true');
    // DeadWithVote still has their ghost vote!
    expect(screen.getByTestId('dead3-ghost')).toHaveTextContent('true');
    // Exile is NOT an execution!
    expect(screen.getByTestId('executed-today')).toHaveTextContent('null');
  });

  it('2. Travellers do NOT count toward Final Day (3 non-Travellers) or Evil Win (2 non-Travellers)', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 4,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Eve', 'imp'),
        makeSeat(2, 'Dead1', 'chef', { isDead: true }),
        makeSeat(3, 'Dead2', 'monk', { isDead: true }),
        makeSeat(4, 'Dead3', 'poisoner', { isDead: true }),
        makeSeat(5, 'Trav1', 'scapegoat', { isTraveller: true }),
        makeSeat(6, 'Trav2', 'beggar', { isTraveller: true }),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <TownSquareRing
          onSelectSeat={() => {}}
          onOpenBluffs={() => {}}
          onOpenModifiers={() => {}}
        />
      </GameProvider>
    );

    // Only 2 non-Traveller players are alive (Alice & Eve), even though 4 total seats are alive
    expect(screen.getByText(/2 non-Travellers alive/i)).toBeInTheDocument();
  });

  it('3. Tor Loric suppresses Minion Info and Demon Info on Night 1 and wakes on Other Nights', () => {
    const seats = [
      makeSeat(0, 'A', 'washerwoman'),
      makeSeat(1, 'B', 'empath'),
      makeSeat(2, 'C', 'chef'),
      makeSeat(3, 'D', 'monk'),
      makeSeat(4, 'E', 'mayor'),
      makeSeat(5, 'F', 'poisoner'),
      makeSeat(6, 'G', 'imp'),
    ];
    const n1 = buildNightSteps('first', tb.characterIds, seats, ['tor'], [], true);
    expect(n1.some((s) => s.id === 'minioninfo')).toBe(false);
    expect(n1.some((s) => s.id === 'demoninfo')).toBe(false);

    const n2 = buildNightSteps('other', tb.characterIds, seats, ['tor'], [], true);
    expect(n2.some((s) => s.id === 'tor')).toBe(true);
  });

  it('4. Pope Loric seeds a duplicate Good character in bag and allows in-play Good bluffs', () => {
    const auto = autoBuildBalancedBag(tb.characterIds, 8, ['pope']);
    expect(auto.bag.reduce((s, e) => s + e.count, 0)).toBe(8);
    expect(auto.bag.some((e) => e.count >= 2)).toBe(true);

    // pickDemonBluffs with allowDuplicates (Pope) can include in-play Good characters
    const tinyScript = ['washerwoman', 'empath', 'chef', 'poisoner', 'imp'];
    const fullBag = [
      { characterId: 'washerwoman', count: 1 },
      { characterId: 'empath', count: 1 },
      { characterId: 'chef', count: 1 },
      { characterId: 'poisoner', count: 1 },
      { characterId: 'imp', count: 1 },
    ];
    expect(pickDemonBluffs(tinyScript, fullBag, {}, [], 3, false)).toHaveLength(0);
    expect(pickDemonBluffs(tinyScript, fullBag, {}, [], 3, true)).toHaveLength(3);
  });

  it('5. Ferryman Fabled restores all dead players ghost votes on demand', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      activeFabledIds: ['ferryman'],
      seats: [
        makeSeat(0, 'A', 'washerwoman', { isDead: true, hasGhostVote: false }),
        makeSeat(1, 'B', 'empath', { isDead: true, hasGhostVote: false }),
        makeSeat(2, 'C', 'imp'),
      ],
    };

    state = gameReducer(state, { type: 'RESTORE_ALL_GHOST_VOTES' });
    expect(state.seats[0].hasGhostVote).toBe(true);
    expect(state.seats[1].hasGhostVote).toBe(true);
  });

  it('6. Official Physical Grimoire Info Tokens (Did you vote/nominate, Use your ability, Good/Evil alignment) & Dusk reminder audit', () => {
    // 6a. Dusk step on Other Nights flags expiring reminders currently placed on seats
    const seats = [
      makeSeat(0, 'Alice', 'empath', {
        reminders: [{ id: 'r1', label: 'Poisoned', sourceCharacterId: 'poisoner' }],
      }),
      makeSeat(1, 'Bob', 'monk', {
        reminders: [{ id: 'r2', label: 'Safe', sourceCharacterId: 'monk' }],
      }),
      makeSeat(2, 'Eve', 'imp'),
    ];
    const n2 = buildNightSteps('other', tb.characterIds, seats, [], [], true);
    const dusk = n2.find((s) => s.id === 'dusk')!;
    expect(dusk.warnings.some((w) => w.includes('Alice') && w.includes('Poisoned'))).toBe(true);

    // 6b. FlashCardOverlay includes official physical info tokens
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /Did you nominate today\?/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Did you vote today\?/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Use your ability\?/i })).toBeInTheDocument();
  });

  it('7. computes official weighted votes for Bureaucrat (x3), Thief (-1), and Demon-killed Banshee (x2), and ignores modifiers when Traveller dies', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Triple', 'washerwoman', {
          reminders: [{ id: 'r1', label: '3 Votes', sourceCharacterId: 'bureaucrat' }],
        }),
        makeSeat(1, 'Neg', 'empath', {
          reminders: [{ id: 'r2', label: 'Negative Vote', sourceCharacterId: 'thief' }],
        }),
        makeSeat(2, 'Ban', 'banshee', {
          isDead: true,
          hasGhostVote: true,
          reminders: [{ id: 'r3', label: 'Has Ability', sourceCharacterId: 'banshee' }],
        }),
        makeSeat(3, 'Normal', 'chef'),
        makeSeat(4, 'Imp', 'imp'),
        makeSeat(5, 'Bur', 'bureaucrat', { isTraveller: true }),
        makeSeat(6, 'Thf', 'thief', { isTraveller: true }),
      ],
    };

    // Triple (+3) + Neg (-1) + Ban (+2) + Normal (+1) = 5 total votes!
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 3,
      nomineeIndex: 4,
      voters: [0, 1, 2, 3],
    });
    expect(state.nominations[0].voteCount).toBe(5);
    expect(state.nominations[0].isOnTheBlock).toBe(true);

    // If Bureaucrat & Thief are exiled/dead, their abilities stop immediately -> Triple (+1) + Neg (+1) = 2
    state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: 5 });
    state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: 6 });
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 0,
      nomineeIndex: 3,
      voters: [0, 1],
    });
    expect(state.nominations[1].voteCount).toBe(2);
  });

  it('8. Night Order notes Zombuul fake-death and Vigormortis/Bone Collector Has Ability dead waking, and Organ Grinder warns on Nominations', () => {
    const seats = [
      makeSeat(0, 'Zom', 'zombuul', { isDead: true }),
      makeSeat(1, 'DeadWitch', 'witch', {
        isDead: true,
        reminders: [{ id: 'r1', label: 'Has Ability', sourceCharacterId: 'vigormortis' }],
      }),
      makeSeat(2, 'OG', 'organgrinder'),
      makeSeat(3, 'A', 'washerwoman'),
      makeSeat(4, 'B', 'empath'),
    ];
    const n2 = buildNightSteps('other', [...tb.characterIds, 'zombuul', 'witch', 'organgrinder'], seats, [], [], true);
    const zomStep = n2.find((s) => s.id === 'zombuul')!;
    expect(zomStep.warnings.some((w) => w.toLowerCase().includes('registers as dead'))).toBe(true);
    const witchStep = n2.find((s) => s.id === 'witch')!;
    expect(witchStep.warnings.some((w) => w.includes('Has Ability'))).toBe(true);

    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 1,
      activeScript: tb,
      seats,
    };
    render(
      <GameProvider initialStateOverride={initial}>
        <NominationsDrawer open onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Organ Grinder in play/i)).toBeInTheDocument();
  });
});
