import { describe, expect, it } from 'vitest';
import { RNG, hashSeed } from '../src/core/rng';

describe('RNG', () => {
  it('is deterministic for a given seed', () => {
    const a = new RNG(12345);
    const b = new RNG(12345);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different streams for different seeds', () => {
    const a = new RNG(1);
    const b = new RNG(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('resumes exactly from a serialized state', () => {
    const original = new RNG(999);
    for (let i = 0; i < 17; i++) original.next();
    const resumed = RNG.fromState(original.state);
    expect(Array.from({ length: 10 }, () => resumed.next())).toEqual(
      Array.from({ length: 10 }, () => original.next()),
    );
  });

  it('keeps range() within bounds inclusive', () => {
    const rng = new RNG(7);
    for (let i = 0; i < 2000; i++) {
      const value = rng.range(3, 9);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(9);
    }
  });

  it('respects relative weights', () => {
    const rng = new RNG(4242);
    const items = [
      { id: 'rare', w: 1 },
      { id: 'common', w: 99 },
    ];
    let common = 0;
    for (let i = 0; i < 5000; i++) {
      if (rng.weighted(items, (i2) => i2.w).id === 'common') common++;
    }
    expect(common / 5000).toBeGreaterThan(0.95);
  });

  it('hashes seed strings stably', () => {
    expect(hashSeed('crawler')).toBe(hashSeed('crawler'));
    expect(hashSeed('crawler')).not.toBe(hashSeed('crawler2'));
  });
});
