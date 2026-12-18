import { describe, it, expect } from 'vitest';
import {
  ALL_CHARACTERS,
  CHARACTERS_BY_ID,
  CURATED_SCRIPTS,
  FIRST_NIGHT_ORDER,
  OTHER_NIGHT_ORDER,
  getActiveJinxes,
  getCharactersByEditions,
  resolveCharacter,
  sortCharactersSAO,
} from '../catalog';
import { JINXES } from '../jinxes';

describe('BotC character catalog integrity', () => {
  it('contains exact official counts for base editions and complete expansions', () => {
    const tbCore = ALL_CHARACTERS.filter((c) => c.edition === 'tb' && c.team !== 'traveller');
    const bmrCore = ALL_CHARACTERS.filter((c) => c.edition === 'bmr' && c.team !== 'traveller');
    const snvCore = ALL_CHARACTERS.filter((c) => c.edition === 'snv' && c.team !== 'traveller');
    const carouselCore = ALL_CHARACTERS.filter((c) => c.edition === 'carousel' && c.team !== 'traveller');
    const travellers = ALL_CHARACTERS.filter((c) => c.team === 'traveller');
    const fabled = ALL_CHARACTERS.filter((c) => c.team === 'fabled');
    const loric = ALL_CHARACTERS.filter((c) => c.team === 'loric');

    expect(tbCore).toHaveLength(22);
    expect(bmrCore).toHaveLength(25);
    expect(snvCore).toHaveLength(25);
    expect(carouselCore.length).toBeGreaterThanOrEqual(66);
    expect(travellers.length).toBeGreaterThanOrEqual(18);
    expect(fabled.length).toBeGreaterThanOrEqual(14);
    expect(loric.length).toBeGreaterThanOrEqual(10);
  });

  it('has unique normalized IDs and valid curated script references', () => {
    const ids = ALL_CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const script of CURATED_SCRIPTS) {
      for (const cid of script.characterIds) {
        expect(CHARACTERS_BY_ID[cid], `missing ${cid} in ${script.id}`).toBeDefined();
      }
    }
  });

  it('validates all jinxes reference real characters and resolves scoped active jinxes', () => {
    expect(JINXES.length).toBeGreaterThanOrEqual(25);
    for (const j of JINXES) {
      expect(CHARACTERS_BY_ID[j.id1], `missing jinx id1 ${j.id1}`).toBeDefined();
      expect(CHARACTERS_BY_ID[j.id2], `missing jinx id2 ${j.id2}`).toBeDefined();
    }
    const active = getActiveJinxes(['chambermaid', 'mathematician', 'washerwoman']);
    expect(active.some((j) => [j.id1, j.id2].includes('chambermaid'))).toBe(true);
    expect(getActiveJinxes(['washerwoman', 'imp'])).toHaveLength(0);
  });

  it('includes sentinel night order entries and resolves inline custom characters', () => {
    expect(FIRST_NIGHT_ORDER).toContain('dusk');
    expect(FIRST_NIGHT_ORDER).toContain('minioninfo');
    expect(FIRST_NIGHT_ORDER).toContain('demoninfo');
    expect(FIRST_NIGHT_ORDER).toContain('dawn');
    expect(OTHER_NIGHT_ORDER).toContain('dusk');
    expect(OTHER_NIGHT_ORDER).toContain('dawn');

    const homebrew = resolveCharacter('my_brew', [
      {
        id: 'mybrew',
        name: 'My Brew',
        team: 'townsfolk',
        edition: 'custom',
        ability: 'Custom test.',
        firstNight: 0,
        firstNightReminder: '',
        otherNight: 0,
        otherNightReminder: '',
        reminders: [],
      },
    ]);
    expect(homebrew?.name).toBe('My Brew');
    expect(getCharactersByEditions(['tb', 'carousel'])).toHaveLength(88);
    expect(ALL_CHARACTERS.length).toBeGreaterThanOrEqual(180);
  });

  it('has 0 unplaced night-order characters, 0 dead night-order IDs, 0 duplicate jinx pairs, and valid SAO ordering', () => {
    const unplacedFirst = ALL_CHARACTERS.filter((c) => c.firstNight === 999);
    const unplacedOther = ALL_CHARACTERS.filter((c) => c.otherNight === 999);
    expect(unplacedFirst).toHaveLength(0);
    expect(unplacedOther).toHaveLength(0);

    const metaIds = new Set(['dusk', 'minioninfo', 'demoninfo', 'dawn']);
    for (const id of FIRST_NIGHT_ORDER) {
      if (!metaIds.has(id)) expect(CHARACTERS_BY_ID[id], `dead FIRST_NIGHT_ORDER id: ${id}`).toBeDefined();
    }
    for (const id of OTHER_NIGHT_ORDER) {
      if (!metaIds.has(id)) expect(CHARACTERS_BY_ID[id], `dead OTHER_NIGHT_ORDER id: ${id}`).toBeDefined();
    }

    const pairKeys = JINXES.map((j) => [j.id1, j.id2].sort().join(':'));
    expect(new Set(pairKeys).size).toBe(JINXES.length);

    // Toymaker precedes Minion Info on First Night and Demons on Other Nights
    expect(FIRST_NIGHT_ORDER.indexOf('toymaker')).toBeLessThan(FIRST_NIGHT_ORDER.indexOf('minioninfo'));
    expect(OTHER_NIGHT_ORDER.indexOf('toymaker')).toBeLessThan(OTHER_NIGHT_ORDER.indexOf('imp'));
    // Chambermaid & Mathematician wake AFTER Organ Grinder, Amnesiac, and Cannibal
    expect(OTHER_NIGHT_ORDER.indexOf('organgrinder')).toBeLessThan(OTHER_NIGHT_ORDER.indexOf('chambermaid'));
    expect(OTHER_NIGHT_ORDER.indexOf('cannibal')).toBeLessThan(OTHER_NIGHT_ORDER.indexOf('mathematician'));
    expect(OTHER_NIGHT_ORDER.indexOf('amnesiac')).toBeLessThan(OTHER_NIGHT_ORDER.indexOf('chambermaid'));
    // Acrobat after Gambler
    expect(OTHER_NIGHT_ORDER.indexOf('gambler')).toBeLessThan(OTHER_NIGHT_ORDER.indexOf('acrobat'));
    // SAO puts "You start knowing" before "Each night" before "Each night*"
    const sample = sortCharactersSAO([
      CHARACTERS_BY_ID.monk,
      CHARACTERS_BY_ID.empath,
      CHARACTERS_BY_ID.washerwoman,
    ]);
    expect(sample.map((c) => c.id)).toEqual(['washerwoman', 'empath', 'monk']);
  });
});
