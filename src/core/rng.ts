/**
 * Deterministic, serializable PRNG (mulberry32).
 *
 * Every random decision in the sim must go through an RNG instance so a given
 * seed always reproduces the same run. That is what makes save/replay work and
 * what will let an authoritative server validate a client later.
 */
export class RNG {
  private s: number;

  constructor(seed: number = 0x2f6e2b1) {
    this.s = seed >>> 0;
  }

  /** Current internal state, for serialization. */
  get state(): number {
    return this.s >>> 0;
  }

  static fromState(state: number): RNG {
    return new RNG(state >>> 0);
  }

  /** Float in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** Integer in [min, max] inclusive. */
  range(min: number, max: number): number {
    if (max < min) return min;
    return min + this.int(max - min + 1);
  }

  /** Float in [min, max). */
  float(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }

  /** Weighted pick. `weightOf` must return a non-negative number. */
  weighted<T>(arr: readonly T[], weightOf: (item: T) => number): T {
    let total = 0;
    for (const item of arr) total += Math.max(0, weightOf(item));
    if (total <= 0) return this.pick(arr);
    let roll = this.next() * total;
    for (const item of arr) {
      roll -= Math.max(0, weightOf(item));
      if (roll <= 0) return item;
    }
    return arr[arr.length - 1];
  }

  /** Fisher-Yates, in place. */
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /** Sum of `count` dice with `sides` faces. */
  dice(count: number, sides: number): number {
    let total = 0;
    for (let i = 0; i < count; i++) total += 1 + this.int(sides);
    return total;
  }

  /**
   * A new RNG seeded from this one. Used to give subsystems (map gen, loot)
   * independent streams so consuming a different number of rolls in one place
   * does not shift results everywhere else.
   */
  fork(): RNG {
    return new RNG((this.int(0xffffffff) ^ 0x9e3779b9) >>> 0);
  }
}

/** Turn an arbitrary string (a user-typed seed) into a numeric seed. */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
