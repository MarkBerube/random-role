import { describe, it, expect } from 'vitest';
import { parseScriptJson, exportScriptJson, rollRandom25Script } from '../scriptIO';
import { resolveCharacter } from '../../data/catalog';

describe('scriptIO', () => {
  it('imports official BotC JSON with snake_case IDs and inline homebrew characters', () => {
    const raw = JSON.stringify([
      { id: '_meta', name: 'My Custom Script', author: 'Mark' },
      'pit_hag',
      { id: 'al_hadikhia' },
      'washerwoman',
      {
        id: 'clock_guard',
        name: 'Clock Guard',
        team: 'townsfolk',
        ability: 'Each night, learn if the clock struck twelve.',
        reminders: ['Twelve'],
      },
      'nonexistent_xyz',
    ]);

    const { script, unknownIds } = parseScriptJson(raw);
    expect(script.name).toBe('My Custom Script');
    expect(script.characterIds).toEqual(['pithag', 'alhadikhia', 'washerwoman', 'clockguard']);
    expect(script.customCharacters).toHaveLength(1);
    expect(script.customCharacters![0].id).toBe('clockguard');
    expect(unknownIds).toEqual(['nonexistent_xyz']);
  });

  it('exports compact official IDs and preserves inline homebrew objects', () => {
    const { script } = parseScriptJson(
      JSON.stringify([
        { id: '_meta', name: 'Export Test' },
        'pit_hag',
        'al_hadikhia',
        { id: 'my_brew', name: 'My Brew', team: 'outsider', ability: 'Homebrew.' },
      ])
    );
    const exported = JSON.parse(exportScriptJson(script));
    expect(exported[0]).toEqual({ id: '_meta', name: 'Export Test' });
    // Exported in Standard Amy Order by team: Outsider -> Minion -> Demon
    expect(exported[1].id).toBe('mybrew');
    expect(exported[2]).toBe('pithag');
    expect(exported[3]).toBe('alhadikhia');
  });

  it('rolls a balanced 25-character script (13T/4O/4M/4D) from selected editions', () => {
    const rolled = rollRandom25Script(['tb', 'bmr', 'snv', 'carousel'], 'Chaos Night');
    expect(rolled.name).toBe('Chaos Night');
    expect(rolled.characterIds).toHaveLength(25);
    expect(new Set(rolled.characterIds).size).toBe(25);

    const teams = rolled.characterIds.map((id) => resolveCharacter(id)?.team);
    expect(teams.filter((t) => t === 'townsfolk')).toHaveLength(13);
    expect(teams.filter((t) => t === 'outsider')).toHaveLength(4);
    expect(teams.filter((t) => t === 'minion')).toHaveLength(4);
    expect(teams.filter((t) => t === 'demon')).toHaveLength(4);
  });
});
