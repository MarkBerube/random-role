import { describe, it, expect } from 'vitest';
import {
  getBaseDistribution,
  isTeensyville,
  computeSetupAdjustments,
} from '../distribution';

describe('distribution rules', () => {
  it('matches official BotC setup table for 5 to 15 players', () => {
    expect(getBaseDistribution(5)).toEqual({ townsfolk: 3, outsider: 0, minion: 1, demon: 1 });
    expect(getBaseDistribution(6)).toEqual({ townsfolk: 3, outsider: 1, minion: 1, demon: 1 });
    expect(getBaseDistribution(7)).toEqual({ townsfolk: 5, outsider: 0, minion: 1, demon: 1 });
    expect(getBaseDistribution(8)).toEqual({ townsfolk: 5, outsider: 1, minion: 1, demon: 1 });
    expect(getBaseDistribution(9)).toEqual({ townsfolk: 5, outsider: 2, minion: 1, demon: 1 });
    expect(getBaseDistribution(10)).toEqual({ townsfolk: 7, outsider: 0, minion: 2, demon: 1 });
    expect(getBaseDistribution(11)).toEqual({ townsfolk: 7, outsider: 1, minion: 2, demon: 1 });
    expect(getBaseDistribution(12)).toEqual({ townsfolk: 7, outsider: 2, minion: 2, demon: 1 });
    expect(getBaseDistribution(13)).toEqual({ townsfolk: 9, outsider: 0, minion: 3, demon: 1 });
    expect(getBaseDistribution(14)).toEqual({ townsfolk: 9, outsider: 1, minion: 3, demon: 1 });
    expect(getBaseDistribution(15)).toEqual({ townsfolk: 9, outsider: 2, minion: 3, demon: 1 });
  });

  it('detects Teensyville for 5–6 players only', () => {
    expect(isTeensyville(5)).toBe(true);
    expect(isTeensyville(6)).toBe(true);
    expect(isTeensyville(7)).toBe(false);
    expect(isTeensyville(12)).toBe(false);
  });

  it('reports setup adjustments for bag roles and active fabled', () => {
    const adjustments = computeSetupAdjustments(
      [
        { characterId: 'baron', count: 1 },
        { characterId: 'fanggu', count: 1 },
        { characterId: 'vigormortis', count: 1 },
      ],
      ['sentinel']
    );
    expect(adjustments.find((a) => a.sourceId === 'baron')?.outsiderDelta).toBe(2);
    expect(adjustments.find((a) => a.sourceId === 'fanggu')?.outsiderDelta).toBe(1);
    expect(adjustments.find((a) => a.sourceId === 'vigormortis')?.outsiderDelta).toBe(-1);
    expect(adjustments.find((a) => a.sourceId === 'sentinel')).toBeDefined();
  });
});
