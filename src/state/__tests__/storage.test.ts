import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SESSION_STORAGE_KEY,
  SCRIPTS_STORAGE_KEY,
  loadSession,
  saveSession,
  clearSession,
  loadSavedScripts,
  saveSavedScripts,
} from '../storage';
import { createInitialState } from '../gameReducer';

describe('storage persistence and resilience', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('recovers cleanly from corrupt JSON and invalid schema versions', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, '{not-valid-json');
    expect(loadSession()).toBeNull();

    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ schemaVersion: 999 }));
    expect(loadSession()).toBeNull();

    localStorage.setItem(SCRIPTS_STORAGE_KEY, 'corrupt!');
    expect(loadSavedScripts()).toEqual([]);
  });

  it('handles localStorage.setItem QuotaExceededError without throwing', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(() => saveSession(createInitialState())).not.toThrow();
    expect(() => saveSavedScripts([])).not.toThrow();
  });

  it('round-trips valid session and saved scripts independently', () => {
    const state = { ...createInitialState(), playerCount: 11 };
    saveSession(state);
    expect(loadSession()?.playerCount).toBe(11);

    saveSavedScripts([
      {
        id: 'fav1',
        name: 'House Special',
        description: 'Group favorite',
        editionTag: 'Custom',
        characterIds: ['washerwoman', 'imp'],
      },
    ]);
    clearSession();
    expect(loadSession()).toBeNull();
    expect(loadSavedScripts()).toHaveLength(1);
    expect(loadSavedScripts()[0].name).toBe('House Special');
  });
});
