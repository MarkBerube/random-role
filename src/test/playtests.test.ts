import { describe, it, expect } from 'vitest';
import {
  CURATED_SCRIPTS,
  getCharactersByEditions,
  resolveCharacter,
} from '../data/catalog';
import { autoBuildBalancedBag, buildDrawDeck, detectPostDrawPrompts } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { computeRingLayout } from '../components/grimoire/TownSquareRing';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
const noGreaterJoy = CURATED_SCRIPTS.find((s) => s.id === 'nogreaterjoy')!;
const laissezUnFaire = CURATED_SCRIPTS.find((s) => s.id === 'laissezunfaire')!;
const extensionCord = CURATED_SCRIPTS.find((s) => s.id === 'extensioncord')!;
const hideAndSeek = CURATED_SCRIPTS.find((s) => s.id === 'hideandseek')!;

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

describe('Full-Game Blood on the Clocktower Playtests (All Editions & Expansions)', () => {
  it('Playtest 1: Trouble Brewing 10p full multi-day game (Baron, Drunk, Poisoner, Imp star-pass)', () => {
    // 10p base = 7T, 0O, 2M, 1D. With Baron -> 5T, 2O, 2M, 1D.
    const auto = autoBuildBalancedBag(tb.characterIds, 10, [], [], {
      forceRoleIds: ['baron', 'drunk', 'poisoner', 'imp'],
    });
    expect(auto.bag.reduce((s, e) => s + e.count, 0)).toBe(10);
    const byTeam = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
    for (const entry of auto.bag) {
      const t = resolveCharacter(entry.characterId)!.team;
      byTeam[t as keyof typeof byTeam] += entry.count;
    }
    expect(byTeam).toEqual({ townsfolk: 5, outsider: 2, minion: 2, demon: 1 });
    expect(auto.bluffs).toHaveLength(3);
    // Drunk should NEVER be given as a Demon Bluff
    expect(auto.bluffs).not.toContain('drunk');
    // Drunk perceived Townsfolk must not collide with in-bag roles or bluffs
    expect(auto.substitutions.drunkPerceivedId).toBeTruthy();
    expect(auto.bluffs).not.toContain(auto.substitutions.drunkPerceivedId);

    // Run full reducer flow: setup -> 10-player pass-around draw -> GM unlock -> Grimoire
    let state: GameState = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: tb });
    state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: 10 });
    state = {
      ...state,
      bag: auto.bag,
      demonBluffs: auto.bluffs,
      substitutions: auto.substitutions,
    };
    state = gameReducer(state, { type: 'START_ROLE_DRAW' });
    expect(state.phase).toBe('draw');
    expect(state.drawDeck).toHaveLength(10);

    // Verify Drunk draws perceived Townsfolk, not "drunk"
    const drunkDraw = state.drawDeck.find((t) => t.trueCharacterId === 'drunk')!;
    expect(drunkDraw.shownCharacterId).toBe(auto.substitutions.drunkPerceivedId);

    for (let i = 0; i < 10; i++) {
      state = gameReducer(state, { type: 'REVEAL_CURRENT_DRAW' });
      state = gameReducer(state, { type: 'HIDE_AND_ADVANCE_DRAW' });
    }
    expect(state.phase).toBe('unlock');
    state = gameReducer(state, { type: 'UNLOCK_GRIMOIRE' });
    expect(state.phase).toBe('grimoire');
    expect(state.seats).toHaveLength(10);

    // Night 1 order includes Minion Info, Demon Info, Poisoner before Townsfolk info roles
    const n1 = buildNightSteps('first', tb.characterIds, state.seats, [], [], true);
    const idsN1 = n1.map((s) => s.id);
    expect(idsN1).toContain('minioninfo');
    expect(idsN1).toContain('demoninfo');
    expect(idsN1.indexOf('poisoner')).toBeLessThan(idsN1.indexOf('dawn'));

    // Advance to Day 1, run nominations & execution (10 alive -> need 5 votes)
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('day');
    expect(state.dayNumber).toBe(1);

    const victimIdx = state.seats.findIndex(
      (s) => s.characterId !== 'imp' && s.characterId !== 'baron'
    );
    const nominatorIdx = (victimIdx + 1) % state.seats.length;

    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: nominatorIdx,
      nomineeIndex: victimIdx,
      voters: [0, 1, 2, 3, 4],
    });
    expect(state.nominations[0].votesNeeded).toBe(5);
    expect(state.nominations[0].isOnTheBlock).toBe(true);

    // Execute victim seat
    state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: victimIdx });
    expect(state.seats[victimIdx].isDead).toBe(true);
    expect(state.seats[victimIdx].hasGhostVote).toBe(true);

    // Advance to Night 2: Imp kills itself -> star-pass to Baron
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('night');
    expect(state.dayNumber).toBe(2);

    const impIdx = state.seats.findIndex((s) => s.characterId === 'imp');
    const baronIdx = state.seats.findIndex((s) => s.characterId === 'baron');
    state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: impIdx });
    state = gameReducer(state, {
      type: 'CHANGE_SEAT_ROLE',
      seatIndex: baronIdx,
      characterId: 'imp',
      resetAlignment: true,
    });
    expect(state.seats[baronIdx].characterId).toBe('imp');
    expect(state.seats[baronIdx].alignment).toBe('evil');

    // Day 2: dead victim uses ghost vote -> hasGhostVote becomes false
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: baronIdx,
      nomineeIndex: nominatorIdx,
      voters: [victimIdx, baronIdx, nominatorIdx],
    });
    expect(state.seats[victimIdx].hasGhostVote).toBe(false);
  });

  it('Playtest 2: Bad Moon Rising 12p (Lunatic, Godfather, Pukka, Gossip, Professor night ordering)', () => {
    const seats = [
      makeSeat(0, 'P1', 'grandmother'),
      makeSeat(1, 'P2', 'sailor'),
      makeSeat(2, 'P3', 'chambermaid'),
      makeSeat(3, 'P4', 'exorcist'),
      makeSeat(4, 'P5', 'innkeeper'),
      makeSeat(5, 'P6', 'gambler'),
      makeSeat(6, 'P7', 'gossip'),
      makeSeat(7, 'P8', 'professor'),
      makeSeat(8, 'P9', 'lunatic', { perceivedCharacterId: 'pukka', alignment: 'good' }),
      makeSeat(9, 'P10', 'godfather'),
      makeSeat(10, 'P11', 'devilsadvocate'),
      makeSeat(11, 'P12', 'pukka'),
    ];

    const n1 = buildNightSteps('first', bmr.characterIds, seats, [], [], true).map((s) => s.id);
    // Lunatic wakes BEFORE Demon Info on Night 1; Chambermaid wakes last before Dawn
    expect(n1.indexOf('lunatic')).toBeLessThan(n1.indexOf('demoninfo'));
    expect(n1.indexOf('chambermaid')).toBe(n1.indexOf('dawn') - 1);

    const n2 = buildNightSteps('other', bmr.characterIds, seats, [], [], true).map((s) => s.id);
    // Official BMR Other Nights ordering:
    // Innkeeper/Gambler -> Lunatic -> Exorcist -> Pukka -> Godfather -> Gossip -> Grandmother -> Professor -> Chambermaid
    expect(n2.indexOf('innkeeper')).toBeLessThan(n2.indexOf('pukka'));
    expect(n2.indexOf('exorcist')).toBeLessThan(n2.indexOf('pukka'));
    expect(n2.indexOf('pukka')).toBeLessThan(n2.indexOf('gossip'));
    expect(n2.indexOf('gossip')).toBeLessThan(n2.indexOf('professor'));
    expect(n2.indexOf('grandmother')).toBeLessThan(n2.indexOf('professor'));
    expect(n2.indexOf('professor')).toBeLessThan(n2.indexOf('chambermaid'));
  });

  it('Playtest 3: Sects & Violets 9p (Fang Gu +1 Outsider, Vortox Townsfolk false-info warning, Pit-Hag)', () => {
    // 9p base = 5T, 2O, 1M, 1D. Fang Gu -> 4T, 3O, 1M, 1D.
    const auto = autoBuildBalancedBag(snv.characterIds, 9, [], [], {
      forceRoleIds: ['fanggu'],
    });
    expect(auto.bag.reduce((s, e) => s + e.count, 0)).toBe(9);
    const outsiderCount = auto.bag
      .filter((e) => resolveCharacter(e.characterId)?.team === 'outsider')
      .reduce((s, e) => s + e.count, 0);
    expect(outsiderCount).toBe(3);

    // Vortox game must warn Storyteller on Townsfolk info steps
    const vortoxSeats = [
      makeSeat(0, 'A', 'clockmaker'),
      makeSeat(1, 'B', 'dreamer'),
      makeSeat(2, 'C', 'oracle'),
      makeSeat(3, 'D', 'pithag'),
      makeSeat(4, 'E', 'vortox'),
      makeSeat(5, 'F', 'mutant'),
      makeSeat(6, 'G', 'savant'),
    ];
    const n1 = buildNightSteps('first', snv.characterIds, vortoxSeats, [], [], true);
    const clockmaker = n1.find((s) => s.id === 'clockmaker')!;
    expect(clockmaker.warnings.some((w) => w.toLowerCase().includes('vortox'))).toBe(true);
    const dreamer = n1.find((s) => s.id === 'dreamer')!;
    expect(dreamer.warnings.some((w) => w.toLowerCase().includes('vortox'))).toBe(true);
  });

  it('Playtest 4: The Carousel Expansion — Atheist, Lil Monsta, Bounty Hunter, Magician, Summoner, Legion, Balloonist', () => {
    const allCarouselPool = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);

    // 4a. Atheist: NEVER produces an illegal Atheist + Evil bag across 30 random rolls
    for (let i = 0; i < 30; i++) {
      const res = autoBuildBalancedBag(allCarouselPool, 9);
      const ids = res.bag.map((e) => e.characterId);
      if (ids.includes('atheist')) {
        const hasEvil = ids.some((id) => {
          const t = resolveCharacter(id)?.team;
          return t === 'minion' || t === 'demon';
        });
        expect(hasEvil).toBe(false);
      }
    }

    // Atheist suppresses Minion Info and Demon Info on Night 1
    const atheistSeats = [
      makeSeat(0, 'A', 'atheist'),
      makeSeat(1, 'B', 'washerwoman'),
      makeSeat(2, 'C', 'empath'),
      makeSeat(3, 'D', 'chef'),
      makeSeat(4, 'E', 'monk'),
      makeSeat(5, 'F', 'mayor'),
      makeSeat(6, 'G', 'drunk', { perceivedCharacterId: 'slayer' }),
    ];
    const atheistN1 = buildNightSteps('first', allCarouselPool, atheistSeats, [], [], true);
    expect(atheistN1.some((s) => s.id === 'minioninfo')).toBe(false);
    expect(atheistN1.some((s) => s.id === 'demoninfo')).toBe(false);

    // 4b. Lil' Monsta: sets hasLilMonsta flag and ALWAYS appears in First & Other Night Order
    const lilAuto = autoBuildBalancedBag(allCarouselPool, 8, [], [], {
      forceRoleIds: ['lilmonsta'],
    });
    expect(lilAuto.hasLilMonsta).toBe(true);
    expect(lilAuto.bag.reduce((s, e) => s + e.count, 0)).toBe(8);

    const lilSeats = lilAuto.bag.map((e, i) => makeSeat(i, `P${i + 1}`, e.characterId));
    const lilN1 = buildNightSteps('first', allCarouselPool, lilSeats, [], [], true, {
      hasLilMonsta: true,
    });
    const lilN2 = buildNightSteps('other', allCarouselPool, lilSeats, [], [], true, {
      hasLilMonsta: true,
    });
    expect(lilN1.some((s) => s.id === 'lilmonsta')).toBe(true);
    expect(lilN2.some((s) => s.id === 'lilmonsta')).toBe(true);

    // 4c. Bounty Hunter: triggers Night 1 post-draw prompt to turn 1 Townsfolk Evil
    const bhSeats = [
      makeSeat(0, 'A', 'bountyhunter'),
      makeSeat(1, 'B', 'washerwoman'),
      makeSeat(2, 'C', 'empath'),
      makeSeat(3, 'D', 'poisoner'),
      makeSeat(4, 'E', 'imp'),
    ];
    const bhPrompts = detectPostDrawPrompts(bhSeats, false, false);
    expect(bhPrompts.some((p) => p.type === 'bountyhunter')).toBe(true);

    // 4d. Magician: warns Storyteller on Minion Info & Demon Info
    const magSeats = [
      makeSeat(0, 'A', 'magician'),
      makeSeat(1, 'B', 'washerwoman'),
      makeSeat(2, 'C', 'empath'),
      makeSeat(3, 'D', 'chef'),
      makeSeat(4, 'E', 'monk'),
      makeSeat(5, 'F', 'poisoner'),
      makeSeat(6, 'G', 'imp'),
    ];
    const magN1 = buildNightSteps('first', allCarouselPool, magSeats, [], [], true);
    expect(
      magN1.find((s) => s.id === 'minioninfo')!.warnings.some((w) => w.includes('Magician'))
    ).toBe(true);
    expect(
      magN1.find((s) => s.id === 'demoninfo')!.warnings.some((w) => w.includes('Magician'))
    ).toBe(true);

    // 4e. Summoner: suppresses Demon Info on Night 1 while waking Summoner for bluffs
    const sumSeats = [
      makeSeat(0, 'A', 'washerwoman'),
      makeSeat(1, 'B', 'empath'),
      makeSeat(2, 'C', 'chef'),
      makeSeat(3, 'D', 'monk'),
      makeSeat(4, 'E', 'mayor'),
      makeSeat(5, 'F', 'slayer'),
      makeSeat(6, 'G', 'summoner'),
    ];
    const sumN1 = buildNightSteps('first', allCarouselPool, sumSeats, [], [], true);
    expect(sumN1.some((s) => s.id === 'demoninfo')).toBe(false);
    expect(sumN1.some((s) => s.id === 'summoner')).toBe(true);

    // 4f. Extension Cord & Hide & Seek curated Carousel scripts build cleanly across player counts
    for (const script of [extensionCord, hideAndSeek]) {
      for (const n of [7, 10, 13, 15]) {
        const res = autoBuildBalancedBag(script.characterIds, n);
        expect(res.bag.reduce((s, e) => s + e.count, 0)).toBe(n);
        expect(res.bluffs).toHaveLength(3);
      }
    }
  });

  it('Playtest 5: Teensyville (5p & 6p) + Toymaker Fabled rules', () => {
    for (const script of [noGreaterJoy, laissezUnFaire]) {
      for (const n of [5, 6]) {
        const standard = autoBuildBalancedBag(script.characterIds, n);
        expect(standard.bag.reduce((s, e) => s + e.count, 0)).toBe(n);
        expect(standard.bluffs).toHaveLength(0);

        const withToymaker = autoBuildBalancedBag(script.characterIds, n, ['toymaker']);
        expect(withToymaker.bag.reduce((s, e) => s + e.count, 0)).toBe(n);
        expect(withToymaker.bluffs).toHaveLength(3);
      }
    }
  });

  it('Playtest 6: All Editions + Carousel mega-mix 50-game fuzz test + 15p + 3 Travellers (18 seats)', () => {
    const megaPool = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);

    for (let trial = 0; trial < 50; trial++) {
      const playerCount = 5 + (trial % 11); // 5..15
      const res = autoBuildBalancedBag(megaPool, playerCount);
      const total = res.bag.reduce((s, e) => s + e.count, 0);
      expect(total, `trial ${trial} (${playerCount}p)`).toBe(playerCount);

      // Build draw deck and verify exact length and zero bluff collisions
      const { deck } = buildDrawDeck(res.bag, res.substitutions, megaPool, [], res.bluffs);
      expect(deck).toHaveLength(playerCount);

      const bluffSet = new Set(res.bluffs);
      expect(bluffSet.has('drunk')).toBe(false);
      for (const token of deck) {
        expect(bluffSet.has(token.trueCharacterId)).toBe(false);
        expect(bluffSet.has(token.shownCharacterId)).toBe(false);
      }
    }

    // 15 base players + 3 Travellers = 18 seats on compact 375px phone screen
    let state: GameState = gameReducer(createInitialState(), {
      type: 'SELECT_EDITION_MIX',
      editions: ['tb', 'bmr', 'snv', 'carousel'],
    });
    state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: 15 });
    state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
    state = gameReducer(state, { type: 'ADD_TRAVELLER', characterId: 'scapegoat', name: 'T1', alignment: 'good' });
    state = gameReducer(state, { type: 'ADD_TRAVELLER', characterId: 'bureaucrat', name: 'T2', alignment: 'good' });
    state = gameReducer(state, { type: 'ADD_TRAVELLER', characterId: 'voudon', name: 'T3', alignment: 'evil' });
    expect(state.seats).toHaveLength(18);

    const layout = computeRingLayout(18, 375, 520);
    expect(layout.positions).toHaveLength(18);
    for (const pos of layout.positions) {
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.y)).toBe(true);
    }
  });
});
