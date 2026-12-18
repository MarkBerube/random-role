import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import {
  autoBuildBalancedBag,
  buildDrawDeck,
  detectPostDrawPrompts,
  findNoDashiiTownsfolkNeighbors,
} from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { parseScriptJson, exportScriptJson } from '../engine/scriptIO';
import { createInitialState, gameReducer, computeVoteWeight } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import { HomeScreen } from '../components/setup/HomeScreen';
import { RoleDrawFlow } from '../components/draw/RoleDrawFlow';
import { HoldToUnlockButton } from '../components/ui/HoldToUnlockButton';
import { computeRingLayout } from '../components/grimoire/TownSquareRing';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['imp', 'poisoner', 'marionette', 'vortox', 'legion', 'xaan', 'goblin', 'scarletwoman'].includes(characterId)
    ? 'evil'
    : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

describe('Wiki Audit + Adversarial Playtest Bug Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('P1: FlashCardOverlay resets stale customText/pickedChars when switching to non-picker presets', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [makeSeat(0, 'Alice', 'washerwoman'), makeSeat(1, 'Bob', 'imp')],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <FlashCardOverlay open={true} onClose={() => {}} />
      </GameProvider>
    );

    // Pick "You are..." and enter secret note + pick Imp
    fireEvent.click(screen.getByRole('button', { name: 'You are...' }));
    fireEvent.change(screen.getByPlaceholderText(/Optional note/i), { target: { value: 'SECRET SPOILER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Imp' }));

    // Switch to non-picker preset "Use your ability?" and show full-screen card
    fireEvent.click(screen.getByRole('button', { name: 'Use your ability?' }));
    fireEvent.click(screen.getByRole('button', { name: /Show Full-Screen Flash Card/i }));

    expect(screen.getByText('Use your ability?')).toBeInTheDocument();
    expect(screen.queryByText('SECRET SPOILER')).not.toBeInTheDocument();
    expect(screen.queryByText('Imp')).not.toBeInTheDocument();
  });

  it('P2 & P12: EXILE_TRAVELLER rejects non-Travellers, preserves seat with fresh ghost vote, and SeatInspector splits Exile vs Remove', () => {
    const seats = [
      makeSeat(0, 'Alice', 'washerwoman'),
      makeSeat(1, 'Trav', 'bureaucrat', { isTraveller: true, isDead: false, hasGhostVote: false }),
    ];
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats,
    };

    // Guard blocks exiling regular Townsfolk
    state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: 0 });
    expect(state.seats[0].isDead).toBe(false);

    // Exiling Traveller marks dead with fresh ghost vote while keeping seat in circle
    state = gameReducer(state, { type: 'EXILE_TRAVELLER', seatIndex: 1 });
    expect(state.seats).toHaveLength(2);
    expect(state.seats[1].isDead).toBe(true);
    expect(state.seats[1].hasGhostVote).toBe(true);

    // SeatInspectorSheet shows split Exile (Kill) & Remove Seat (Left Game) for alive Traveller
    render(
      <GameProvider initialStateOverride={{ ...state, seats }}>
        <SeatInspectorSheet seatIndex={1} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /Exile \(Kill\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove Seat \(Left Game\)/i })).toBeInTheDocument();
  });

  it('P4: Droisoned Voudon/Banshee/Bureaucrat do not enforce vote locks or multipliers', () => {
    const seats = [
      makeSeat(0, 'Voud', 'voudon', {
        isTraveller: true,
        reminders: [{ id: 'p1', sourceCharacterId: 'poisoner', label: 'Poisoned' }],
      }),
      makeSeat(1, 'Alice', 'washerwoman'),
      makeSeat(2, 'Bob', 'empath'),
      makeSeat(3, 'Cara', 'banshee', {
        isDead: true,
        reminders: [
          { id: 'h1', sourceCharacterId: 'banshee', label: 'Has Ability' },
          { id: 'p2', sourceCharacterId: 'poisoner', label: 'Poisoned' },
        ],
      }),
      makeSeat(4, 'Dave', 'imp'),
    ];

    // Droisoned Banshee gets x1 (not x2)
    expect(computeVoteWeight(seats[3], seats)).toBe(1);

    // Droisoned Voudon allows living players to vote normally
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats,
    };
    const next = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 1,
      nomineeIndex: 4,
      voters: [1, 2],
    });
    expect(next.nominations[0].voteCount).toBe(2);
    expect(next.nominations[0].votesNeeded).toBe(2); // ceil(4 alive / 2) = 2 (NOT Voudon's 1!)
  });

  it('#3, P13, P14, P15: Survives Execution, Day->Night preservation, Butcher 2nd execution, and Resurrection fresh ghost vote + No Ability clear', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      dayPhase: 'day',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alice', 'fool'),
        makeSeat(1, 'Bob', 'slayer', {
          isDead: true,
          hasGhostVote: false,
          reminders: [{ id: 'na', sourceCharacterId: 'slayer', label: 'No Ability' }],
        }),
        makeSeat(2, 'Cara', 'butcher', { isTraveller: true }),
        makeSeat(3, 'Dave', 'imp'),
      ],
    };

    // Reviving Bob clears "No Ability" and restores ghost vote
    state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: 1 });
    expect(state.seats[1].isDead).toBe(false);
    expect(state.seats[1].reminders).toHaveLength(0);
    expect(state.seats[1].hasGhostVote).toBe(true);

    // Nominate Alice with 3 votes -> On the Block
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 1, nomineeIndex: 0, voters: [1, 2, 3] });
    expect(state.nominations[0].isOnTheBlock).toBe(true);
    expect(state.nominations[0].demonVoted).toBe(true);

    // Execute Alice with survives=true (Fool) -> stays alive, clears On the Block, sets executedDiedToday=false
    state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: 0, survives: true });
    expect(state.seats[0].isDead).toBe(false);
    expect(state.executedTodayIndex).toBe(0);
    expect(state.executedDiedToday).toBe(false);
    expect(state.nominations[0].isOnTheBlock).toBe(false);
    expect(state.nominations[0].resolvedByExecution).toBe(true);

    // Butcher 2nd nomination with 2 votes (< previous 3) still goes On the Block because first was resolved!
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 0, nomineeIndex: 1, voters: [0, 2] });
    expect(state.nominations[1].isOnTheBlock).toBe(true);

    // Day -> Night preserves executedTodayIndex & executedDiedToday for Undertaker
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('night');
    expect(state.executedTodayIndex).toBe(0);
    expect(state.executedDiedToday).toBe(false);

    // Undertaker ST Reference reflects survived execution
    const steps = buildNightSteps('other', tb.characterIds, [...state.seats, makeSeat(4, 'Eve', 'undertaker')], [], [], true, {
      dayNumber: 2,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    });
    const undertaker = steps.find((s) => s.id === 'undertaker');
    expect(undertaker?.warnings.some((w) => /survived today/i.test(w))).toBe(true);

    // Night -> Day clears yesterday's execution record
    state = gameReducer(state, { type: 'ADVANCE_PHASE' });
    expect(state.dayPhase).toBe('day');
    expect(state.executedTodayIndex).toBeNull();
  });

  it('#18, P16, P17, P19, P20: CHANGE_SEAT_ROLE preserves alignment & cleans disguised reminders, UNDO restores seatNames, REMOVE_TRAVELLER preserves On-the-Block, NEW_GAME preserves PIN & Loric', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      gmPin: '4321',
      activeLoricIds: ['pope'],
      seatNames: ['Alice', 'Bob', 'Trav'],
      seats: [
        makeSeat(0, 'Alice', 'drunk', {
          perceivedCharacterId: 'empath',
          reminders: [{ id: 'd', sourceCharacterId: 'drunk', label: 'Is the Drunk' }],
        }),
        makeSeat(1, 'Bob', 'imp'),
        makeSeat(2, 'Trav', 'bureaucrat', { isTraveller: true }),
      ],
    };

    // Pit-Hag turns Good Drunk into Imp without resetting alignment -> stays Good & strips Drunk disguise
    state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'imp' });
    expect(state.seats[0].alignment).toBe('good');
    expect(state.seats[0].perceivedCharacterId).toBeUndefined();
    expect(state.seats[0].reminders).toHaveLength(0);

    // Traveller nominates Bob and puts Bob On the Block; then Traveller leaves -> Bob stays On the Block!
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 2, nomineeIndex: 1, voters: [0, 2] });
    expect(state.nominations[0].isOnTheBlock).toBe(true);
    state = gameReducer(state, { type: 'REMOVE_TRAVELLER', seatIndex: 2 });
    expect(state.seats).toHaveLength(2);
    expect(state.nominations).toHaveLength(1);
    expect(state.nominations[0].isOnTheBlock).toBe(true);
    expect(state.nominations[0].departedNominatorName).toBe('Trav');

    // Undo restores Traveller & seatNames
    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats).toHaveLength(3);
    expect(state.seatNames).toEqual(['Alice', 'Bob', 'Trav']);

    // NEW_GAME preserves gmPin, activeLoricIds, and excludes Traveller name
    const restarted = gameReducer(state, { type: 'NEW_GAME', keepScript: true, keepNames: true });
    expect(restarted.gmPin).toBe('4321');
    expect(restarted.activeLoricIds).toEqual(['pope']);
    expect(restarted.seatNames).not.toContain('Trav');
  });

  it('P5, P6, P7, P8, P9, P22, P30, #45, #46: Bag builder invariants (Huntsman+Hermit, Choirboy, Lunatic vs Lil Monsta, Summoner 5p bluffs, Mutual Exclusion)', () => {
    // Huntsman + Hermit never drops Damsel across 40 runs
    const huntsmanHermitScript = [
      'huntsman', 'washerwoman', 'empath', 'chef', 'monk', 'ravenkeeper',
      'damsel', 'hermit', 'drunk', 'recluse',
      'poisoner', 'scarletwoman',
      'imp',
    ];
    for (let i = 0; i < 40; i++) {
      const res = autoBuildBalancedBag(huntsmanHermitScript, 9, [], [], {
        forceRoleIds: ['huntsman', 'hermit'],
      });
      expect(res.bag.some((b) => b.characterId === 'damsel')).toBe(true);
    }

    // Choirboy never overwrites forced Huntsman
    const choirboyScript = [
      'choirboy', 'king', 'huntsman', 'chef', 'empath', 'monk',
      'damsel', 'drunk', 'poisoner', 'imp',
    ];
    for (let i = 0; i < 20; i++) {
      const res = autoBuildBalancedBag(choirboyScript, 7, [], [], {
        forceRoleIds: ['choirboy', 'huntsman'],
      });
      expect(res.bag.some((b) => b.characterId === 'huntsman')).toBe(true);
      expect(res.bag.some((b) => b.characterId === 'king')).toBe(true);
    }

    // Summoner at 5p still receives 3 bluffs
    const summonerScript = [
      'washerwoman', 'empath', 'chef', 'monk', 'slayer', 'ravenkeeper', 'soldier',
      'drunk', 'summoner', 'imp',
    ];
    const sum5 = autoBuildBalancedBag(summonerScript, 5, [], [], { forceRoleIds: ['summoner'] });
    expect(sum5.bluffs).toHaveLength(3);

    // Lil' Monsta never paired with Summoner and never dealt as Lunatic token or player card
    const lmScript = [
      'washerwoman', 'empath', 'chef', 'monk', 'slayer',
      'lunatic', 'summoner', 'poisoner', 'scarletwoman', 'lilmonsta', 'imp',
    ];
    const lmRes = autoBuildBalancedBag(lmScript, 7, [], [], { forceRoleIds: ['lilmonsta', 'lunatic'] });
    expect(lmRes.hasLilMonsta).toBe(true);
    expect(lmRes.bag.some((b) => b.characterId === 'summoner')).toBe(false);
    expect(lmRes.substitutions.lunaticPerceivedId).not.toBe('lilmonsta');

    const { deck } = buildDrawDeck(
      [...lmRes.bag, { characterId: 'lilmonsta', count: 1 }],
      lmRes.substitutions,
      lmScript
    );
    expect(deck.some((t) => t.trueCharacterId === 'lilmonsta' || t.shownCharacterId === 'lilmonsta')).toBe(false);

    // Mutual exclusion: Heretic never auto-paired with Baron
    const hereticScript = [
      'washerwoman', 'empath', 'chef', 'monk', 'slayer', 'ravenkeeper',
      'heretic', 'recluse', 'saint', 'baron', 'poisoner', 'imp',
    ];
    for (let i = 0; i < 20; i++) {
      const res = autoBuildBalancedBag(hereticScript, 7, [], [], { forceRoleIds: ['heretic'] });
      expect(res.bag.some((b) => b.characterId === 'baron')).toBe(false);
    }
  });

  it('#9, #22, #26, #32, #33, P23: Night order engine (No Dashii neighbors, Barista vs Vortox, Bone Collector rewake, Lil Monsta First Night skip, Xaan startingOutsiderCount)', () => {
    // No Dashii skips Outsider & Traveller to poison nearest Townsfolk
    const ndSeats = [
      makeSeat(0, 'ND', 'nodashii'),
      makeSeat(1, 'Out', 'recluse'),
      makeSeat(2, 'TF1', 'empath'),
      makeSeat(3, 'Min', 'poisoner'),
      makeSeat(4, 'TF2', 'chef'),
      makeSeat(5, 'Trav', 'beggar', { isTraveller: true }),
    ];
    const nd = findNoDashiiTownsfolkNeighbors(ndSeats);
    expect(nd?.poisonedSeatIndices.sort()).toEqual([2, 4]);

    // Lil' Monsta First Night skips Minion Info & Demon Info
    const lmNight1 = buildNightSteps(
      'first',
      ['washerwoman', 'poisoner', 'scarletwoman', 'lilmonsta'],
      [makeSeat(0, 'A', 'washerwoman'), makeSeat(1, 'B', 'poisoner'), makeSeat(2, 'C', 'scarletwoman')],
      [],
      [],
      true,
      { hasLilMonsta: true, dayNumber: 1 }
    );
    expect(lmNight1.some((s) => s.id === 'minioninfo' || s.id === 'demoninfo')).toBe(false);
    expect(lmNight1.some((s) => s.id === 'lilmonsta')).toBe(true);

    // Barista Sober & Healthy overrides Vortox + Bone Collector injects dead First-Night-Only Washerwoman + Xaan uses startingOutsiderCount
    const night2Seats = [
      makeSeat(0, 'V', 'vortox'),
      makeSeat(1, 'Emp', 'empath', {
        reminders: [{ id: 'bar', sourceCharacterId: 'barista', label: 'Sober & Healthy' }],
      }),
      makeSeat(2, 'WW', 'washerwoman', {
        isDead: true,
        reminders: [{ id: 'bc', sourceCharacterId: 'bonecollector', label: 'Has Ability' }],
      }),
      makeSeat(3, 'Xn', 'xaan'),
    ];
    const otherSteps = buildNightSteps('other', ['vortox', 'empath', 'washerwoman', 'xaan'], night2Seats, [], [], true, {
      dayNumber: 2,
      startingOutsiderCount: 2,
    });
    const empStep = otherSteps.find((s) => s.id === 'empath');
    expect(empStep?.warnings.some((w) => /overrides Vortox/i.test(w))).toBe(true);
    expect(empStep?.warnings.some((w) => /Xaan Night 2/i.test(w))).toBe(true);
    expect(otherSteps.some((s) => s.id === 'washerwoman')).toBe(true);
  });

  it('P10, P11, P18, #50: Security & persistence hardening (HomeScreen PIN, RoleDrawFlow hold-abort, HoldToUnlock blur & trim, sanitizeGameState fuzz)', () => {
    // sanitizeGameState rejects corrupt payloads cleanly
    expect(sanitizeGameState({ schemaVersion: 1, phase: 'grimoire', activeScript: tb, seats: [null], bag: [] })).toBeNull();
    const okState = sanitizeGameState({
      schemaVersion: 1,
      phase: 'setup',
      activeScript: tb,
      seats: [],
      bag: [{ characterId: 'imp', count: 0 }, { characterId: 'washerwoman', count: 1 }],
      dayNumber: Infinity,
      executedTodayIndex: NaN,
    });
    expect(okState?.bag).toEqual([{ characterId: 'washerwoman', count: 1 }]);
    expect(okState?.dayNumber).toBe(1);
    expect(okState?.executedTodayIndex).toBeNull();

    // HoldToUnlockButton cancels on blur & trims whitespace PIN
    vi.useFakeTimers();
    const onUnlock = vi.fn();
    const { rerender } = render(<HoldToUnlockButton onUnlock={onUnlock} />);
    const btn = screen.getByRole('button', { name: /Hold to Open Grimoire/i });
    fireEvent.keyDown(btn, { key: ' ' });
    fireEvent.blur(btn);
    vi.advanceTimersByTime(2000);
    expect(onUnlock).not.toHaveBeenCalled();

    rerender(<HoldToUnlockButton pin=" 1234 " onUnlock={onUnlock} />);
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(onUnlock).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    // HomeScreen resume prompts PIN when 4-digit PIN is configured
    const pinSession: GameState = {
      ...createInitialState(),
      phase: 'home',
      activeScript: tb,
      gmPin: '9876',
      seats: [makeSeat(0, 'Alice', 'washerwoman')],
    };
    const { unmount } = render(
      <GameProvider initialStateOverride={pinSession}>
        <HomeScreen />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Grimoire/i }));
    expect(screen.getByText(/Storyteller PIN Required/i)).toBeInTheDocument();
    unmount();

    // RoleDrawFlow without PIN still requires Hold-to-Unlock to abort
    const drawState: GameState = {
      ...createInitialState(),
      phase: 'draw',
      activeScript: tb,
      drawDeck: [{ trueCharacterId: 'imp', shownCharacterId: 'imp', alignment: 'evil' }],
      drawCursor: 0,
      drawRevealed: false,
    };
    render(
      <GameProvider initialStateOverride={drawState}>
        <RoleDrawFlow />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Restart setup/i }));
    expect(screen.getByRole('button', { name: /Hold to Abort Draw/i })).toBeInTheDocument();
  });

  it('#24, #31, P25, P32, P33, P41: Atheist Storyteller nomination, Legion only-evil vote, scriptIO custom Fabled/Bootlegger round-trip, and 360px mobile ring geometry', () => {
    // Legion only-evil vote fails to go On the Block
    const legionState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'L1', 'legion'),
        makeSeat(1, 'L2', 'legion'),
        makeSeat(2, 'L3', 'legion'),
        makeSeat(3, 'Good', 'washerwoman'),
      ],
    };
    const afterLegion = gameReducer(legionState, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 0,
      nomineeIndex: 3,
      voters: [0, 1, 2],
    });
    expect(afterLegion.nominations[0].isOnTheBlock).toBe(false);

    // Atheist script offers "The Storyteller" in NominationsDrawer
    const atheistScript = { ...tb, characterIds: [...tb.characterIds, 'atheist'] };
    const { unmount } = render(
      <GameProvider
        initialStateOverride={{
          ...createInitialState(),
          phase: 'grimoire',
          activeScript: atheistScript,
          seats: [makeSeat(0, 'Alice', 'atheist'), makeSeat(1, 'Bob', 'washerwoman')],
        }}
      >
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByRole('option', { name: /The Storyteller \(Atheist script\)/i })).toBeInTheDocument();
    unmount();

    // scriptIO preserves _meta.bootlegger, remindersGlobal, setup:true, and inline custom Fabled on export -> re-import
    const raw = JSON.stringify([
      { id: '_meta', name: 'Bootleg Test', bootlegger: ['All Outsiders wake Night 1.'] },
      {
        id: 'my_fabled',
        name: 'My Fabled',
        team: 'fabled',
        ability: 'Custom rule.',
        remindersGlobal: ['Marked'],
        setup: true,
      },
      'washerwoman',
      'imp',
    ]);
    const parsed1 = parseScriptJson(raw);
    expect(parsed1.script.bootleggerRules).toEqual(['All Outsiders wake Night 1.']);
    expect(parsed1.script.fabledIds).toEqual(['myfabled']);
    const reExported = exportScriptJson(parsed1.script);
    const parsed2 = parseScriptJson(reExported);
    expect(parsed2.script.bootleggerRules).toEqual(['All Outsiders wake Night 1.']);
    expect(parsed2.script.fabledIds).toEqual(['myfabled']);
    expect(resolveCharacter('myfabled', parsed2.script.customCharacters)?.reminders).toContain('Marked');
    expect(resolveCharacter('myfabled', parsed2.script.customCharacters)?.setup).toBe(true);

    // TownSquareRing 360px mobile geometry keeps all 15-seat positions inside horizontal bounds
    const layout15 = computeRingLayout(15, 360, 520);
    for (const p of layout15.positions) {
      expect(p.x - layout15.tokenSize / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + layout15.tokenSize / 2).toBeLessThanOrEqual(360);
    }

    // Marionette + Lil' Monsta post-draw prompt finds Minion neighbors
    const lmSeats = [
      makeSeat(0, 'Alice', 'washerwoman'),
      makeSeat(1, 'Min', 'poisoner'),
      makeSeat(2, 'Bob', 'chef'),
    ];
    const prompts = detectPostDrawPrompts(lmSeats, true, false, [], true);
    expect(prompts.find((p) => p.type === 'marionette')?.eligibleNeighborIndices.sort()).toEqual([0, 2]);
  });
});
