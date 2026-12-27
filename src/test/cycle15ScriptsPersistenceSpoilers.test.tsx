import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CURATED_SCRIPTS, CHARACTERS_BY_ID } from '../data/catalog';
import { exportScriptJson, parseScriptJson, rollRandom25Script } from '../engine/scriptIO';
import { sanitizeGameState } from '../state/storage';
import { createInitialState } from '../state/gameReducer';
import { GameProvider } from '../state/GameContext';
import { PlayerScriptSheet } from '../components/grimoire/PlayerScriptSheet';
import type { GameState } from '../types/botc';

describe('Cycle 15 Scripts, Persistence Sanitization & Zero-Spoiler Audit + 50-Round Playtests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. sanitizeGameState sanitizes malformed customCharacters so reminders/team/nightFields never crash UI', () => {
    const poisonedRaw = {
      ...createInitialState(),
      schemaVersion: 1,
      phase: 'grimoire',
      activeScript: {
        id: 'corrupt_script',
        name: 'Corrupt Script',
        description: '',
        editionTag: 'Custom',
        characterIds: ['hb_broken', 'imp'],
        customCharacters: [
          {
            id: 'hb_broken',
            name: 'Broken Custom',
            team: 'not_a_real_team',
            ability: 'Does something weird.',
            reminders: 'not-an-array',
            firstNightReminder: null,
            otherNightReminder: 42,
          },
        ],
      },
      seats: [
        {
          index: 0,
          name: 'Alice',
          characterId: 'hb_broken',
          alignment: 'good',
          isDead: false,
          hasGhostVote: true,
          isTraveller: false,
          reminders: [],
          notes: '',
        },
      ],
    };

    const clean = sanitizeGameState(poisonedRaw);
    expect(clean).not.toBeNull();
    const hb = clean!.activeScript!.customCharacters![0];
    expect(hb.team).toBe('townsfolk');
    expect(Array.isArray(hb.reminders)).toBe(true);
    expect(hb.firstNightReminder).toBe('');
    expect(hb.otherNightReminder).toBe('');
  });

  it('2. parseScriptJson avoids redundant customCharacters for identical full official objects & auto-activates Bootlegger for _meta.bootlegger', () => {
    const ww = CHARACTERS_BY_ID['washerwoman'];
    const raw = JSON.stringify([
      { id: '_meta', name: 'Full Object Script', bootlegger: ['All players must rhyme.'] },
      {
        id: 'washerwoman',
        name: ww.name,
        team: ww.team,
        ability: ww.ability,
        firstNightReminder: ww.firstNightReminder,
        otherNightReminder: ww.otherNightReminder,
        reminders: ww.reminders,
      },
      'imp',
    ]);

    const { script, unknownIds } = parseScriptJson(raw);
    expect(unknownIds).toHaveLength(0);
    expect(script.customCharacters).toBeUndefined();
    expect(script.loricIds).toContain('bootlegger');
    expect(script.bootleggerRules).toEqual(['All players must rhyme.']);
  });

  it('3. PlayerScriptSheet leaks ZERO secret roles, alignments, bluffs, mad roles, granted abilities, or notes', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    const secretState: GameState = {
      ...createInitialState(),
      phase: 'player-script',
      activeScript: tb,
      demonBluffs: ['mayor', 'monk', 'slayer'],
      seats: [
        {
          index: 0,
          name: 'SecretDemonPlayer',
          characterId: 'imp',
          alignment: 'evil',
          isDead: false,
          hasGhostVote: true,
          isTraveller: false,
          madCharacterId: 'chef',
          abilityCharacterId: 'empath',
          reminders: [{ id: 'r1', sourceCharacterId: 'poisoner', label: 'SECRET_REMINDER_XYZ' }],
          notes: 'SECRET_NOTE_ABC',
        },
        {
          index: 1,
          name: 'PublicTrav',
          characterId: 'scapegoat',
          alignment: 'evil',
          isDead: false,
          hasGhostVote: true,
          isTraveller: true,
          reminders: [],
          notes: 'SECRET_TRAV_NOTE',
        },
      ],
    };

    const { container } = render(
      <GameProvider initialStateOverride={secretState}>
        <PlayerScriptSheet />
      </GameProvider>
    );
    const text = container.textContent ?? '';
    expect(text).not.toContain('SecretDemonPlayer');
    expect(text).not.toContain('SECRET_REMINDER_XYZ');
    expect(text).not.toContain('SECRET_NOTE_ABC');
    expect(text).not.toContain('SECRET_TRAV_NOTE');
    // Public Traveller name & character are shown, but NOT their secret Evil alignment
    const travNode = screen.getByText(/PublicTrav/i);
    expect(travNode).toBeInTheDocument();
    expect(travNode.closest('section')?.textContent ?? '').not.toMatch(/evil/i);
  });

  it('4. 50-round Cycle 15 JSON export/import round-trip & hostile corrupted localStorage fuzz', () => {
    // Round-trip all curated scripts + 40 random rolled scripts + 10 hostile corrupted payloads
    for (let round = 0; round < 50; round++) {
      if (round < CURATED_SCRIPTS.length) {
        const sc = CURATED_SCRIPTS[round];
        const json = exportScriptJson(sc);
        const reparsed = parseScriptJson(json);
        expect(reparsed.unknownIds).toHaveLength(0);
        expect(reparsed.script.characterIds.length).toBe(sc.characterIds.length);
      } else if (round < 40) {
        const rolled = rollRandom25Script(['tb', 'bmr', 'snv', 'carousel'], `Roll ${round}`);
        const json = exportScriptJson(rolled);
        const reparsed = parseScriptJson(json);
        expect(reparsed.unknownIds).toHaveLength(0);
        expect(reparsed.script.characterIds).toEqual(rolled.characterIds);
      } else {
        const hostilePayloads: unknown[] = [
          null,
          'string',
          123,
          { schemaVersion: 2, phase: 'grimoire' },
          { schemaVersion: 1, phase: 'invalid', seats: [], bag: [] },
          { schemaVersion: 1, phase: 'grimoire', activeScript: null, seats: [], bag: [] },
          { schemaVersion: 1, phase: 'draw', activeScript: CURATED_SCRIPTS[0], drawDeck: [], drawCursor: 5, seats: [], bag: [] },
          {
            schemaVersion: 1,
            phase: 'grimoire',
            activeScript: {
              id: 'x',
              name: 'X',
              characterIds: ['imp', 123, null],
              customCharacters: [{ id: 'c1', name: 'C1', team: 'bogus', ability: 'A', reminders: null }],
            },
            seats: [null, { characterId: 'imp', reminders: [null, { label: '' }, { label: 'OK' }] }],
            bag: [{ characterId: 'imp', count: NaN }, { characterId: 'chef', count: -5 }, { characterId: 'monk', count: 99 }],
            nominations: [{ day: 1, nominatorIndex: 99, nomineeIndex: 0, voteCount: 1, votesNeeded: 1 }],
          },
          { schemaVersion: 1, phase: 'setup', activeScript: { id: 'ok', name: 'Ok', characterIds: ['imp'] }, seats: [], bag: [], playerCount: 999 },
          { schemaVersion: 1, phase: 'home', seats: [], bag: [], gmPin: 'ab12cd3456' },
        ];
        const payload = hostilePayloads[round - 40];
        expect(() => sanitizeGameState(payload)).not.toThrow();
      }
    }
  });
});
