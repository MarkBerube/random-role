import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { buildNightSteps } from '../engine/nightOrder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';
import { GameProvider, useGame } from '../state/GameContext';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { NightOrderDrawer } from '../components/grimoire/NightOrderDrawer';
import { FlashCardOverlay } from '../components/grimoire/FlashCardOverlay';
import { NominationsDrawer } from '../components/grimoire/NominationsDrawer';
import { StorytellerStatsModal } from '../components/grimoire/StorytellerStatsModal';
import type { FlashCardPayload, GameState, ScriptDefinition, Seat } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
const bmr = CURATED_SCRIPTS.find((s) => s.id === 'bmr')!;
const snv = CURATED_SCRIPTS.find((s) => s.id === 'snv')!;

const megaScript: ScriptDefinition = {
  id: 'audit_50_rounds',
  name: '50-Round Wiki Audit Script',
  description: 'Full cross-edition script covering TB, BMR, S&V, Carousel, Travellers, and Loric',
  editionTag: 'Audit',
  characterIds: [
    'washerwoman', 'librarian', 'empath', 'fortuneteller', 'monk', 'ravenkeeper',
    'butler', 'drunk', 'recluse', 'poisoner', 'imp',
    'sailor', 'chambermaid', 'exorcist', 'gambler', 'courtier', 'professor',
    'goon', 'godfather', 'devilsadvocate', 'pukka',
    'dreamer', 'snakecharmer', 'seamstress', 'philosopher', 'savant', 'pithag', 'cerenovus', 'fanggu',
    'alchemist', 'balloonist', 'boffin', 'cannibal', 'cultleader', 'engineer', 'huntsman',
    'knight', 'noble', 'pixie', 'preacher', 'princess', 'damsel', 'hatter', 'ogre',
    'harpy', 'mezepheles', 'summoner', 'vizier', 'widow', 'lleech', 'lordoftyphon', 'ojo', 'riot', 'yaggababble',
  ],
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

function StateProbe() {
  const { state } = useGame();
  return (
    <div>
      {state.seats.map((s) => (
        <div key={s.index} data-testid={`seat-${s.index}`}>
          {`${s.characterId}|${s.alignment}|${s.isDead}|${s.abilityCharacterId ?? ''}|${s.madCharacterId ?? ''}|${s.reminders.map((r) => r.label).join(',')}`}
        </div>
      ))}
    </div>
  );
}

function unlockPicker() {
  const holdBtn = screen.getByRole('button', { name: /Hold to View Selection/i });
  fireEvent.pointerDown(holdBtn);
  act(() => {
    vi.advanceTimersByTime(1050);
  });
}

describe('50-Round BotC Wiki Rules & Role-Interaction Audit', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // Rounds 1–6: Granted Ability tracking (abilityCharacterId) for Alchemist, Philosopher, Boffin, Cannibal, Apprentice, Pixie
  it('Rounds 1–6: sets, clears, undoes, persists, and displays granted abilityCharacterId across Grimoire, Seat Inspector, and Stats', () => {
    let state: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      seats: [
        makeSeat(0, 'Alice', 'alchemist'),
        makeSeat(1, 'Bob', 'pixie', { madCharacterId: 'empath' }),
        makeSeat(2, 'Cara', 'imp'),
      ],
    };

    // Round 1: Alchemist granted Poisoner ability
    state = gameReducer(state, {
      type: 'SET_ABILITY_ROLE',
      seatIndex: 0,
      abilityCharacterId: 'poisoner',
    });
    expect(state.seats[0].abilityCharacterId).toBe('poisoner');

    // Round 2: Persists through sanitizeGameState & strips invalid values
    const sanitized = sanitizeGameState(JSON.parse(JSON.stringify(state)));
    expect(sanitized?.seats[0].abilityCharacterId).toBe('poisoner');
    const dirty = JSON.parse(JSON.stringify(state));
    dirty.seats[0].abilityCharacterId = '  ';
    expect(sanitizeGameState(dirty)?.seats[0].abilityCharacterId).toBeUndefined();

    // Round 3: Clear & Undo
    state = gameReducer(state, { type: 'SET_ABILITY_ROLE', seatIndex: 0, abilityCharacterId: undefined });
    expect(state.seats[0].abilityCharacterId).toBeUndefined();
    state = gameReducer(state, { type: 'UNDO' });
    expect(state.seats[0].abilityCharacterId).toBe('poisoner');

    // Round 4: Town Square medallion displays "Has: Poisoner" and Seat Inspector offers one-tap "Gain Mad Ability" for Pixie
    render(
      <GameProvider initialStateOverride={state}>
        <GrimoireScreen />
        <StateProbe />
      </GameProvider>
    );
    expect(screen.getByText(/Has:\s*Poisoner/i)).toBeInTheDocument();

    // Open Pixie's seat and click "Gain Mad Ability: Empath"
    fireEvent.click(screen.getByRole('button', { name: /Bob, Pixie/i }));
    fireEvent.click(screen.getByRole('button', { name: /Gain Empath Ability/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('pixie|good|false|empath|empath|');

    // Round 5: Clear granted ability from Seat Inspector
    fireEvent.click(screen.getByRole('button', { name: /Clear granted ability/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('pixie|good|false||empath|');
  });

  // Rounds 7–13: Automatic Night Order waking for granted abilities + Stats visibility
  it('Rounds 7–13: wakes Alchemist, Philosopher, Boffin-Demon, Apprentice, and Cannibal at their granted ability night step and displays in Stats', () => {
    const seats = [
      makeSeat(0, 'Alc', 'alchemist', { abilityCharacterId: 'poisoner' }),
      makeSeat(1, 'Phil', 'philosopher', { abilityCharacterId: 'dreamer' }),
      makeSeat(2, 'Dem', 'imp', { abilityCharacterId: 'empath' }), // Boffin ability!
      makeSeat(3, 'App', 'apprentice', { isTraveller: true, alignment: 'good', abilityCharacterId: 'monk' }),
      makeSeat(4, 'Can', 'cannibal', { abilityCharacterId: 'fortuneteller' }),
      makeSeat(5, 'Bof', 'boffin'),
    ];

    // First Night: Poisoner (Alchemist), Dreamer (Philosopher), Empath (Boffin-Imp), Fortune Teller (Cannibal) all wake in-play!
    const n1 = buildNightSteps('first', megaScript.characterIds, seats, [], [], true, { dayNumber: 1 });
    expect(n1.find((s) => s.id === 'poisoner')?.seats.map((s) => s.name)).toContain('Alc');
    expect(n1.find((s) => s.id === 'poisoner')?.warnings.some((w) => /Alc.*Poisoner ability/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'dreamer')?.seats.map((s) => s.name)).toContain('Phil');
    expect(n1.find((s) => s.id === 'empath')?.seats.map((s) => s.name)).toContain('Dem');
    expect(n1.find((s) => s.id === 'fortuneteller')?.seats.map((s) => s.name)).toContain('Can');

    // Other Nights: Monk (Apprentice) wakes in-play!
    const n2 = buildNightSteps('other', megaScript.characterIds, seats, [], [], true, { dayNumber: 2 });
    expect(n2.find((s) => s.id === 'monk')?.seats.map((s) => s.name)).toContain('App');

    // StorytellerStatsModal surfaces granted abilities
    const statsState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      seats,
    };
    render(
      <GameProvider initialStateOverride={statsState}>
        <StorytellerStatsModal open={true} onClose={() => {}} onSelectSeat={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Has Poisoner ability/i)).toBeInTheDocument();
  });

  // Rounds 14–22: NightOrderDrawer Pick accuracy (missing picks added, erroneous picks removed, First vs Other night)
  it('Rounds 14–22: fixes NightOrderDrawer Pick buttons for Ravenkeeper, Ogre, Ojo, Philosopher, Courtier, Engineer, Hatter, Balloonist, Cult Leader, Barista, Godfather, Lord of Typhon, Summoner', () => {
    const launched: FlashCardPayload[] = [];
    const firstNightSeats = [
      makeSeat(0, 'Ogr', 'ogre'),
      makeSeat(1, 'Bal', 'balloonist'),
      makeSeat(2, 'Cul', 'cultleader'),
      makeSeat(3, 'Bar', 'barista', { isTraveller: true }),
      makeSeat(4, 'God', 'godfather'),
      makeSeat(5, 'Lot', 'lordoftyphon'),
      makeSeat(6, 'Sum', 'summoner'),
      makeSeat(7, 'Phl', 'philosopher'),
      makeSeat(8, 'Crt', 'courtier'),
      makeSeat(9, 'Eng', 'engineer'),
    ];
    const n1State: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats: firstNightSeats,
    };

    const { unmount } = render(
      <GameProvider initialStateOverride={n1State}>
        <NightOrderDrawer
          open={true}
          onClose={() => {}}
          onLaunchFlashCard={(p) => launched.push(p)}
        />
      </GameProvider>
    );

    // Roles that DO NOT pick a player on Night 1 must NOT show Pick
    expect(screen.queryByRole('button', { name: /Pick target for Balloonist/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pick target for Cult Leader/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pick target for Barista/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pick target for Godfather/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pick target for Lord of Typhon/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pick target for Summoner/i })).not.toBeInTheDocument();

    // Ogre DOES pick on Night 1 (and excludes self!)
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Ogre/i }));
    expect(launched[0].pickerExcludeSeatIndices).toEqual([0]);

    // Philosopher, Courtier, Engineer launch character-only pickers!
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Philosopher/i }));
    expect(launched[1].pickerCharacterOnly).toBe(true);
    expect(launched[1].pickerCharacterIds).toContain('empath');
    expect(launched[1].pickerCharacterIds).not.toContain('imp');

    fireEvent.click(screen.getByRole('button', { name: /Pick target for Courtier/i }));
    expect(launched[2].pickerCharacterOnly).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Pick target for Engineer/i }));
    expect(launched[3].pickerCharacterOnly).toBe(true);
    expect(launched[3].pickerCharacterIds).toContain('imp');
    expect(launched[3].pickerCharacterIds).not.toContain('empath');

    unmount();

    // Other Nights: Ravenkeeper, Ojo, Pit-Hag, Gambler, Summoner, Professor, Dreamer, Hatter
    const otherSeats = [
      makeSeat(0, 'RK', 'ravenkeeper'),
      makeSeat(1, 'Ojo', 'ojo'),
      makeSeat(2, 'PH', 'pithag'),
      makeSeat(3, 'Gam', 'gambler'),
      makeSeat(4, 'Sum', 'summoner'),
      makeSeat(5, 'Prof', 'professor'),
      makeSeat(6, 'Drm', 'dreamer'),
      makeSeat(7, 'Hat', 'hatter'),
      makeSeat(8, 'Trav', 'bureaucrat', { isTraveller: true }),
    ];
    const n2State: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      dayPhase: 'night',
      dayNumber: 3,
      seats: otherSeats,
    };

    const launchedN2: FlashCardPayload[] = [];
    render(
      <GameProvider initialStateOverride={n2State}>
        <NightOrderDrawer
          open={true}
          onClose={() => {}}
          onLaunchFlashCard={(p) => launchedN2.push(p)}
        />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Pick target for Ravenkeeper/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Ojo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Pit-Hag/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Gambler/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Summoner/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Professor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Dreamer/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick target for Hatter/i }));

    expect(launchedN2[0].pickerSourceCharacterId).toBe('ravenkeeper');
    expect(launchedN2[1].pickerCharacterOnly).toBe(true); // Ojo
    expect(launchedN2[2].pickerPickCharacter).toBe(true); // Pit-Hag
    expect(launchedN2[3].pickerPickCharacter).toBe(true); // Gambler
    expect(launchedN2[4].pickerPickCharacter).toBe(true); // Summoner (Demons only!)
    expect(launchedN2[4].pickerCharacterIds).toContain('imp');
    expect(launchedN2[4].pickerCharacterIds).not.toContain('empath');
    expect(launchedN2[5].pickerDeadOnly).toBe(true); // Professor dead-only
    expect(launchedN2[6].pickerExcludeTravellers).toBe(true); // Dreamer excludes Travellers
    expect(launchedN2[6].pickerExcludeSeatIndices).toEqual([6]); // Dreamer excludes self
    expect(launchedN2[7].pickerCharacterOnly).toBe(true); // Hatter
  });

  // Rounds 23–28: Character-Only Silent Pickers (Ojo in-play & out-of-play, Philosopher grant + drunk, Courtier drunk 3)
  it('Rounds 23–28: runs Character-Only Silent Pickers for Ojo, Philosopher, and Courtier with one-tap Storyteller actions', () => {
    vi.useFakeTimers();

    // Ojo picks Empath (in play on Alice) -> shows Alice with one-tap Mark Dead Now!
    const ojoState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'Bob', 'ojo'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={ojoState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to die',
            pickerSourceCharacterId: 'ojo',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['empath', 'savant', 'monk'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );

    // No player seat buttons shown in character-only mode
    expect(screen.queryByRole('button', { name: /#1 Alice/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();

    expect(screen.getByText(/Ojo chose:/i)).toBeInTheDocument();
    expect(screen.getByText(/#1 Alice/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Dead Now/i }));
    expect(screen.getByTestId('seat-0')).toHaveTextContent('empath|good|true|||');
    u1();

    // Ojo picks Savant (NOT in play) -> tells ST Storyteller chooses who dies
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={ojoState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to die',
            pickerSourceCharacterId: 'ojo',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Savant' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/Not in play/i)).toBeInTheDocument();
    u2();

    // Philosopher picks Empath (in play on Alice) -> one-tap Grant Empath to Philosopher AND + Drunk Reminder on Alice!
    const philState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'Phil', 'philosopher'),
      ],
    };
    const { unmount: u3 } = render(
      <GameProvider initialStateOverride={philState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a good character to gain',
            pickerSourceCharacterId: 'philosopher',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['empath', 'savant'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Empath' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();

    fireEvent.click(screen.getByRole('button', { name: /Grant Empath to Phil/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('philosopher|good|false|empath||');
    fireEvent.click(screen.getByRole('button', { name: /\+ Drunk Reminder/i }));
    expect(screen.getByTestId('seat-0')).toHaveTextContent('Drunk');
    u3();

    // Courtier picks Imp (in play on Bob) -> one-tap + Drunk 3 Reminder on Bob!
    const courtState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'Crt', 'courtier'),
        makeSeat(1, 'Bob', 'imp'),
      ],
    };
    render(
      <GameProvider initialStateOverride={courtState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a character to make Drunk',
            pickerSourceCharacterId: 'courtier',
            pickerCharacterOnly: true,
            pickerCharacterIds: ['imp', 'empath'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Imp' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /\+ Drunk 3 Reminder/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('Drunk 3');

    vi.useRealTimers();
  });

  // Rounds 29–34: Player + Character Silent Pickers (Pit-Hag, Gambler right/wrong, Summoner)
  it('Rounds 29–34: runs Player + Character Silent Pickers for Pit-Hag, Gambler, and Summoner with one-tap resolution', () => {
    vi.useFakeTimers();

    // Pit-Hag turns Alice into Savant (preserving Good alignment!)
    const phState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'PH', 'pithag'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={phState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & a character',
            pickerMax: 1,
            pickerSourceCharacterId: 'pithag',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'savant', 'fanggu'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Fang Gu' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Change to Fang Gu/i }));
    // Per Pit-Hag rules, alignment stays Good!
    expect(screen.getByTestId('seat-0')).toHaveTextContent('fanggu|good|false|||');
    u1();

    // Gambler guesses WRONG on Alice (Empath, guessed Monk) -> flags WRONG guess & offers Mark Gambler Dead!
    const gamState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'Gam', 'gambler'),
      ],
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={gamState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & guess their character',
            pickerMax: 1,
            pickerSourceCharacterId: 'gambler',
            pickerPickCharacter: true,
            pickerCharacterIds: ['empath', 'monk'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Monk' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/WRONG guess/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Gam Dead/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('gambler|good|true|||');
    u2();

    // Summoner turns Alice into an EVIL Imp!
    const sumState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      seats: [
        makeSeat(0, 'Alice', 'empath'),
        makeSeat(1, 'Sum', 'summoner'),
      ],
    };
    render(
      <GameProvider initialStateOverride={sumState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player & Demon',
            pickerMax: 1,
            pickerSourceCharacterId: 'summoner',
            pickerPickCharacter: true,
            pickerCharacterIds: ['imp', 'fanggu'],
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#1 Alice/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Imp' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Make Evil Imp/i }));
    expect(screen.getByTestId('seat-0')).toHaveTextContent('imp|evil|false|||');

    vi.useRealTimers();
  });

  // Rounds 35–42: Targeting enforcement (Dead-Only, Not-Self, No-Travellers) + ST Answer Helpers (FT, Seamstress, Ogre, Ravenkeeper, Goon, Professor)
  it('Rounds 35–42: enforces Dead-Only, Not-Self, No-Travellers and computes ST Answer Helpers for FT, Seamstress, Ogre, Ravenkeeper, Professor, and Goon', () => {
    vi.useFakeTimers();

    // Professor: dead-only disables alive players; picking dead Townsfolk offers Revive!
    const profState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: bmr,
      seats: [
        makeSeat(0, 'AliveSeat', 'empath', { isDead: false }),
        makeSeat(1, 'DeadTF', 'monk', { isDead: true }),
        makeSeat(2, 'Prof', 'professor'),
      ],
    };
    const { unmount: u1 } = render(
      <GameProvider initialStateOverride={profState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a dead player',
            pickerMax: 1,
            pickerDeadOnly: true,
            pickerSourceCharacterId: 'professor',
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /#1 AliveSeat/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /#2 DeadTF/i })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /#2 DeadTF/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Revive DeadTF/i }));
    expect(screen.getByTestId('seat-1')).toHaveTextContent('monk|good|false|||');
    u1();

    // Dreamer: excludes self AND Travellers!
    const drmState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: snv,
      seats: [
        makeSeat(0, 'Drm', 'dreamer'),
        makeSeat(1, 'Trav', 'bureaucrat', { isTraveller: true }),
        makeSeat(2, 'Bob', 'imp'),
      ],
    };
    const { unmount: u2 } = render(
      <GameProvider initialStateOverride={drmState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player',
            pickerMax: 1,
            pickerExcludeTravellers: true,
            pickerExcludeSeatIndices: [0],
            pickerSourceCharacterId: 'dreamer',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    expect(screen.getByRole('button', { name: /#1 Drm/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /#2 Trav/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /#3 Bob/i })).not.toBeDisabled();
    u2();

    // Fortune Teller (2 picks: Red Herring + Goon) -> ST Ref YES + Goon alert!
    const ftState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        makeSeat(0, 'FT', 'fortuneteller'),
        makeSeat(1, 'Herring', 'empath', { reminders: [{ id: 'rh', label: 'Red Herring', sourceCharacterId: 'fortuneteller' }] }),
        makeSeat(2, 'Goonie', 'goon'),
      ],
    };
    const { unmount: u3 } = render(
      <GameProvider initialStateOverride={ftState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose 2 players',
            pickerMax: 2,
            pickerExact: true,
            pickerSourceCharacterId: 'fortuneteller',
          }}
          onClose={() => {}}
        />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Herring/i }));
    fireEvent.click(screen.getByRole('button', { name: /#3 Goonie/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    expect(screen.getByText(/ST Ref: YES/i)).toBeInTheDocument();
    expect(screen.getByText(/Goon targeted/i)).toBeInTheDocument();
    u3();

    // Ogre picks Evil player -> one-tap Make Ogre Evil!
    const ogreState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      seats: [
        makeSeat(0, 'Ogr', 'ogre'),
        makeSeat(1, 'Eve', 'imp'),
      ],
    };
    render(
      <GameProvider initialStateOverride={ogreState}>
        <FlashCardOverlay
          open={true}
          initialPayload={{
            preset: 'pick_player',
            headline: 'Choose a player',
            pickerMax: 1,
            pickerExcludeSeatIndices: [0],
            pickerSourceCharacterId: 'ogre',
          }}
          onClose={() => {}}
        />
        <StateProbe />
      </GameProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /#2 Eve/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Selection & Hide Screen/i }));
    unlockPicker();
    fireEvent.click(screen.getByRole('button', { name: /Make Ogr Evil/i }));
    expect(screen.getByTestId('seat-0')).toHaveTextContent('ogre|evil|false|||');

    vi.useRealTimers();
  });

  // Rounds 43–50: Secret word/phrase cards (Mezepheles/Yaggababble), First-Night ST Refs (Godfather/Librarian/Knight/Noble/Storm Catcher), Princess execution check, Vizier & Riot Day 3 nomination alerts
  it('Rounds 43–50: surfaces Mezepheles/Yaggababble secret phrases, First-Night ST Refs, Princess Day-1 execution check, and Vizier/Riot Day 3 alerts', () => {
    const seats = [
      makeSeat(0, 'Mez', 'mezepheles', { notes: 'clockwork' }),
      makeSeat(1, 'Yag', 'yaggababble', { notes: 'midnight chime' }),
      makeSeat(2, 'God', 'godfather'),
      makeSeat(3, 'Lib', 'librarian'),
      makeSeat(4, 'Kni', 'knight'),
      makeSeat(5, 'Nob', 'noble'),
      makeSeat(6, 'But', 'butler', { reminders: [{ id: 'sc', label: 'Stormcaught', sourceCharacterId: 'stormcatcher' }] }),
      makeSeat(7, 'Pri', 'princess'),
      makeSeat(8, 'Viz', 'vizier'),
      makeSeat(9, 'Rio', 'riot'),
    ];

    // Night 1 ST Refs
    const n1 = buildNightSteps('first', megaScript.characterIds, seats, ['stormcatcher'], [], true, { dayNumber: 1 });
    expect(n1.find((s) => s.id === 'mezepheles')?.warnings.some((w) => /clockwork/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'yaggababble')?.warnings.some((w) => /midnight chime/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'godfather')?.warnings.some((w) => /Butler/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'librarian')?.warnings.some((w) => /Butler/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'knight')?.warnings.some((w) => /Rio/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'noble')?.warnings.some((w) => /Mez/i.test(w))).toBe(true);
    expect(n1.find((s) => s.id === 'stormcatcher')?.warnings.some((w) => /But/i.test(w))).toBe(true);

    // Night 2 Princess check when Princess nominated the executed player on Day 1
    const n2 = buildNightSteps('other', megaScript.characterIds, seats, [], [], true, {
      dayNumber: 2,
      nominationDay: 1,
      executedTodayIndex: 6,
      executedDiedToday: true,
      nominations: [
        {
          id: 'nom1',
          day: 1,
          nominatorIndex: 7,
          nomineeIndex: 6,
          voters: [3, 4, 5, 6, 7],
          voteCount: 5,
          votesNeeded: 5,
          isOnTheBlock: false,
          resolvedByExecution: true,
        },
      ],
    });
    expect(n2.find((s) => s.id === 'princess')?.warnings.some((w) => /Demon does NOT kill tonight/i.test(w))).toBe(true);

    // Mezepheles Card button launches secret word flash card!
    const launched: FlashCardPayload[] = [];
    const cardState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      dayPhase: 'night',
      dayNumber: 1,
      seats,
    };
    const { unmount } = render(
      <GameProvider initialStateOverride={cardState}>
        <NightOrderDrawer open={true} onClose={() => {}} onLaunchFlashCard={(p) => launched.push(p)} />
      </GameProvider>
    );
    const mezRow = screen.getByText('Mezepheles').closest('li')!;
    const mezCard = Array.from(mezRow.querySelectorAll('button')).find((b) => /Card/i.test(b.textContent ?? ''))!;
    fireEvent.click(mezCard);
    expect(launched[0].subtext).toContain('clockwork');
    unmount();

    // NominationsDrawer: Day 3 Riot rule + Vizier Good-voter alert
    const nomState: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: megaScript,
      dayPhase: 'day',
      dayNumber: 3,
      seats,
    };
    render(
      <GameProvider initialStateOverride={nomState}>
        <NominationsDrawer open={true} onClose={() => {}} />
      </GameProvider>
    );
    expect(screen.getByText(/Riot Day 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Vizier in play/i)).toBeInTheDocument();
  });
});
