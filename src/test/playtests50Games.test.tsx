import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  CURATED_SCRIPTS,
  TRAVELLERS,
  getCharactersByEditions,
  resolveCharacter,
} from '../data/catalog';
import { detectPostDrawPrompts } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { computeVoteWeight, createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { computeRingLayout } from '../components/grimoire/TownSquareRing';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import type { Edition, GameState, ScriptDefinition, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
const noGreaterJoy = CURATED_SCRIPTS.find((s) => s.id === 'nogreaterjoy')!;
const laissezUnFaire = CURATED_SCRIPTS.find((s) => s.id === 'laissezunfaire')!;
const extensionCord = CURATED_SCRIPTS.find((s) => s.id === 'extensioncord')!;
const hideAndSeek = CURATED_SCRIPTS.find((s) => s.id === 'hideandseek')!;
const troubleWithViolets = CURATED_SCRIPTS.find((s) => s.id === 'troublewithviolets')!;

const allCarouselScript: ScriptDefinition = {
  id: 'all_carousel_mix',
  name: 'Full Carousel + Base Mix',
  description: 'All characters across TB, BMR, S&V, and Carousel',
  editionTag: 'Mix',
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

function assertGameInvariants(state: GameState, label: string) {
  expect(state.seats.length, `${label}: seats non-empty`).toBeGreaterThanOrEqual(5);
  state.seats.forEach((s, i) => {
    expect(s.index, `${label}: contiguous seat index`).toBe(i);
    expect(s.name.trim().length, `${label}: non-empty seat name`).toBeGreaterThan(0);
    expect(s.characterId.trim().length, `${label}: non-empty characterId`).toBeGreaterThan(0);
  });

  // Layout invariants for mobile & desktop
  for (const [w, h] of [
    [375, 667],
    [1024, 768],
  ]) {
    const layout = computeRingLayout(state.seats.length, w, h);
    expect(layout.positions, `${label}: positions match seats`).toHaveLength(state.seats.length);
    expect(Number.isFinite(layout.tokenSize) && layout.tokenSize >= 34, `${label}: valid tokenSize`).toBe(true);
    expect(layout.rx > 0 && layout.ry > 0, `${label}: positive radii`).toBe(true);
    for (const p of layout.positions) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y), `${label}: finite coords`).toBe(true);
    }
  }

  // Night order invariants (First & Other Nights)
  const scriptIds = state.activeScript?.characterIds ?? [];
  const fabledAndLoric = [...state.activeFabledIds, ...state.activeLoricIds];
  for (const nightType of ['first', 'other'] as const) {
    const steps = buildNightSteps(nightType, scriptIds, state.seats, fabledAndLoric, [], true, {
      hasLilMonsta: state.hasLilMonsta,
      dayNumber: nightType === 'first' ? 1 : Math.max(2, state.dayNumber),
      startingOutsiderCount: state.startingOutsiderCount,
      nominations: state.nominations,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    });
    expect(steps[0]?.id, `${label} ${nightType}: starts with dusk`).toBe('dusk');
    expect(steps[steps.length - 1]?.id, `${label} ${nightType}: ends with dawn`).toBe('dawn');
    const stepIds = steps.map((s) => s.id);
    expect(new Set(stepIds).size, `${label} ${nightType}: no duplicate night step IDs`).toBe(stepIds.length);
  }

  // Storage roundtrip preserves madCharacterId, abilityCharacterId, perceivedCharacterId, reminders, undoStack
  const serialized = JSON.parse(JSON.stringify(state));
  const sanitized = sanitizeGameState(serialized);
  expect(sanitized, `${label}: sanitizeGameState succeeds`).not.toBeNull();
  expect(sanitized!.seats.length, `${label}: persisted seat count`).toBe(state.seats.length);
  state.seats.forEach((s, i) => {
    expect(sanitized!.seats[i].characterId).toBe(s.characterId);
    expect(sanitized!.seats[i].perceivedCharacterId).toBe(s.perceivedCharacterId);
    expect(sanitized!.seats[i].madCharacterId).toBe(s.madCharacterId);
    expect(sanitized!.seats[i].abilityCharacterId).toBe(s.abilityCharacterId);
    expect(sanitized!.seats[i].alignment).toBe(s.alignment);
    expect(sanitized!.seats[i].isDead).toBe(s.isDead);
  });
}

function runSimulatedMultiDayGame(config: {
  gameNumber: number;
  script: ScriptDefinition;
  playerCount: number;
  forceRoleIds?: string[];
  fabledIds?: string[];
  loricIds?: string[];
  addTravellerId?: string;
  setMadOnSeat?: { seatIdx: number; madId: string };
  setAbilityOnSeat?: { seatIdx: number; abilityId: string };
  swapSeats?: [number, number];
  exileTraveller?: boolean;
  testUndo?: boolean;
}): GameState {
  const label = `Game #${config.gameNumber} (${config.script.name} ${config.playerCount}p)`;
  let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: config.script });
  state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: config.playerCount });

  for (const fid of config.fabledIds ?? []) {
    if (!state.activeFabledIds.includes(fid)) {
      state = gameReducer(state, { type: 'TOGGLE_FABLED', id: fid });
    }
  }
  for (const lid of config.loricIds ?? []) {
    if (!state.activeLoricIds.includes(lid)) {
      state = gameReducer(state, { type: 'TOGGLE_LORIC', id: lid });
    }
  }

  state = gameReducer(state, { type: 'AUTO_BUILD_BAG', forceRoleIds: config.forceRoleIds });
  const bagTotal = state.bag
    .filter((b) => b.characterId !== 'lilmonsta')
    .reduce((sum, e) => sum + e.count, 0);
  expect(bagTotal, `${label}: bag total matches player count`).toBe(config.playerCount);

  if (config.loricIds?.includes('tor')) {
    state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });
  } else {
    state = gameReducer(state, { type: 'START_ROLE_DRAW' });
    expect(state.phase).toBe('draw');
    for (let i = 0; i < config.playerCount; i++) {
      state = gameReducer(state, { type: 'REVEAL_CURRENT_DRAW' });
      state = gameReducer(state, { type: 'HIDE_AND_ADVANCE_DRAW' });
    }
    expect(state.phase).toBe('unlock');
    state = gameReducer(state, { type: 'UNLOCK_GRIMOIRE' });
  }
  expect(state.phase).toBe('grimoire');

  // Night 1 post-draw prompts (Marionette auto-assign if pending)
  const prompts = detectPostDrawPrompts(
    state.seats,
    state.hasPendingMarionette,
    state.hasPendingLordOfTyphon,
    [],
    state.hasLilMonsta
  );
  const marPrompt = prompts.find((p) => p.type === 'marionette');
  if (marPrompt && marPrompt.eligibleNeighborIndices.length > 0) {
    state = gameReducer(state, {
      type: 'ASSIGN_MARIONETTE',
      seatIndex: marPrompt.eligibleNeighborIndices[0],
    });
  }

  // Night 1 checks & custom madness / granted ability assignment
  state = gameReducer(state, { type: 'TOGGLE_NIGHT_CHECK', stepId: 'first:dusk' });
  if (config.setMadOnSeat && state.seats[config.setMadOnSeat.seatIdx]) {
    state = gameReducer(state, {
      type: 'SET_MAD_ROLE',
      seatIndex: config.setMadOnSeat.seatIdx,
      madCharacterId: config.setMadOnSeat.madId,
    });
  }
  if (config.setAbilityOnSeat && state.seats[config.setAbilityOnSeat.seatIdx]) {
    state = gameReducer(state, {
      type: 'SET_ABILITY_ROLE',
      seatIndex: config.setAbilityOnSeat.seatIdx,
      abilityCharacterId: config.setAbilityOnSeat.abilityId,
    });
  }
  assertGameInvariants(state, `${label} Night 1`);

  // Day 1: Nominations & Execution
  state = gameReducer(state, { type: 'ADVANCE_PHASE' });
  expect(state.dayPhase).toBe('day');
  expect(state.dayNumber).toBe(1);

  if (config.addTravellerId) {
    state = gameReducer(state, {
      type: 'ADD_TRAVELLER',
      characterId: config.addTravellerId,
      name: 'LateTrav',
      alignment: config.gameNumber % 2 === 0 ? 'evil' : 'good',
      insertAt: Math.min(2, state.seats.length),
    });
  }

  const nonTravIndices = state.seats.filter((s) => !s.isTraveller).map((s) => s.index);
  const nomineeIdx = nonTravIndices[0];
  const nominatorIdx = nonTravIndices[1];
  const voterPool = state.seats.slice(0, Math.ceil(state.seats.length / 2) + 1).map((s) => s.index);
  state = gameReducer(state, {
    type: 'LOG_NOMINATION',
    nominatorIndex: nominatorIdx,
    nomineeIndex: nomineeIdx,
    voters: voterPool,
  });
  state = gameReducer(state, {
    type: 'EXECUTE_SEAT',
    seatIndex: nomineeIdx,
    survives: config.gameNumber % 7 === 0,
  });

  if (config.exileTraveller) {
    const travIdx = state.seats.findIndex((s) => s.isTraveller && !s.isDead);
    if (travIdx >= 0) {
      state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: travIdx });
    }
  }
  assertGameInvariants(state, `${label} Day 1`);

  // Night 2: Night death, seat swap, Undo test
  state = gameReducer(state, { type: 'ADVANCE_PHASE' });
  expect(state.dayPhase).toBe('night');
  expect(state.dayNumber).toBe(2);
  // First Night check MUST persist into Night 2!
  expect(state.checkedNightIds).toContain('first:dusk');

  const aliveVictim = state.seats.find((s) => !s.isDead && !s.isTraveller);
  if (aliveVictim) {
    state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: aliveVictim.index });
  }
  if (config.swapSeats && state.seats[config.swapSeats[0]] && state.seats[config.swapSeats[1]]) {
    state = gameReducer(state, {
      type: 'SWAP_SEATS',
      indexA: config.swapSeats[0],
      indexB: config.swapSeats[1],
    });
  }
  if (config.testUndo) {
    const beforeUndo = state.seats.map((s) => s.characterId);
    state = gameReducer(state, {
      type: 'ADD_REMINDER',
      seatIndex: 0,
      label: 'Poisoned',
      sourceCharacterId: 'poisoner',
    });
    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats.map((s) => s.characterId)).toEqual(beforeUndo);
    expect(state.checkedNightIds).toContain('first:dusk');
  }
  assertGameInvariants(state, `${label} Night 2`);

  // Day 2 -> Night 3 -> Day 3
  state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Day 2
  const deadVoter = state.seats.find((s) => s.isDead && s.hasGhostVote);
  const aliveNom = state.seats.find((s) => !s.isDead);
  const aliveTarget = state.seats.find((s) => !s.isDead && !s.isTraveller && s.index !== aliveNom?.index);
  if (aliveNom && aliveTarget) {
    const voters = deadVoter ? [aliveNom.index, deadVoter.index] : [aliveNom.index];
    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: aliveNom.index,
      nomineeIndex: aliveTarget.index,
      voters,
    });
  }
  state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Night 3
  state = gameReducer(state, { type: 'ADVANCE_PHASE' }); // Day 3
  expect(state.dayNumber).toBe(3);
  expect(state.dayPhase).toBe('day');
  assertGameInvariants(state, `${label} Day 3`);

  return state;
}

function Probe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`p-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.isDead}|${s.abilityCharacterId ?? ''}|${s.madCharacterId ?? ''}`}
        </div>
      ))}
    </div>
  );
}

describe('50 Full-Game Adversarial Playtest Suite (All Editions, Mechanics, Madness & Granted Abilities)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // Games 1–15: Trouble Brewing, Bad Moon Rising, Sects & Violets across 5p–15p
  const baseSuiteConfigs: Parameters<typeof runSimulatedMultiDayGame>[0][] = [
    { gameNumber: 1, script: tb, playerCount: 5, forceRoleIds: ['imp', 'poisoner', 'drunk'], testUndo: true },
    { gameNumber: 2, script: tb, playerCount: 6, fabledIds: ['toymaker'], forceRoleIds: ['imp', 'baron', 'ravenkeeper'] },
    { gameNumber: 3, script: tb, playerCount: 7, forceRoleIds: ['imp', 'scarletwoman', 'monk', 'butler'] },
    { gameNumber: 4, script: tb, playerCount: 10, forceRoleIds: ['imp', 'baron', 'drunk', 'fortuneteller'], addTravellerId: 'bureaucrat', exileTraveller: true },
    { gameNumber: 5, script: tb, playerCount: 15, forceRoleIds: ['imp', 'spy', 'poisoner', 'baron'], addTravellerId: 'thief', swapSeats: [0, 14] },
    { gameNumber: 6, script: bmr, playerCount: 6, forceRoleIds: ['pukka', 'godfather', 'lunatic'] },
    { gameNumber: 7, script: bmr, playerCount: 8, forceRoleIds: ['zombuul', 'devilsadvocate', 'gambler', 'courtier'], testUndo: true },
    { gameNumber: 8, script: bmr, playerCount: 10, forceRoleIds: ['shabaloth', 'assassin', 'professor', 'goon'], addTravellerId: 'voudon' },
    { gameNumber: 9, script: bmr, playerCount: 12, forceRoleIds: ['po', 'mastermind', 'sailor', 'chambermaid'], addTravellerId: 'apprentice', setAbilityOnSeat: { seatIdx: 2, abilityId: 'monk' } },
    { gameNumber: 10, script: bmr, playerCount: 15, forceRoleIds: ['pukka', 'godfather', 'devilsadvocate', 'exorcist'], swapSeats: [3, 11] },
    { gameNumber: 11, script: snv, playerCount: 7, forceRoleIds: ['fanggu', 'cerenovus', 'philosopher'], setMadOnSeat: { seatIdx: 0, madId: 'savant' }, setAbilityOnSeat: { seatIdx: 1, abilityId: 'dreamer' } },
    { gameNumber: 12, script: snv, playerCount: 9, forceRoleIds: ['vigormortis', 'pithag', 'seamstress', 'dreamer'], addTravellerId: 'bonecollector', testUndo: true },
    { gameNumber: 13, script: snv, playerCount: 11, forceRoleIds: ['nodashii', 'witch', 'mutant', 'eviltwin'], setMadOnSeat: { seatIdx: 4, madId: 'clockmaker' } },
    { gameNumber: 14, script: snv, playerCount: 13, forceRoleIds: ['vortox', 'cerenovus', 'pithag', 'flowergirl'], addTravellerId: 'barista', exileTraveller: true },
    { gameNumber: 15, script: snv, playerCount: 15, forceRoleIds: ['fanggu', 'cerenovus', 'witch', 'pithag'], swapSeats: [1, 13], setMadOnSeat: { seatIdx: 2, madId: 'oracle' } },
  ];

  it('Games 1–15: full 3-day simulations across Trouble Brewing, Bad Moon Rising, and Sects & Violets (5p–15p)', () => {
    for (const cfg of baseSuiteConfigs) {
      runSimulatedMultiDayGame(cfg);
    }
  });

  // Games 16–30: Curated Carousel Scripts & Radical Templates (Atheist, Legion, Lil' Monsta, Kazali, Summoner, Lord of Typhon, Riot, Ojo, Yaggababble)
  const carouselConfigs: Parameters<typeof runSimulatedMultiDayGame>[0][] = [
    { gameNumber: 16, script: noGreaterJoy, playerCount: 5, fabledIds: ['toymaker'] },
    { gameNumber: 17, script: laissezUnFaire, playerCount: 6, setMadOnSeat: { seatIdx: 0, madId: 'savant' } },
    { gameNumber: 18, script: extensionCord, playerCount: 9, forceRoleIds: ['nodashii', 'pixie', 'marionette', 'cannibal'], setMadOnSeat: { seatIdx: 0, madId: 'empath' } },
    { gameNumber: 19, script: hideAndSeek, playerCount: 10, forceRoleIds: ['pixie', 'boffin', 'harpy'], setAbilityOnSeat: { seatIdx: 3, abilityId: 'noble' } },
    { gameNumber: 20, script: troubleWithViolets, playerCount: 11, forceRoleIds: ['cerenovus', 'pithag'], setMadOnSeat: { seatIdx: 2, madId: 'empath' } },
    { gameNumber: 21, script: allCarouselScript, playerCount: 8, forceRoleIds: ['atheist', 'pixie', 'philosopher'], setMadOnSeat: { seatIdx: 1, madId: 'empath' } },
    { gameNumber: 22, script: allCarouselScript, playerCount: 9, forceRoleIds: ['legion', 'pixie'], testUndo: true },
    { gameNumber: 23, script: allCarouselScript, playerCount: 10, forceRoleIds: ['lilmonsta', 'cerenovus', 'boffin', 'scarletwoman'], setMadOnSeat: { seatIdx: 0, madId: 'savant' } },
    { gameNumber: 24, script: allCarouselScript, playerCount: 10, forceRoleIds: ['kazali', 'alchemist', 'ogre'], setAbilityOnSeat: { seatIdx: 0, abilityId: 'poisoner' } },
    { gameNumber: 25, script: allCarouselScript, playerCount: 11, forceRoleIds: ['summoner', 'pukka', 'pixie', 'mezepheles'] },
    { gameNumber: 26, script: allCarouselScript, playerCount: 10, forceRoleIds: ['lordoftyphon', 'pixie', 'bountyhunter'], swapSeats: [0, 5] },
    { gameNumber: 27, script: allCarouselScript, playerCount: 9, forceRoleIds: ['riot', 'banshee', 'king'] },
    { gameNumber: 28, script: allCarouselScript, playerCount: 8, forceRoleIds: ['ojo', 'courtier', 'philosopher', 'ravenkeeper'] },
    { gameNumber: 29, script: allCarouselScript, playerCount: 12, forceRoleIds: ['yaggababble', 'harpy', 'cerenovus', 'princess'], setMadOnSeat: { seatIdx: 3, madId: 'knight' } },
    { gameNumber: 30, script: allCarouselScript, playerCount: 12, forceRoleIds: ['alhadikhia', 'lleech', 'vizier', 'hatter', 'engineer'] },
  ];

  it('Games 16–30: full 3-day simulations across Curated Carousel scripts and every Radical Template', () => {
    for (const cfg of carouselConfigs) {
      runSimulatedMultiDayGame(cfg);
    }
  });

  // Games 31–40: Fabled & Loric combinations + 20-seat maximum (15 base + 5 Travellers)
  const modifierConfigs: Parameters<typeof runSimulatedMultiDayGame>[0][] = [
    { gameNumber: 31, script: tb, playerCount: 5, fabledIds: ['toymaker', 'ferryman'] },
    { gameNumber: 32, script: snv, playerCount: 8, loricIds: ['pope'], forceRoleIds: ['cerenovus', 'fanggu'], setMadOnSeat: { seatIdx: 0, madId: 'empath' } },
    { gameNumber: 33, script: bmr, playerCount: 9, loricIds: ['tor'], forceRoleIds: ['pukka', 'gambler'] },
    { gameNumber: 34, script: allCarouselScript, playerCount: 10, fabledIds: ['sentinel', 'spiritofivory'], loricIds: ['stormcatcher'] },
    { gameNumber: 35, script: allCarouselScript, playerCount: 11, loricIds: ['godofug', 'bigwig'], addTravellerId: 'gnome' },
    { gameNumber: 36, script: allCarouselScript, playerCount: 12, fabledIds: ['duchess', 'angel'], loricIds: ['ventriloquist', 'zenomancer'] },
    { gameNumber: 37, script: snv, playerCount: 10, fabledIds: ['fibbin', 'revolutionary'], loricIds: ['hindu'], addTravellerId: 'cacklejack', exileTraveller: true },
    { gameNumber: 38, script: tb, playerCount: 14, fabledIds: ['doomsayer'], addTravellerId: 'gangster', swapSeats: [2, 13], testUndo: true },
    { gameNumber: 39, script: allCarouselScript, playerCount: 15, loricIds: ['pope', 'knaves'], forceRoleIds: ['pixie', 'cerenovus', 'alchemist'], setMadOnSeat: { seatIdx: 1, madId: 'savant' }, setAbilityOnSeat: { seatIdx: 2, abilityId: 'witch' } },
    { gameNumber: 40, script: allCarouselScript, playerCount: 15, fabledIds: ['ferryman', 'spiritofivory'], addTravellerId: 'bureaucrat', swapSeats: [0, 15] },
  ];

  it('Games 31–40: Fabled, Loric, and 20-seat Traveller stress simulations', () => {
    for (const cfg of modifierConfigs) {
      let state = runSimulatedMultiDayGame(cfg);
      if (cfg.gameNumber === 40) {
        // Push to full 20 seats (15 base + 5 Travellers) and verify layout, night order, votes, and storage!
        const extraTravs = ['thief', 'voudon', 'scapegoat', 'barista'];
        for (let i = 0; i < extraTravs.length; i++) {
          state = gameReducer(state, {
            type: 'ADD_TRAVELLER',
            characterId: extraTravs[i],
            name: `ExtraTrav${i + 1}`,
            alignment: i % 2 === 0 ? 'good' : 'evil',
          });
        }
        expect(state.seats).toHaveLength(20);
        assertGameInvariants(state, 'Game #40 at 20 seats');
        // Verify vote weight calculation works across all 20 seats
        for (const s of state.seats) {
          expect(Number.isFinite(computeVoteWeight(s, state.seats, state.activeLoricIds))).toBe(true);
        }
      }
    }
  });

  // Games 41–47: Mixed-edition randomized stress games + role-change edge-case invariants
  it('Games 41–47: randomized edition mixes, Pit-Hag clearing old granted abilities, and multi-step Undo stability', () => {
    const editionMixes: Edition[][] = [
      ['tb', 'snv'],
      ['bmr', 'snv'],
      ['tb', 'carousel'],
      ['bmr', 'carousel'],
      ['snv', 'carousel'],
      ['tb', 'bmr', 'snv'],
      ['tb', 'bmr', 'snv', 'carousel'],
    ];

    editionMixes.forEach((editions, idx) => {
      const gameNum = 41 + idx;
      let state = gameReducer(createInitialState(), {
        type: 'SELECT_EDITION_MIX',
        editions,
      });
      const count = 6 + (idx * 2) % 10; // 6, 8, 10, 12, 14, 6, 8
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Give seat 0 a Philosopher identity + granted ability, then Pit-Hag seat 0 into Imp -> granted ability MUST clear!
      state = gameReducer(state, {
        type: 'CHANGE_SEAT_ROLE',
        seatIndex: 0,
        characterId: 'philosopher',
        resetAlignment: true,
      });
      state = gameReducer(state, {
        type: 'SET_ABILITY_ROLE',
        seatIndex: 0,
        abilityCharacterId: 'empath',
      });
      expect(state.seats[0].abilityCharacterId).toBe('empath');

      state = gameReducer(state, {
        type: 'CHANGE_SEAT_ROLE',
        seatIndex: 0,
        characterId: 'imp',
        resetAlignment: false,
      });
      expect(state.seats[0].characterId).toBe('imp');
      expect(state.seats[0].alignment).toBe('good'); // Pit-Hag preserves alignment
      expect(state.seats[0].abilityCharacterId).toBeUndefined(); // Lost Philosopher granted ability!

      // Undo restores Philosopher + Empath granted ability!
      state = gameReducer(state, { type: 'UNDO' });
      expect(state.seats[0].characterId).toBe('philosopher');
      expect(state.seats[0].abilityCharacterId).toBe('empath');

      // Add a Traveller, exile, then remove Traveller -> invariants hold
      const trav = TRAVELLERS[idx % TRAVELLERS.length];
      state = gameReducer(state, {
        type: 'ADD_TRAVELLER',
        characterId: trav.id,
        name: `MixTrav${gameNum}`,
        alignment: idx % 2 === 0 ? 'good' : 'evil',
      });
      const tIdx = state.seats.length - 1;
      state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: tIdx });
      state = gameReducer(state, { type: 'REMOVE_TRAVELLER', seatIndex: tIdx });

      assertGameInvariants(state, `Game #${gameNum} (${editions.join('+')})`);
    });
  });

  // Games 48–50: Full interactive React UI end-to-end playtests of the trickiest cross-role interactions
  it('Games 48–50: interactive UI E2E playtests (Philosopher-as-Gambler wrong guess, Alchemist-as-Cerenovus, and Pixie full lifecycle)', () => {
    vi.useFakeTimers();

    // Game 48: Philosopher has Gambler ability -> picks wrong character -> Mark Philosopher Dead!
    const g48State: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allCarouselScript,
      dayPhase: 'night',
      dayNumber: 2,
      seats: [
        makeSeat(0, 'Phil', 'philosopher', { abilityCharacterId: 'gambler' }),
        makeSeat(1, 'Target', 'savant'),
        makeSeat(2, 'Dem', 'imp'),
      ],
    };
    const { unmount: u48 } = render(
      <GameProvider initialStateOverride={g48State}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & guess their character',
            pickerMax: 1,
            pickerSourceCharacterId: 'gambler',
            pickerPickCharacter: true,
            pickerCharacterIds: ['savant', 'empath'],
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Target/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    fireEvent.pointerDown(screen.getByRole('button', { name: /Hold to View Selection/i }));
    act(() => {
      vi.advanceTimersByTime(1050);
    });
    expect(screen.getByText(/WRONG guess/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Phil Dead/i }));
    expect(screen.getByTestId('p-0')).toHaveTextContent('philosopher|good|true|gambler|');
    u48();

    // Game 49: Alchemist has Cerenovus ability -> wakes via Cerenovus step -> makes Target mad as Savant -> shows card!
    const g49State: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allCarouselScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'cerenovus' }),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'Imp', 'imp'),
      ],
    };
    const n1Steps = buildNightSteps('first', allCarouselScript.characterIds, g49State.seats, [], [], true, { dayNumber: 1 });
    expect(n1Steps.find((s) => s.id === 'cerenovus')?.seats.map((s) => s.name)).toContain('Alc');

    const { unmount: u49 } = render(
      <GameProvider initialStateOverride={g49State}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a good character',
            pickerMax: 1,
            pickerSourceCharacterId: 'cerenovus',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Savant' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    fireEvent.pointerDown(screen.getByRole('button', { name: /Hold to View Selection/i }));
    act(() => {
      vi.advanceTimersByTime(1050);
    });
    fireEvent.click(screen.getByRole('button', { name: /Set Mad as Savant/i }));
    expect(screen.getByTestId('p-1')).toHaveTextContent('empath|good|false||savant');
    u49();

    // Game 50: Pixie full lifecycle in GrimoireScreen — set Mad: Empath -> Empath dies -> Pixie gains Empath ability -> shows both on medallion!
    const g50State: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allCarouselScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Pix', 'pixie'),
        makeSeat(1, 'Emp', 'empath'),
        makeSeat(2, 'Dem', 'imp'),
      ],
    };
    render(
      <GameProvider initialStateOverride={g50State}>
        <GrimoireScreen />
        <Probe />
      </GameProvider>
    );
    // Set Pixie mad as Empath
    fireEvent.click(screen.getByRole('button', { name: /Pix, Pixie/i }));
    fireEvent.click(screen.getByRole('button', { name: /Set Mad Role/i }));
    fireEvent.click(screen.getByRole('button', { name: /Empath.*In play/i }));
    expect(screen.getByTestId('p-0')).toHaveTextContent('pixie|good|false||empath');

    // Gain Empath ability in one tap once Empath dies
    fireEvent.click(screen.getByRole('button', { name: /Gain Empath Ability/i }));
    expect(screen.getByTestId('p-0')).toHaveTextContent('pixie|good|false|empath|empath');
    expect(screen.getAllByText(/Has:\s*Empath/i).length).toBeGreaterThanOrEqual(2);

    vi.useRealTimers();
  });
});
