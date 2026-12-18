import { describe, it, expect } from 'vitest';
import { CURATED_SCRIPTS, resolveCharacter } from '../../data/catalog';
import {
  autoBuildBalancedBag,
  buildDrawDeck,
  detectPostDrawPrompts,
  secureShuffle,
} from '../bagBuilder';
import type { Seat } from '../../types/botc';

const tbIds = CURATED_SCRIPTS.find((s) => s.id === 'tb')!.characterIds;

describe('bagBuilder', () => {
  it('secureShuffle preserves elements without mutating input', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = secureShuffle(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort((a, b) => a - b)).toEqual(src);
  });

  it('builds balanced Trouble Brewing bags for 5, 7, 10, and 15 players with accurate bluffs', () => {
    for (const count of [5, 7, 10, 15]) {
      const result = autoBuildBalancedBag(tbIds, count);
      const total = result.bag.reduce((sum, e) => sum + e.count, 0);
      expect(total).toBe(count);

      if (count <= 6) {
        expect(result.bluffs).toHaveLength(0);
      } else {
        expect(result.bluffs).toHaveLength(3);
        const inBag = new Set(result.bag.map((e) => e.characterId));
        for (const bluff of result.bluffs) {
          expect(inBag.has(bluff)).toBe(false);
          expect(bluff).not.toBe(result.substitutions.drunkPerceivedId);
        }
      }
    }

    const teensyToymaker = autoBuildBalancedBag(tbIds, 5, ['toymaker']);
    expect(teensyToymaker.bluffs).toHaveLength(3);
  });

  it('supports radical Carousel templates (Atheist, Legion, Lil Monsta, Kazali, Summoner)', () => {
    const atheistPool = ['washerwoman', 'librarian', 'empath', 'chef', 'monk', 'mayor', 'slayer', 'atheist', 'butler', 'poisoner', 'imp'];
    const atheistBag = autoBuildBalancedBag(atheistPool, 7, [], [], { forceRoleIds: ['atheist'] });
    expect(atheistBag.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(
      atheistBag.bag.every((e) => {
        const team = resolveCharacter(e.characterId)?.team;
        return team === 'townsfolk' || team === 'outsider';
      })
    ).toBe(true);

    const legionPool = ['washerwoman', 'librarian', 'empath', 'chef', 'monk', 'butler', 'poisoner', 'legion'];
    const legionBag = autoBuildBalancedBag(legionPool, 8, [], [], { forceRoleIds: ['legion'] });
    expect(legionBag.bag.reduce((s, e) => s + e.count, 0)).toBe(8);
    expect(legionBag.bag.find((e) => e.characterId === 'legion')!.count).toBeGreaterThanOrEqual(5);

    const lilMonstaPool = ['washerwoman', 'librarian', 'empath', 'chef', 'monk', 'butler', 'poisoner', 'spy', 'scarletwoman', 'lilmonsta'];
    const lilBag = autoBuildBalancedBag(lilMonstaPool, 7, [], [], { forceRoleIds: ['lilmonsta'] });
    expect(lilBag.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(lilBag.bag.find((e) => e.characterId === 'lilmonsta')).toBeUndefined();
    const minionCount = lilBag.bag.filter((e) => resolveCharacter(e.characterId)?.team === 'minion').length;
    expect(minionCount).toBe(2);

    const kazaliPool = ['washerwoman', 'librarian', 'empath', 'chef', 'monk', 'mayor', 'slayer', 'butler', 'poisoner', 'kazali'];
    const kazaliBag = autoBuildBalancedBag(kazaliPool, 7, [], [], { forceRoleIds: ['kazali'] });
    expect(kazaliBag.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(kazaliBag.bag.filter((e) => resolveCharacter(e.characterId)?.team === 'minion')).toHaveLength(0);

    const summonerPool = ['washerwoman', 'librarian', 'empath', 'chef', 'monk', 'mayor', 'slayer', 'butler', 'summoner', 'imp'];
    const summonerBag = autoBuildBalancedBag(summonerPool, 7, [], [], { forceRoleIds: ['summoner'] });
    expect(summonerBag.bag.reduce((s, e) => s + e.count, 0)).toBe(7);
    expect(summonerBag.bag.filter((e) => resolveCharacter(e.characterId)?.team === 'demon')).toHaveLength(0);
  });

  it('handles Drunk, Lunatic, and Marionette substitutions during draw deck creation', () => {
    const { deck, hasMarionetteInBag } = buildDrawDeck(
      [
        { characterId: 'washerwoman', count: 1 },
        { characterId: 'drunk', count: 1 },
        { characterId: 'lunatic', count: 1 },
        { characterId: 'marionette', count: 1 },
        { characterId: 'imp', count: 1 },
      ],
      { drunkPerceivedId: 'empath', lunaticPerceivedId: 'imp' },
      [...tbIds, 'lunatic', 'marionette']
    );

    expect(deck).toHaveLength(5);
    expect(hasMarionetteInBag).toBe(true);

    const drunkToken = deck.find((t) => t.trueCharacterId === 'drunk');
    expect(drunkToken?.shownCharacterId).toBe('empath');
    expect(drunkToken?.alignment).toBe('good');

    const lunaticToken = deck.find((t) => t.trueCharacterId === 'lunatic');
    expect(lunaticToken?.shownCharacterId).toBe('imp');
    expect(lunaticToken?.alignment).toBe('good');

    expect(deck.find((t) => t.trueCharacterId === 'marionette')).toBeUndefined();
  });

  it('detects Marionette post-draw prompt and warns when both Demon neighbors are Evil Minions', () => {
    const makeSeat = (index: number, characterId: string, alignment: 'good' | 'evil'): Seat => ({
      index,
      name: `Player ${index + 1}`,
      characterId,
      alignment,
      isDead: false,
      hasGhostVote: true,
      isTraveller: false,
      reminders: [],
      notes: '',
    });

    const happySeats = [
      makeSeat(0, 'imp', 'evil'),
      makeSeat(1, 'washerwoman', 'good'),
      makeSeat(2, 'poisoner', 'evil'),
      makeSeat(3, 'empath', 'good'),
      makeSeat(4, 'chef', 'good'),
    ];
    const happyPrompts = detectPostDrawPrompts(happySeats, true, false);
    expect(happyPrompts).toHaveLength(1);
    expect(happyPrompts[0].eligibleNeighborIndices.sort()).toEqual([1, 4]);
    expect(happyPrompts[0].warning).toBeUndefined();

    const blockedSeats = [
      makeSeat(0, 'imp', 'evil'),
      makeSeat(1, 'poisoner', 'evil'),
      makeSeat(2, 'washerwoman', 'good'),
      makeSeat(3, 'empath', 'good'),
      makeSeat(4, 'spy', 'evil'),
    ];
    const blockedPrompts = detectPostDrawPrompts(blockedSeats, true, false);
    expect(blockedPrompts).toHaveLength(1);
    expect(blockedPrompts[0].eligibleNeighborIndices).toEqual([]);
    expect(blockedPrompts[0].warning).toBeTruthy();
  });
});
