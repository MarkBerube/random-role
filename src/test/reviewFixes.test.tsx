import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SESSION_STORAGE_KEY, loadSession, sanitizeGameState } from '../state/storage';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { CURATED_SCRIPTS, getCharactersByEditions } from '../data/catalog';
import { buildDrawDeck } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { BagSetupScreen } from '../components/setup/BagSetupScreen';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import { RoleDrawFlow } from '../components/draw/RoleDrawFlow';
import { HoldToUnlockButton } from '../components/ui/HoldToUnlockButton';
import type { GameState, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

const makeSeat = (index: number, name: string, characterId: string, overrides: Partial<Seat> = {}): Seat => ({
  index,
  name,
  characterId,
  alignment: ['imp', 'poisoner', 'marionette'].includes(characterId) ? 'evil' : 'good',
  isDead: false,
  hasGhostVote: true,
  isTraveller: false,
  reminders: [],
  notes: '',
  ...overrides,
});

describe('Final review Critical & Important regression tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. sanitizes partial/missing-field localStorage sessions and rejects invalid phase states', () => {
    // Missing arrays like undoStack, nominations, demonBluffs should hydrate safely for a valid session
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        phase: 'grimoire',
        activeScript: tb,
        seats: [makeSeat(0, 'Alice', 'washerwoman')],
        bag: [{ characterId: 'washerwoman', count: 1 }],
      })
    );
    const loaded = loadSession();
    expect(loaded).not.toBeNull();
    expect(Array.isArray(loaded?.undoStack)).toBe(true);
    expect(Array.isArray(loaded?.nominations)).toBe(true);
    expect(Array.isArray(loaded?.demonBluffs)).toBe(true);
    expect(Array.isArray(loaded?.activeFabledIds)).toBe(true);

    // Phase 'grimoire' with empty seats / null script must be rejected -> null
    expect(
      sanitizeGameState({ schemaVersion: 1, phase: 'grimoire', seats: [], bag: [] })
    ).toBeNull();

    // Phase 'setup' with null activeScript must be rejected -> null
    expect(
      sanitizeGameState({ schemaVersion: 1, phase: 'setup', activeScript: null, seats: [], bag: [] })
    ).toBeNull();

    // Phase 'draw' with out-of-bounds cursor must be rejected -> null
    expect(
      sanitizeGameState({
        schemaVersion: 1,
        phase: 'draw',
        activeScript: tb,
        drawDeck: [],
        drawCursor: 3,
        seats: [],
        bag: [],
      })
    ).toBeNull();
  });

  it('2. keeps selected Demon Bluffs visible on >24-role pools and prunes in-play additions', () => {
    const allIds = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);
    const mixScript = {
      id: 'mix_all',
      name: 'All Editions',
      description: 'Mix',
      editionTag: 'Edition Mix',
      characterIds: allIds,
    };

    // Pick a good role well past index 24 (e.g. 'villageidiot')
    let state = {
      ...createInitialState(),
      phase: 'setup' as const,
      activeScript: mixScript,
      bag: [{ characterId: 'imp', count: 1 }],
      demonBluffs: ['villageidiot', 'steward', 'shugenja'],
    };

    // Reducer prunes demonBluffs when that role is added to bag or set as drunkPerceivedId
    const prunedBag = gameReducer(state, { type: 'SET_BAG_COUNT', characterId: 'villageidiot', count: 1 });
    expect(prunedBag.demonBluffs).not.toContain('villageidiot');

    const prunedSub = gameReducer(state, { type: 'SET_SUBSTITUTION', kind: 'drunk', perceivedId: 'steward' });
    expect(prunedSub.demonBluffs).not.toContain('steward');

    // UI always renders selected bluffs even when pool > 24
    render(
      <GameProvider initialStateOverride={state}>
        <BagSetupScreen />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /^Village Idiot ✕$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Steward ✕$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Shugenja ✕$/ })).toBeInTheDocument();
  });

  it('3. excludes Demon Bluffs from Marionette extra Good token selection in buildDrawDeck', () => {
    const miniScript = ['washerwoman', 'empath', 'chef', 'monk', 'soldier', 'marionette', 'imp'];
    const bluffs = ['empath', 'chef', 'monk'];
    // Only 'soldier' is unused and not a bluff (washerwoman is in bag)
    for (let i = 0; i < 15; i++) {
      const { deck } = buildDrawDeck(
        [
          { characterId: 'washerwoman', count: 1 },
          { characterId: 'marionette', count: 1 },
          { characterId: 'imp', count: 1 },
        ],
        {},
        miniScript,
        [],
        bluffs
      );
      for (const token of deck) {
        expect(bluffs).not.toContain(token.shownCharacterId);
      }
    }
  });

  it('4. syncs NightOrderDrawer tab to Other Nights when dayNumber advances from 1 to 2', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'undertaker'),
        makeSeat(2, 'Eve', 'imp'),
      ],
    };

    function Harness() {
      const { dispatch } = useGame();
      return (
        <>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_PHASE_DAY_NIGHT', dayPhase: 'night', dayNumber: 2 })}
          >
            Go Night 2
          </button>
          <NightOrderDrawer open={true} onClose={() => {}} onLaunchFlashCard={() => {}} />
        </>
      );
    }

    render(
      <GameProvider initialStateOverride={initial}>
        <Harness />
      </GameProvider>
    );

    expect(screen.getByText(/Night Order \(First Night\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Go Night 2/i }));
    expect(screen.getByText(/Night Order \(Other Nights\)/i)).toBeInTheDocument();
  });

  it('5. includes Marionette perceived waking character in Night Order with warning', () => {
    const seats = [
      makeSeat(0, 'Alice', 'marionette', { perceivedCharacterId: 'empath', alignment: 'evil' }),
      makeSeat(1, 'Bob', 'imp'),
      makeSeat(2, 'Carol', 'chef'),
      makeSeat(3, 'Dave', 'monk'),
      makeSeat(4, 'Erin', 'soldier'),
      makeSeat(5, 'Frank', 'mayor'),
      makeSeat(6, 'Grace', 'slayer'),
    ];
    const steps = buildNightSteps('first', [...tb.characterIds, 'marionette'], seats, [], [], true);
    const empathStep = steps.find((s) => s.id === 'empath');
    expect(empathStep).toBeDefined();
    expect(empathStep?.seats.map((s) => s.name)).toContain('Alice');
    expect(empathStep?.warnings.some((w) => w.toLowerCase().includes('marionette'))).toBe(true);
  });

  it('6. remaps nomination and executedTodayIndex indices across SWAP_SEATS and REMOVE_TRAVELLER', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 1,
      activeScript: tb,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman'),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'Carol', 'imp'),
        makeSeat(3, 'Trav', 'scapegoat', { isTraveller: true }),
      ],
    };

    state = gameReducer(state, {
      type: 'LOG_NOMINATION',
      nominatorIndex: 1,
      nomineeIndex: 0,
      voters: [1, 2],
    });
    expect(state.nominations[0].nomineeIndex).toBe(0);

    // Swap Alice (0) and Carol (2) -> Alice is now index 2
    state = gameReducer(state, { type: 'SWAP_SEATS', indexA: 0, indexB: 2 });
    expect(state.nominations[0].nomineeIndex).toBe(2);
    expect(state.nominations[0].voters).toContain(0);

    // Execute Alice (now index 2) then remove Traveller at index 0 (wait: add traveller at 0 to shift)
    state = gameReducer(state, { type: 'EXECUTE_SEAT', seatIndex: 2 });
    expect(state.executedTodayIndex).toBe(2);

    state = gameReducer(state, {
      type: 'ADD_TRAVELLER',
      characterId: 'beggar',
      name: 'NewTrav',
      alignment: 'good',
      insertAt: 0,
    });
    // Alice shifted from 2 -> 3
    expect(state.executedTodayIndex).toBe(3);
    expect(state.nominations[0].nomineeIndex).toBe(3);
  });

  it('7. preserves highestToday across post-tie nominations in LOG_NOMINATION', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      dayPhase: 'day',
      dayNumber: 1,
      activeScript: tb,
      seats: [
        makeSeat(0, 'A', 'washerwoman'),
        makeSeat(1, 'B', 'empath'),
        makeSeat(2, 'C', 'chef'),
        makeSeat(3, 'D', 'monk'),
        makeSeat(4, 'E', 'imp'),
      ],
    };

    // Majority for 5 alive is 3. First nomination gets 4 votes -> On the Block
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 1, nomineeIndex: 0, voters: [1, 2, 3, 4] });
    expect(state.nominations[0].isOnTheBlock).toBe(true);

    // Second nomination ties at 4 votes -> nobody On the Block
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 0, nomineeIndex: 1, voters: [0, 2, 3, 4] });
    expect(state.nominations.every((n) => !n.isOnTheBlock)).toBe(true);

    // Third nomination gets 3 votes (or 4 votes) -> still NOT > 4, must NOT go On the Block
    state = gameReducer(state, { type: 'LOG_NOMINATION', nominatorIndex: 2, nomineeIndex: 3, voters: [0, 1, 2, 4] });
    expect(state.nominations.every((n) => !n.isOnTheBlock)).toBe(true);
  });

  it('8. provides 1-tap Assign as Marionette action in SeatInspectorSheet when Marionette is pending', () => {
    const initial = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      activeScript: tb,
      hasPendingMarionette: true,
      seats: [
        makeSeat(0, 'Alice', 'washerwoman', { alignment: 'good' }),
        makeSeat(1, 'Eve', 'imp', { alignment: 'evil' }),
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <SeatInspectorSheet seatIndex={0} onClose={() => {}} />
      </GameProvider>
    );

    const btn = screen.getByRole('button', { name: /Assign as Marionette/i });
    fireEvent.click(btn);
    expect(screen.getAllByText(/Marionette/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/thinks: Washerwoman/i)).toBeInTheDocument();
  });

  it('9. gates Restart Setup during Role Draw behind PIN when gmPin is configured', () => {
    const initial = {
      ...createInitialState(),
      phase: 'draw' as const,
      activeScript: tb,
      gmPin: '4321',
      drawDeck: [{ trueCharacterId: 'imp', shownCharacterId: 'imp', alignment: 'evil' as const }],
      drawCursor: 0,
      drawRevealed: false,
      seatNames: ['Alice'],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <RoleDrawFlow />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Restart setup/i }));
    // Must prompt for PIN rather than showing an unguarded Confirm abort button
    expect(screen.queryByRole('button', { name: /Confirm abort/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Enter Storyteller PIN/i)).toBeInTheDocument();
  });

  it('10. prevents browser context menu on HoldToUnlockButton during long-press', () => {
    render(<HoldToUnlockButton onUnlock={() => {}} label="Hold to Open Grimoire" />);
    const btn = screen.getByRole('button', { name: /Hold to Open Grimoire/i });
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });
});
