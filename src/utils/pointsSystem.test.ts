import { describe, it, expect } from 'vitest';
import {
  LEVELS,
  PERKS,
  getLevel,
  getLevelProgress,
  getUnlockedPerks,
  getNextPerk,
} from '@/utils/pointsSystem';

describe('getLevel', () => {
  it('returns Newcomer for 0 and negative points', () => {
    expect(getLevel(0).title).toBe('Newcomer');
    expect(getLevel(-5).title).toBe('Newcomer');
  });

  it('hits every level boundary (points are decimal)', () => {
    expect(getLevel(4.9).title).toBe('Newcomer');
    expect(getLevel(5).title).toBe('Active Member');
    expect(getLevel(19.9).title).toBe('Active Member');
    expect(getLevel(20).title).toBe('Contributor');
    expect(getLevel(49.9).title).toBe('Contributor');
    expect(getLevel(50).title).toBe('Rising Star');
    expect(getLevel(100).title).toBe('Campus Legend');
    expect(getLevel(250).title).toBe('Elite');
    expect(getLevel(500).title).toBe('Mijedu Icon');
  });

  it('caps at the top level for very large point totals', () => {
    expect(getLevel(1_000_000).title).toBe('Mijedu Icon');
  });

  it('exposes monotonically increasing minPoints across LEVELS', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].minPoints).toBeGreaterThanOrEqual(LEVELS[i - 1].minPoints);
    }
  });
});

describe('getLevelProgress', () => {
  it('returns 0 at a level minimum', () => {
    expect(getLevelProgress(5)).toBe(0);
    expect(getLevelProgress(50)).toBe(0);
  });

  it('returns a partial percentage within a level', () => {
    // Level 2: 5 → 20, so 10 is 1/3 of the way
    expect(getLevelProgress(10)).toBeCloseTo(33.33, 1);
  });

  it('returns 100 for the top (infinite) level', () => {
    expect(getLevelProgress(500)).toBe(100);
    expect(getLevelProgress(9_999)).toBe(100);
  });

  it('never exceeds 100', () => {
    expect(getLevelProgress(19.9)).toBeLessThanOrEqual(100);
  });
});

describe('getUnlockedPerks', () => {
  it('returns no perks at 0 points', () => {
    expect(getUnlockedPerks(0)).toEqual([]);
  });

  it('unlocks perks by threshold', () => {
    expect(getUnlockedPerks(5).map(p => p.label)).toEqual(['Custom Bio']);
    expect(getUnlockedPerks(20).map(p => p.label)).toEqual(['Custom Bio', 'Priority Feed']);
  });

  it('unlocks every perk at 500+ points', () => {
    expect(getUnlockedPerks(500)).toHaveLength(PERKS.length);
  });
});

describe('getNextPerk', () => {
  it('returns the first locked perk', () => {
    expect(getNextPerk(0)?.label).toBe('Custom Bio');
    expect(getNextPerk(30)?.label).toBe('Exclusive Badge');
  });

  it('returns null once every perk is unlocked', () => {
    expect(getNextPerk(500)).toBeNull();
  });
});
