import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CURATED_SCRIPTS } from '../data/catalog';
import { buildShareScriptUrl, parseShareScriptUrl } from '../engine/scriptShare';
import { GameProvider } from '../state/GameContext';
import { PlayerScriptSheet } from '../components/grimoire/PlayerScriptSheet';
import type { ScriptDefinition } from '../types/botc';

describe('Shareable Player Script URL & QR companion view', () => {
  it('round-trips curated script URLs compactly with active Fabled/Loric modifiers and zero secret fields', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    const url = buildShareScriptUrl(
      tb,
      { fabledIds: ['angel'], loricIds: ['pope'] },
      'https://random-role.vercel.app'
    );
    expect(url).toBe('https://random-role.vercel.app/?script=tb&mod=angel,pope');

    const parsed = parseShareScriptUrl(new URL(url).search);
    expect(parsed).not.toBeNull();
    expect(parsed!.script.id).toBe('tb');
    expect(parsed!.script.name).toBe('Trouble Brewing');
    expect(parsed!.fabledIds).toEqual(['angel']);
    expect(parsed!.loricIds).toEqual(['pope']);
  });

  it('round-trips custom scripts including bootlegger rules and rejects malformed inputs', () => {
    const custom: ScriptDefinition = {
      id: 'custom_friday',
      name: 'Friday Chaos',
      description: 'Custom test script',
      editionTag: 'Custom',
      isBuiltIn: false,
      characterIds: ['washerwoman', 'pixie', 'drunk', 'cerenovus', 'imp'],
      bootleggerRules: ['Everyone whispers on Day 1.'],
    };
    const url = buildShareScriptUrl(custom, { fabledIds: ['doomsayer'] }, 'https://example.com');
    expect(url).toContain('?script=custom:');

    const parsed = parseShareScriptUrl(new URL(url).search);
    expect(parsed).not.toBeNull();
    expect(parsed!.script.name).toBe('Friday Chaos');
    expect(parsed!.script.characterIds).toEqual(custom.characterIds);
    expect(parsed!.script.bootleggerRules).toEqual(['Everyone whispers on Day 1.']);
    expect(parsed!.fabledIds).toEqual(['doomsayer']);

    expect(parseShareScriptUrl('?script=does_not_exist')).toBeNull();
    expect(parseShareScriptUrl('?script=custom:!!!invalid!!!')).toBeNull();
  });

  it('renders spoiler-free companion PlayerScriptSheet in shared mode without Return to Grimoire button', () => {
    const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;
    render(
      <GameProvider>
        <PlayerScriptSheet
          sharedScriptOverride={{
            script: tb,
            fabledIds: ['angel'],
            loricIds: [],
            onExitShared: () => {},
          }}
        />
      </GameProvider>
    );

    expect(screen.getByText('Trouble Brewing')).toBeInTheDocument();
    expect(screen.getByText(/Shared player reference sheet/i)).toBeInTheDocument();
    expect(screen.getByText(/Angel:/i)).toBeInTheDocument();
    expect(screen.queryByText(/Return to Grimoire/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open App/i })).toBeInTheDocument();
  });
});
