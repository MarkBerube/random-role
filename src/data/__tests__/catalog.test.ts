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
});
