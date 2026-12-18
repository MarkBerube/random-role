import { describe, it, expect } from 'vitest';
import { normalizeCharacterId, defaultAlignmentForTeam } from '../botc';

describe('botc type helpers', () => {
  it('normalizes compact, snake_case, hyphenated, and punctuated IDs', () => {
    expect(normalizeCharacterId('pit_hag')).toBe('pithag');
    expect(normalizeCharacterId('Al-Hadikhia')).toBe('alhadikhia');
    expect(normalizeCharacterId("Lil' Monsta")).toBe('lilmonsta');
    expect(normalizeCharacterId('washerwoman')).toBe('washerwoman');
  });

  it('maps teams to default starting alignment', () => {
    expect(defaultAlignmentForTeam('townsfolk')).toBe('good');
    expect(defaultAlignmentForTeam('outsider')).toBe('good');
    expect(defaultAlignmentForTeam('minion')).toBe('evil');
    expect(defaultAlignmentForTeam('demon')).toBe('evil');
    expect(defaultAlignmentForTeam('traveller')).toBe('good');
  });
});
