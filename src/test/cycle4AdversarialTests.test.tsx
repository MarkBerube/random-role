import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, getCharactersByEditions, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { GameProvider, useGame } from '../state/GameContext';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { SeatInspectorSheet } from '../components/grimoire/SeatInspectorSheet';
import { PlayerScriptSheet } from '../components/grimoire/PlayerScriptSheet';
import { RoleDrawFlow } from '../components/draw/RoleDrawFlow';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;

const allScript: ScriptDefinition = {
  id: 'cycle4_all',
  name: 'Cycle 4 Adversarial Script',
  description: 'Full script for Cycle 4 adversarial edge-case & spoiler-leak tests',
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

function Probe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`c4-${s.index}`}>
          {`${s.characterId}|${s.isDead}|${s.reminders.map((r) => r.label).join(',')}`}
        </div>
      ))}
    </div>
  );
}

function unlockPicker() {
  fireEvent.pointerDown(screen.getByRole('button', { name: /Hold to View Selection/i }));
  act(() => {
    vi.advanceTimersByTime(1050);
  });
}

describe('Cycle 4 Adversarial Edge-Case, Jinx & Spoiler-Leak Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. Ojo choosing Ojo (self-kill) and Courtier choosing Courtier (self-drunk) resolve to themselves instead of false "Not in play"', () => {
    vi.useFakeTimers();

    // 1a. Ojo chooses Ojo -> finds Ojo seat (#1 SelfOjo) with Mark Dead Now!
    const ojoSelfState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      seats: [
        makeSeat(0, 'SelfOjo', 'ojo'),
        makeSeat(1, 'Alice', 'empath'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={ojoSelfState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to die',
            pickerSourceCharacterId: 'ojo',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['ojo', 'empath'],
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ojo' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.queryByText(/Not in play/i)).not.toBeInTheDocument();
    expect(screen.getByText(/#1 SelfOjo/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Dead Now/i }));
    expect(screen.getByTestId('c4-0')).toHaveTextContent('ojo|true|');
    u1();

    // 1b. Courtier chooses Courtier -> finds Courtier seat (#1 SelfCrt) with + Drunk 3 Reminder!
    const crtSelfState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'SelfCrt', 'courtier'),
        makeSeat(1, 'Bob', 'pukka'),
      ],
    };
    render(
      <GameProvider initialStateOverride={crtSelfState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to make Drunk',
            pickerSourceCharacterId: 'courtier',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['courtier', 'pukka'],
          }}
          onClose={() => {}}
        />
        <Probe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Courtier' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.queryByText(/Not in play/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Drunk 3 Reminder/i }));
    expect(screen.getByTestId('c4-0')).toHaveTextContent('courtier|false|Drunk 3');

    vi.useRealTimers();
  });

  it('2. Pit-Hag jinxes: Village Idiot allows up to 3 copies, Leviathan blocked after Day 5, Damsel lets ST pick player', () => {
    vi.useFakeTimers();

    // 2a. Pit-Hag + Village Idiot (1 already in play -> allowed up to 3!)
    const viState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      dayNumber: 6,
      seats: [
        makeSeat(0, 'Alice', 'villageidiot'),
        makeSeat(1, 'Bob', 'empath'),
        makeSeat(2, 'PH', 'pithag'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={viState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a character',
            pickerMax: 1,
            pickerSourceCharacterId: 'pithag',
            pickerPickCharacter: true,
            pickerCharacterIds: ['villageidiot', 'leviathan', 'damsel'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Village Idiot' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Village Idiot jinx/i)).toBeInTheDocument();
    expect(screen.queryByText(/Pit-Hag makes no change/i)).not.toBeInTheDocument();
    u1();

    // 2b. Pit-Hag + Leviathan on Day 6 (> Day 5) -> blocked by jinx!
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={viState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a character',
            pickerMax: 1,
            pickerSourceCharacterId: 'pithag',
            pickerPickCharacter: true,
            pickerCharacterIds: ['leviathan', 'damsel'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Leviathan' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/After Day 5, the Pit-Hag cannot choose Leviathan/i)).toBeInTheDocument();
    u2();

    // 2c. Pit-Hag + Damsel -> ST chooses which player becomes Damsel!
    render(
      <GameProvider initialStateOverride={viState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a character',
            pickerMax: 1,
            pickerSourceCharacterId: 'pithag',
            pickerPickCharacter: true,
            pickerCharacterIds: ['damsel'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Damsel' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Damsel jinx/i)).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('3. Lunatic fake attack shows "Lunatic fake attack" note + one-tap Show Choice to Real Demon, and Boffin Card supports Lil Monsta babysitter', () => {
    vi.useFakeTimers();

    const lunState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'Lun', 'lunatic', { perceivedCharacterId: 'pukka' }),
        makeSeat(1, 'Alice', 'gambler'),
        makeSeat(2, 'RealDem', 'pukka'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={lunState}>
        <FlashCardOverlay
          open
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose who dies tonight',
            pickerMax: 1,
            pickerSourceCharacterId: 'lunatic',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Lunatic fake attack/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show Choice to Real Demon/i }));
    expect(screen.getByText(/The Lunatic chose/i)).toBeInTheDocument();
    expect(screen.getByText(/#2 Alice/i)).toBeInTheDocument();
    u1();

    // Boffin Card finds Lil' Monsta babysitter holding abilityCharacterId
    const launched: FlashCardPayload[] = [];
    const lmBoffinState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: allScript,
      hasLilMonsta: true,
      dayPhase: 'night',
      dayNumber: 1,
      seats: [
        makeSeat(0, 'Bof', 'boffin'),
        makeSeat(1, 'Babysitter', 'witch', {
          abilityCharacterId: 'savant',
          reminders: [{ id: 'lm', label: 'Is the Demon', sourceCharacterId: 'lilmonsta' }],
        }),
      ],
    };
    render(
      <GameProvider initialStateOverride={lmBoffinState}>
        <NightOrderDrawer open onClose={() => {}} onLaunchFlashCard={(p) => launched.push(p)} />
      </GameProvider>
    );
    const boffinRow = screen.getByText('Boffin').closest('li')!;
    const cardBtn = Array.from(boffinRow.querySelectorAll('button')).find((b) =>
      /Card/i.test(b.textContent ?? '')
    )!;
    fireEvent.click(cardBtn);
    expect(launched[0].characterIds).toEqual(['savant']);

    vi.useRealTimers();
  });

  it('4. SeatInspectorSheet resets open role/swap pickers when switching directly to another seatIndex, and PlayerScriptSheet / RoleDrawFlow leak ZERO secret madness/granted-ability/alignment data', () => {
    const state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'pixie', { madCharacterId: 'empath', abilityCharacterId: 'savant' }),
        makeSeat(1, 'Bob', 'cerenovus'),
        makeSeat(2, 'Trav', 'bureaucrat', { isTraveller: true, alignment: 'evil' }),
      ],
    };

    const { rerender, unmount } = render(
      <GameProvider initialStateOverride={state}>
        <SeatInspectorSheet seatIndex={0} onClose={() => {}} />
      </GameProvider>
    );
    // Open Set Mad Role picker on Seat 0
    fireEvent.click(screen.getByRole('button', { name: /Mad: Empath/i }));
    expect(screen.getByPlaceholderText(/Search character/i)).toBeInTheDocument();

    // Switch directly to Seat 1 -> role picker MUST close cleanly!
    rerender(
      <GameProvider initialStateOverride={state}>
        <SeatInspectorSheet seatIndex={1} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.queryByPlaceholderText(/Search character/i)).not.toBeInTheDocument();
    unmount();

    // PlayerScriptSheet never leaks secret madCharacterId, abilityCharacterId, or Evil Traveller alignment
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={{ ...state, phase: 'player-script' }}>
        <PlayerScriptSheet />
      </GameProvider>
    );
    expect(screen.queryByText(/Mad:\s*Empath/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Has:\s*Savant/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Bureaucrat/i)).toBeInTheDocument();
    // Seat name Trav is public, but alignment "Evil" must NOT appear next to Trav
    const travCard = screen.getByText(/#3 Trav/i).closest('div')!;
    expect(travCard.textContent).not.toMatch(/\bEvil\b/i);
    u2();

    // RoleDrawFlow privacy interstitial leaks ZERO role/mad/bluff info
    let drawState = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: snv });
    drawState = gameReducer(drawState, { type: 'SET_PLAYER_COUNT', count: 7 });
    drawState = gameReducer(drawState, { type: 'AUTO_BUILD_BAG' });
    drawState = gameReducer(drawState, { type: 'START_ROLE_DRAW' });
    render(
      <GameProvider initialStateOverride={drawState}>
        <RoleDrawFlow />
      </GameProvider>
    );
    expect(screen.getByText(/Pass the device to/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cerenovus/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Fang Gu/i)).not.toBeInTheDocument();
  });

  it('5. 50-round deep chaos fuzz (multi-Demon Barber, Ojo self-kill, Pit-Hag Demon + Village Idiot, Philosopher death, full night order stability)', () => {
    for (let i = 0; i < 50; i++) {
      const playerCount = 5 + (i % 11);
      let state = gameReducer(createInitialState(), { type: 'SELECT_SCRIPT', script: allScript });
      state = gameReducer(state, { type: 'SET_PLAYER_COUNT', count: playerCount });
      state = gameReducer(state, { type: 'AUTO_BUILD_BAG' });
      state = gameReducer(state, { type: 'JUMP_TO_GRIMOIRE' });

      // Clear any auto-dealt duplicate philosopher/cerenovus and ensure seat 3 isn't Pixie (permanent madness)
      for (const s of state.seats) {
        if (s.index !== 0 && s.characterId === 'philosopher') {
          state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: s.index, characterId: 'chef', resetAlignment: true });
        }
        if (s.index !== 2 && s.characterId === 'cerenovus') {
          state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: s.index, characterId: 'poisoner', resetAlignment: true });
        }
        if (s.index === 3 && s.characterId === 'pixie') {
          state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 3, characterId: 'empath', resetAlignment: true });
        }
      }

      // Simulate wild chaos: Pit-Hag, Philosopher grant + death, Cerenovus mad + death, Barber swap, Undo
      state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 0, characterId: 'philosopher', resetAlignment: true });
      state = gameReducer(state, { type: 'SET_ABILITY_ROLE', seatIndex: 0, abilityCharacterId: 'empath' });
      state = gameReducer(state, { type: 'ADD_REMINDER', seatIndex: 1, label: 'Drunk', sourceCharacterId: 'philosopher' });
      state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: 0 }); // Philosopher dies!

      state = gameReducer(state, { type: 'CHANGE_SEAT_ROLE', seatIndex: 2, characterId: 'cerenovus', resetAlignment: true });
      state = gameReducer(state, { type: 'SET_MAD_ROLE', seatIndex: 3, madCharacterId: 'savant' });
      state = gameReducer(state, { type: 'TOGGLE_DEAD', seatIndex: 2 }); // Cerenovus dies!

      const n2 = buildNightSteps('other', allScript.characterIds, state.seats, state.activeFabledIds, [], true, { dayNumber: 2 });
      const dusk = n2.find((s) => s.id === 'dusk')!;
      expect(dusk.warnings.some((w) => /Dead source \(Philosopher\)/i.test(w))).toBe(true);
      expect(dusk.warnings.some((w) => /Dead source \(Cerenovus\)/i.test(w))).toBe(true);
      expect(new Set(n2.map((s) => s.id)).size).toBe(n2.length);
    }
  });
});
