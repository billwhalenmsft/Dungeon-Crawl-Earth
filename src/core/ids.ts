/**
 * Deterministic id allocator. Ids must not use Math.random or Date.now or the
 * sim stops being reproducible from a seed.
 */
export class IdGen {
  private counter: number;

  constructor(start = 1) {
    this.counter = start;
  }

  next(prefix: string): string {
    return `${prefix}_${this.counter++}`;
  }

  get state(): number {
    return this.counter;
  }

  static fromState(state: number): IdGen {
    return new IdGen(state);
  }
}
