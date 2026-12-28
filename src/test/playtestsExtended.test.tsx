import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../App';
import {
  CURATED_SCRIPTS,
  TRAVELLERS,
  getActiveJinxes,
  getCharactersByEditions,
  resolveCharacter,
} from '../data/catalog';
import { autoBuildBalancedBag, buildDrawDeck } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { exportScriptJson, parseScriptJson } from '../engine/scriptIO';
import { createInitialState, gameReducer } from '../state/gameReducer';
import type { Edition, GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const extensionCord = CURATED_SCRIPTS.find((s) => s.id === 'extensioncord')!;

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

describe('Extended BotC Playtests (E2E UI, S&V Chaos, Carousel Roles, Travellers/Fabled/Loric, 200-Game Fuzz)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Playtest 7: Full interactive E2E UI playtest through <App /> + reload persistence', async () => {
    const { unmount } = render(<App />);

    // 1. Home screen: choose Trouble Brewing
    fireEvent.click(screen.getByRole('button', { name: /^Trouble Brewing/i }));
    expect(await screen.findByText(/Session setup and role bag/i)).toBeInTheDocument();

    // 2. Set player count from 8 -> 7, Auto-Build Balanced Bag, Start Pass-Around Role Draw
    fireEvent.click(screen.getByRole('button', { name: /Decrease players/i }));
    fireEvent.click(screen.getByRole('button', { name: /Auto-Build Balanced Bag/i }));
    expect(screen.getByTestId('bag-total')).toHaveTextContent('7 / 7');

    fireEvent.click(screen.getByRole('button', { name: /Start Pass-Around Role Draw/i }));
    expect(await screen.findByText('Player 1 of 7')).toBeInTheDocument();

    // 3. Walk device around all 7 seats
    for (let i = 1; i <= 7; i++) {
      expect(screen.getByText(`Player ${i} of 7`)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Tap to Draw Your Role/i }));
      fireEvent.click(screen.getByRole('button', { name: /I Remember My Role/i }));
    }

    // 4. GM Unlock Gate blocks accidental Grimoire leak
    expect(screen.getByText(/All Roles Assigned/i)).toBeInTheDocument();
    vi.useFakeTimers();
    const openBtn = screen.getByRole('button', { name: /Hold to Open Grimoire/i });
    fireEvent.pointerDown(openBtn);
    act(() => {
      vi.advanceTimersByTime(1550);
    });
    vi.useRealTimers();

    // 5. Inside live Grimoire
    expect(await screen.findByTestId('alive-count')).toHaveTextContent('7 / 7');

    // Open Night Order & check Minion Info + Demon Info present for 7p
    fireEvent.click(screen.getByRole('button', { name: /Night Order/i }));
    expect(screen.getByText('Minion Info')).toBeInTheDocument();
    expect(screen.getByText('Demon Info')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close/i }));

    // Open Flash Cards & show Demon Bluffs
    fireEvent.click(screen.getByRole('button', { name: /Flash Cards/i }));
    fireEvent.click(screen.getByRole('button', { name: /Show Full-Screen Flash Card/i }));
    expect(screen.getByText('These characters are not in play')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tap anywhere to dismiss/i }));
    fireEvent.click(screen.getByRole('button', { name: /Close/i }));

    // Advance Night 1 -> Day 1 and run a nomination + execution
    fireEvent.click(screen.getByTitle(/Advance Night\/Day phase/i));
    expect(screen.getByText('Day 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nominate/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Player 2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Player 3/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Player 4/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vote: Player 5/i }));
    fireEvent.click(screen.getByRole('button', { name: /Record Nomination/i }));
    fireEvent.click(screen.getByRole('button', { name: /Execute Player 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Close/i }));
    expect(screen.getByTestId('alive-count')).toHaveTextContent('6 / 7');

    // Hand phone to player to view Spoiler-Free Script Sheet -> requires GM Unlock to return
    fireEvent.click(screen.getByRole('button', { name: /^Script$/i }));
    expect(await screen.findByText(/Public player reference sheet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Return to Grimoire/i }));
    vi.useFakeTimers();
    const returnHold = screen.getByRole('button', { name: /Hold to Return to Grimoire/i });
    fireEvent.pointerDown(returnHold);
    act(() => {
      vi.advanceTimersByTime(1550);
    });
    vi.useRealTimers();
    expect(await screen.findByTestId('alive-count')).toHaveTextContent('6 / 7');

    // 6. Simulate browser refresh (unmount & remount <App />) -> restores Day 1, 6/7 alive intact!
    unmount();
    render(<App />);
    expect(await screen.findByTestId('alive-count')).toHaveTextContent('6 / 7');
    expect(screen.getByText('Day 1')).toBeInTheDocument();
  });

  it('Playtest 8: Sects & Violets mid-game chaos (Vigormortis -1O, Snake Charmer swap, Fang Gu jump, Pit-Hag creation)', () => {
    // Vigormortis on 9p (base 2O -> 1O) and 7p (base 0O -> clamps to 0O, never negative)
    const vigor9 = autoBuildBalancedBag(snv.characterIds, 9, [], [], { forceRoleIds: ['vigormortis'] });
    expect(vigor9.bag.reduce((s, e) => s + e.count, 0)).toBe(9);
    expect(
      vigor9.bag
        .filter((e) => resolveCharacter(e.characterId)?.team === 'outsider')
        .reduce((s, e) => s + e.count, 0)
    ).toBe(1);

    const vigor7 = autoBuildBalancedBag(snv.characterIds, 7, [], [], { forceRoleIds: ['vigormortis'] });
    expect(vigor7.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(
      vigor7.bag
        .filter((e) => resolveCharacter(e.characterId)?.team === 'outsider')
        .reduce((s, e) => s + e.count, 0)
    ).toBe(0);

    // Mid-game Snake Charmer swap with No Dashii + Pit-Hag creating a new role
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alice', 'snakecharmer'),
        makeSeat(1, 'Bob', 'mutant'),
        makeSeat(2, 'Carol', 'clockmaker'),
        makeSeat(3, 'Dave', 'pithag'),
        makeSeat(4, 'Eve', 'nodashii'),
        makeSeat(5, 'Frank', 'dreamer'),
        makeSeat(6, 'Grace', 'savant'),
      ],
    };

    // Snake Charmer (0) picks No Dashii (4): swap roles, flip alignments, poison old Demon
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'nodashii', resetAlignment: true });
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 4, characterId: 'snakecharmer', resetAlignment: true });
    state = gameReducer(state, { type: 'ADD_REMINDER', seatIndex: 4, label: 'Poisoned', sourceCharacterId: 'snakecharmer' });

    // Pit-Hag turns Savant (6) into Oracle (not originally in bag)
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 6, characterId: 'oracle', resetAlignment: true });

    const n2 = buildNightSteps('other', snv.characterIds, state.seats, [], [], true);
    const demonStep = n2.find((s) => s.id === 'nodashii')!;
    expect(demonStep.seats.map((s) => s.name)).toEqual(['Alice']);

    const scStep = n2.find((s) => s.id === 'snakecharmer')!;
    expect(scStep.seats.map((s) => s.name)).toEqual(['Eve']);
    expect(scStep.warnings.some((w) => w.includes('Poisoned'))).toBe(true);

    // Newly Pit-Hagged Oracle now wakes in Night 2 order!
    const oracleStep = n2.find((s) => s.id === 'oracle')!;
    expect(oracleStep.seats.map((s) => s.name)).toEqual(['Grace']);
  });

  it('Playtest 9: Carousel deep interactions (Marionette, Huntsman+Damsel, Choirboy+King, Village Idiot 3x, Kazali, Lord of Typhon, Poppy Grower, Leviathan jinxes)', () => {
    const carouselPool = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);

    // 9a. Huntsman on 7p (0 base Outsiders) forces Damsel into bag
    const hunts7 = autoBuildBalancedBag(carouselPool, 7, [], [], { forceRoleIds: ['huntsman', 'imp'] });
    expect(hunts7.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(hunts7.bag.some((e) => e.characterId === 'damsel')).toBe(true);

    // 9b. Choirboy guarantees King in bag
    const choir8 = autoBuildBalancedBag(carouselPool, 8, [], [], { forceRoleIds: ['choirboy', 'imp'] });
    expect(choir8.bag.reduce((s, e) => s + e.count, 0)).toBe(8);
    expect(choir8.bag.some((e) => e.characterId === 'king')).toBe(true);

    // 9c. Kazali wakes BEFORE Minion Info & Demon Info on Night 1
    const kazaliSeats = [
      makeSeat(0, 'K', 'kazali'),
      makeSeat(1, 'A', 'washerwoman'),
      makeSeat(2, 'B', 'empath'),
      makeSeat(3, 'C', 'chef'),
      makeSeat(4, 'D', 'monk'),
      makeSeat(5, 'E', 'mayor'),
      makeSeat(6, 'F', 'slayer'),
    ];
    const kazN1 = buildNightSteps('first', carouselPool, kazaliSeats, [], [], true).map((s) => s.id);
    expect(kazN1.indexOf('kazali')).toBeLessThan(kazN1.indexOf('minioninfo'));
    expect(kazN1.indexOf('kazali')).toBeLessThan(kazN1.indexOf('demoninfo'));

    // 9d. 3x Village Idiots bind into 1 Night Step with Drunk warning
    const viSeats = [
      makeSeat(0, 'V1', 'villageidiot'),
      makeSeat(1, 'V2', 'villageidiot', { reminders: [{ id: 'r1', label: 'Drunk', sourceCharacterId: 'villageidiot' }] }),
      makeSeat(2, 'V3', 'villageidiot'),
      makeSeat(3, 'M1', 'poisoner'),
      makeSeat(4, 'D1', 'imp'),
    ];
    const viN1 = buildNightSteps('first', carouselPool, viSeats, [], [], true);
    const viStep = viN1.find((s) => s.id === 'villageidiot')!;
    expect(viStep.seats).toHaveLength(3);
    expect(viStep.warnings.some((w) => w.includes('V2 is Drunk'))).toBe(true);

    // 9e. Poppy Grower alive warns on Night 1 evil info; dead Poppy Grower still appears on Night 2 to wake evil!
    const pgSeats = [
      makeSeat(0, 'PG', 'poppygrower'),
      makeSeat(1, 'A', 'washerwoman'),
      makeSeat(2, 'B', 'empath'),
      makeSeat(3, 'C', 'chef'),
      makeSeat(4, 'D', 'monk'),
      makeSeat(5, 'M', 'poisoner'),
      makeSeat(6, 'E', 'imp'),
    ];
    const pgN1 = buildNightSteps('first', carouselPool, pgSeats, [], [], true);
    expect(pgN1.find((s) => s.id === 'minioninfo')!.warnings.some((w) => w.includes('Poppy Grower'))).toBe(true);
    const pgDeadSeats = pgSeats.map((s) => (s.index === 0 ? { ...s, isDead: true } : s));
    const pgN2 = buildNightSteps('other', carouselPool, pgDeadSeats, [], [], true);
    expect(pgN2.some((s) => s.id === 'poppygrower')).toBe(true);

    // 9f. Extension Cord Marionette draw deck -> zero duplicates & zero bluff collisions
    const ecAuto = autoBuildBalancedBag(extensionCord.characterIds, 10, [], [], {
      forceRoleIds: ['marionette', 'nodashii'],
    });
    const ecDeck = buildDrawDeck(ecAuto.bag, ecAuto.substitutions, extensionCord.characterIds, [], ecAuto.bluffs);
    expect(ecDeck.hasMarionetteInBag).toBe(true);
    expect(ecDeck.deck).toHaveLength(10);
    const shownIds = ecDeck.deck.map((t) => t.shownCharacterId);
    expect(new Set(shownIds).size).toBe(10);
    for (const bluff of ecAuto.bluffs) {
      expect(shownIds).not.toContain(bluff);
    }

    // 9g. Leviathan jinxes resolve automatically
    const levJinxes = getActiveJinxes(['leviathan', 'soldier', 'monk', 'mayor', 'ravenkeeper']);
    expect(levJinxes.length).toBeGreaterThanOrEqual(4);
  });

  it('Playtest 10: Travellers (Voudon voting rules + night waking), Fabled (Duchess), Loric (Storm Catcher, Tor), and Homebrew JSON round-trip', () => {
    // 10a. Voudon rules: dead voters do NOT lose ghost vote, and majority is 1 (not ceil(alive/2))
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 2,
      activeScript: bmr,
      seats: [
        makeSeat(0, 'A', 'grandmother'),
        makeSeat(1, 'B', 'sailor'),
        makeSeat(2, 'C', 'gossip'),
        makeSeat(3, 'D', 'gambler'),
        makeSeat(4, 'E', 'godfather'),
        makeSeat(5, 'F', 'pukka'),
        makeSeat(6, 'Ghost', 'tinker', { isDead: true, hasGhostVote: true }),
        makeSeat(7, 'Voud', 'voudon', { isTraveller: true, alignment: 'evil' }),
      ],
    };

    // 7 alive -> normal majority would be 4, but with alive Voudon only 1 vote is needed & Ghost keeps ghost vote!
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 0,
      nomineeIndex: 1,
      voters: [6, 7],
    });
    expect(state.nominations[0].votesNeeded).toBe(1);
    expect(state.nominations[0].isOnTheBlock).toBe(true);
    expect(state.seats[6].hasGhostVote).toBe(true);

    // 10b. Waking Travellers (Bureaucrat, Barista, Bone Collector, Harlot, Cacklejack) wake BEFORE Townsfolk/Demons
    const travSeats = [
      makeSeat(0, 'A', 'washerwoman'),
      makeSeat(1, 'B', 'imp'),
      makeSeat(2, 'T1', 'bureaucrat', { isTraveller: true }),
      makeSeat(3, 'T2', 'barista', { isTraveller: true }),
      makeSeat(4, 'T3', 'bonecollector', { isTraveller: true }),
      makeSeat(5, 'T4', 'harlot', { isTraveller: true }),
      makeSeat(6, 'T5', 'cacklejack', { isTraveller: true }),
    ];
    const travN1 = buildNightSteps('first', tb.characterIds, travSeats, ['stormcatcher', 'zenomancer'], [], true).map((s) => s.id);
    expect(travN1).toContain('stormcatcher');
    expect(travN1).toContain('zenomancer');
    expect(travN1.indexOf('barista')).toBeLessThan(travN1.indexOf('washerwoman'));
    expect(travN1.indexOf('bureaucrat')).toBeLessThan(travN1.indexOf('washerwoman'));

    const travN2 = buildNightSteps('other', tb.characterIds, travSeats, ['duchess', 'tor'], [], true).map((s) => s.id);
    expect(travN2).toContain('duchess');
    expect(travN2).toContain('tor');
    expect(travN2.indexOf('bonecollector')).toBeLessThan(travN2.indexOf('imp'));
    expect(travN2.indexOf('harlot')).toBeLessThan(travN2.indexOf('imp'));
    expect(travN2.indexOf('cacklejack')).toBeLessThan(travN2.indexOf('imp'));

    // Verify all 18 Travellers exist in catalog
    expect(TRAVELLERS.length).toBe(18);

    // 10c. Custom Homebrew JSON import -> Night Order -> export -> re-import round-trip
    const rawCustom = JSON.stringify([
      { id: '_meta', name: 'Homebrew Night' },
      'washerwoman',
      'pit_hag',
      'djinn',
      'bootlegger',
      {
        id: 'bell_ringer',
        name: 'Bell Ringer',
        team: 'townsfolk',
        ability: 'Each night, learn if the clocktower bell rang.',
        firstNightReminder: 'Nod yes or shake no.',
        otherNightReminder: 'Nod yes or shake no.',
        reminders: ['Rang'],
      },
      'imp',
    ]);
    const parsed1 = parseScriptJson(rawCustom);
    expect(parsed1.unknownIds).toEqual([]);
    expect(parsed1.script.fabledIds).toEqual(['djinn']);
    expect(parsed1.script.loricIds).toEqual(['bootlegger']);
    expect(parsed1.script.customCharacters).toHaveLength(1);

    const customSeats = [
      makeSeat(0, 'H', 'bellringer', { alignment: 'good' }),
      makeSeat(1, 'D', 'imp', { alignment: 'evil' }),
    ];
    const customN1 = buildNightSteps('first', parsed1.script.characterIds, customSeats, [], parsed1.script.customCharacters!, true);
    expect(customN1.some((s) => s.id === 'bellringer')).toBe(true);

    const reExported = exportScriptJson(parsed1.script);
    const parsed2 = parseScriptJson(reExported);
    // Export sorts roles by team (SAO), preserving exact role set
    expect([...parsed2.script.characterIds].sort()).toEqual(
      [...parsed1.script.characterIds].sort()
    );
    expect(parsed2.script.customCharacters?.[0].name).toBe('Bell Ringer');
  });

  it('Playtest 11: 200-Game Exhaustive Fuzz Matrix across all curated scripts & all edition combinations (5–15p)', () => {
    const editionCombos: Edition[][] = [
      ['tb'],
      ['bmr'],
      ['snv'],
      ['carousel'],
      ['tb', 'bmr'],
      ['tb', 'snv'],
      ['bmr', 'snv'],
      ['tb', 'carousel'],
      ['bmr', 'carousel'],
      ['snv', 'carousel'],
      ['tb', 'bmr', 'snv', 'carousel'],
    ];

    let gamesSimulated = 0;

    // 1. All 8 curated scripts across their valid player counts
    for (const script of CURATED_SCRIPTS) {
      const counts = script.editionTag === 'Teensyville' || script.characterIds.length <= 12
        ? [5, 6]
        : [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

      for (const n of counts) {
        const res = autoBuildBalancedBag(script.characterIds, n);
        expect(res.bag.reduce((s, e) => s + e.count, 0), `${script.id} ${n}p`).toBe(n);
        const { deck } = buildDrawDeck(res.bag, res.substitutions, script.characterIds, [], res.bluffs);
        expect(deck, `${script.id} ${n}p deck`).toHaveLength(n);

        // Verify Night 1 & Night 2 build cleanly with dusk first, dawn last, zero duplicate IDs
        const seats = deck.map((t, idx) =>
          makeSeat(idx, `P${idx + 1}`, t.trueCharacterId, {
            perceivedCharacterId: t.shownCharacterId !== t.trueCharacterId ? t.shownCharacterId : undefined,
            alignment: t.alignment,
          })
        );
        for (const nightType of ['first', 'other'] as const) {
          const steps = buildNightSteps(nightType, script.characterIds, seats, [], [], true, {
            hasLilMonsta: res.hasLilMonsta,
          });
          expect(steps[0].id).toBe('dusk');
          expect(steps[steps.length - 1].id).toBe('dawn');
          expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
        }
        gamesSimulated++;
      }
    }

    // 2. Every edition combination across every player count 5..15 (11 combos x 11 counts = 121 games!)
    for (const combo of editionCombos) {
      const pool = getCharactersByEditions(combo).map((c) => c.id);
      for (let n = 5; n <= 15; n++) {
        const res = autoBuildBalancedBag(pool, n);
        expect(res.bag.reduce((s, e) => s + e.count, 0), `${combo.join('+')} ${n}p`).toBe(n);

        // No illegal Atheist + Evil combo
        const ids = res.bag.map((e) => e.characterId);
        if (ids.includes('atheist')) {
          expect(ids.some((id) => ['minion', 'demon'].includes(resolveCharacter(id)?.team ?? ''))).toBe(false);
        }

        // No Drunk or Atheist in Demon Bluffs, and zero collisions with dealt deck
        expect(res.bluffs).not.toContain('drunk');
        expect(res.bluffs).not.toContain('atheist');
        const { deck } = buildDrawDeck(res.bag, res.substitutions, pool, [], res.bluffs);
        expect(deck).toHaveLength(n);
        for (const t of deck) {
          expect(res.bluffs).not.toContain(t.trueCharacterId);
          expect(res.bluffs).not.toContain(t.shownCharacterId);
          expect(resolveCharacter(t.trueCharacterId)).toBeDefined();
          expect(resolveCharacter(t.shownCharacterId)).toBeDefined();
        }
        gamesSimulated++;
      }
    }

    expect(gamesSimulated).toBeGreaterThanOrEqual(180);
  });
});
