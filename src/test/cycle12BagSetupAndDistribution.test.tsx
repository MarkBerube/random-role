import { describe, it, expect } from 'vitest';
import { getCharactersByEditions, resolveCharacter } from '../data/catalog';
import {
  autoBuildBalancedBag,
  buildDrawDeck,
  detectPostDrawPrompts,
  findMutualExclusionConflicts,
} from '../engine/bagBuilder';
import { computeSetupAdjustments } from '../engine/distribution';
import { createInitialState, gameReducer } from '../state/gameReducer';
import type { BagEntry, Seat } from '../types/botc';

const allIds = getCharactersByEditions(['tb', 'bmr', 'snv', 'carousel']).map((c) => c.id);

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

describe('Cycle 12 Bag Setup, Role Distribution & Setup Modifiers + 50-Round Playtests', () => {
  it('1. findMutualExclusionConflicts catches Atheist + any Evil role (or Lil Monsta)', () => {
    const conflicts1 = findMutualExclusionConflicts(['atheist', 'imp', 'chef'], false);
    expect(conflicts1.some((c) => c.id1 === 'atheist' || c.id2 === 'atheist')).toBe(true);

    const conflicts2 = findMutualExclusionConflicts(['atheist', 'chef'], true);
    expect(conflicts2.some((c) => c.id1 === 'atheist' || c.id2 === 'atheist')).toBe(true);

    // Pure Good Atheist bag has 0 conflicts
    const ok = findMutualExclusionConflicts(['atheist', 'chef', 'empath', 'saint'], false);
    expect(ok).toHaveLength(0);
  });

  it('2. Drunk & Marionette auto-perceived tokens avoid Huntsman (without Damsel) and Choirboy (without King) when alternatives exist', () => {
    const miniScript = ['chef', 'empath', 'huntsman', 'choirboy', 'drunk', 'marionette', 'imp', 'poisoner'];
    const bag: BagEntry[] = [
      { characterId: 'chef', count: 1 },
      { characterId: 'drunk', count: 1 },
      { characterId: 'marionette', count: 1 },
      { characterId: 'imp', count: 1 },
      { characterId: 'poisoner', count: 1 },
    ];

    for (let trial = 0; trial < 25; trial++) {
      const { deck } = buildDrawDeck(bag, {}, miniScript, [], [], false);
      const drunkTok = deck.find((t) => t.trueCharacterId === 'drunk')!;
      // Without Damsel/King in bag, Drunk should prefer Empath over Huntsman/Choirboy
      expect(drunkTok.shownCharacterId).not.toBe('huntsman');
      expect(drunkTok.shownCharacterId).not.toBe('choirboy');
    }
  });

  it('3. computeSetupAdjustments reports Storm Catcher, Spirit of Ivory, Gardener, and Summoner+Marionette jinx', () => {
    const bag: BagEntry[] = [
      { characterId: 'summoner', count: 1 },
      { characterId: 'marionette', count: 1 },
      { characterId: 'chef', count: 1 },
    ];
    const adjustments = computeSetupAdjustments(
      bag,
      ['stormcatcher', 'spiritofivory', 'gardener'],
      [],
      false
    );
    const notes = adjustments.map((a) => `${a.sourceId}: ${a.note}`).join('\n');
    expect(notes).toMatch(/stormcatcher/i);
    expect(notes).toMatch(/spiritofivory/i);
    expect(notes).toMatch(/gardener/i);
    expect(notes).toMatch(/Summoner \+ Marionette jinx/i);
  });

  it('4. detectPostDrawPrompts includes Kazali jinx note on Bounty Hunter & SET_BLUFFS allows 6 bluffs for Marionette+Snitch', () => {
    const seats = [
      makeSeat(0, 'Kaz', 'kazali'),
      makeSeat(1, 'BH', 'bountyhunter'),
      makeSeat(2, 'Alice', 'chef'),
      makeSeat(3, 'Bob', 'empath'),
      makeSeat(4, 'Cara', 'monk'),
    ];
    const prompts = detectPostDrawPrompts(seats, false, false, [], false);
    const bhPrompt = prompts.find((p) => p.type === 'bountyhunter')!;
    expect(bhPrompt).toBeDefined();
    expect(bhPrompt.warning).toMatch(/Kazali jinx/i);

    // Marionette + Snitch allows up to 6 Demon bluffs
    const state = {
      ...createInitialState(),
      phase: 'grimoire' as const,
      seats: [
        makeSeat(0, 'Imp', 'imp'),
        makeSeat(1, 'Mar', 'marionette'),
        makeSeat(2, 'Snitch', 'snitch'),
      ],
    };
    const next = gameReducer(state, {
      type: 'SET_BLUFFS',
      bluffs: ['chef', 'empath', 'monk', 'ravenkeeper', 'slayer', 'mayor'],
    });
    expect(next.demonBluffs).toHaveLength(6);
  });

  it('5. 50-round Cycle 12 autoBuildBalancedBag & buildDrawDeck invariants fuzz across 5–15 players', () => {
    const forceCombos = [
      ['baron'],
      ['fanggu'],
      ['vigormortis'],
      ['godfather'],
      ['xaan'],
      ['huntsman'],
      ['choirboy'],
      ['balloonist'],
      ['hermit'],
      ['villageidiot'],
      ['summoner'],
      ['lilmonsta'],
      ['kazali'],
      ['lordoftyphon'],
      ['legion'],
      ['atheist'],
      ['drunk', 'lunatic'],
      ['marionette'],
      ['bountyhunter'],
      ['riot'],
    ];

    for (let round = 0; round < 50; round++) {
      const playerCount = 5 + (round % 11); // 5..15
      const forceRoleIds = forceCombos[round % forceCombos.length];
      const fabledIds =
        round % 7 === 0 ? ['pope'] : round % 5 === 0 ? ['toymaker'] : [];
      const res = autoBuildBalancedBag(allIds, playerCount, fabledIds, [], {
        forceRoleIds,
      });

      const bagTotal = res.bag
        .filter((e) => e.characterId !== 'lilmonsta')
        .reduce((s, e) => s + e.count, 0);
      expect(bagTotal).toBe(playerCount);

      // Mutual-exclusion check: auto-builder must never produce a mutually exclusive pair
      const activeIds = res.bag.filter((e) => e.count > 0).map((e) => e.characterId);
      const conflicts = findMutualExclusionConflicts(activeIds, res.hasLilMonsta);
      expect(conflicts).toHaveLength(0);

      // Draw deck must always match playerCount and never show Drunk/Marionette/Lunatic literal tokens
      const { deck } = buildDrawDeck(
        res.bag,
        res.substitutions,
        allIds,
        [],
        res.bluffs,
        fabledIds.includes('pope')
      );
      expect(deck).toHaveLength(playerCount);
      for (const tok of deck) {
        expect(tok.shownCharacterId).not.toBe('drunk');
        expect(tok.shownCharacterId).not.toBe('marionette');
        expect(tok.shownCharacterId).not.toBe('lunatic');
      }
    }
  });
});
