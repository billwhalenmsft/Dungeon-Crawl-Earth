/**
 * Transient visual feedback: floating damage numbers, hit flashes, screen
 * shake. Purely cosmetic — the sim knows nothing about any of it, so dropping
 * this file would not change a single game outcome.
 */
export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  /** Seconds remaining. */
  life: number;
  maxLife: number;
  vy: number;
}

export interface Flash {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export class Effects {
  floaters: Floater[] = [];
  flashes: Flash[] = [];
  shake = 0;

  addFloater(x: number, y: number, text: string, color: string, big = false): void {
    this.floaters.push({
      x,
      y,
      text,
      color,
      life: big ? 1.3 : 0.9,
      maxLife: big ? 1.3 : 0.9,
      vy: big ? -1.6 : -1.1,
    });
    // Cap so a huge multi-hit turn cannot flood the screen.
    if (this.floaters.length > 40) this.floaters.splice(0, this.floaters.length - 40);
  }

  addFlash(x: number, y: number, color: string): void {
    this.flashes.push({ x, y, color, life: 0.25, maxLife: 0.25 });
    if (this.flashes.length > 60) this.flashes.splice(0, this.flashes.length - 60);
  }

  addShake(amount: number): void {
    this.shake = Math.min(14, this.shake + amount);
  }

  update(dt: number): void {
    for (const floater of this.floaters) {
      floater.life -= dt;
      floater.y += floater.vy * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const flash of this.flashes) flash.life -= dt;
    this.flashes = this.flashes.filter((f) => f.life > 0);

    this.shake *= Math.pow(0.001, dt);
    if (this.shake < 0.1) this.shake = 0;
  }

  clear(): void {
    this.floaters = [];
    this.flashes = [];
    this.shake = 0;
  }
}
