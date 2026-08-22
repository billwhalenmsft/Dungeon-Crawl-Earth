import { TILE_INFO, Tile } from '../../core/map/tiles';
import type { Game } from '../../core/sim/game';
import { derive } from '../../core/sim/stats';
import { STATUS_INFO } from '../../core/sim/statuses';
import type { Effects } from './effects';
import { RARITY_COLORS, UI, darken, withAlpha } from './palette';

export interface Camera {
  x: number;
  y: number;
}

export interface RenderOptions {
  /** Tile the cursor is over, for tooltips and targeting. */
  hover?: { x: number; y: number } | null;
  /** Active targeting state, if the player is aiming a skill. */
  targeting?: { x: number; y: number; range: number; radius: number } | null;
}

const FONT_STACK = '"JetBrains Mono", "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace';

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;

  tileSize = 24;
  camera: Camera = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.ctx = ctx;
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  get viewWidth(): number {
    return this.canvas.width / this.dpr;
  }

  get viewHeight(): number {
    return this.canvas.height / this.dpr;
  }

  get colsVisible(): number {
    return Math.ceil(this.viewWidth / this.tileSize);
  }

  get rowsVisible(): number {
    return Math.ceil(this.viewHeight / this.tileSize);
  }

  /** Keep the player centred, clamped so the view never runs off the map. */
  centerOn(x: number, y: number, mapWidth: number, mapHeight: number): void {
    const cols = this.colsVisible;
    const rows = this.rowsVisible;
    this.camera.x = Math.max(0, Math.min(mapWidth - cols, Math.round(x - cols / 2)));
    this.camera.y = Math.max(0, Math.min(mapHeight - rows, Math.round(y - rows / 2)));
    if (mapWidth <= cols) this.camera.x = Math.round((mapWidth - cols) / 2);
    if (mapHeight <= rows) this.camera.y = Math.round((mapHeight - rows) / 2);
  }

  screenToTile(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: Math.floor((clientX - rect.left) / this.tileSize) + this.camera.x,
      y: Math.floor((clientY - rect.top) / this.tileSize) + this.camera.y,
    };
  }

  draw(game: Game, effects: Effects, options: RenderOptions = {}): void {
    const ctx = this.ctx;
    const size = this.tileSize;

    ctx.save();
    if (effects.shake > 0) {
      // Deterministic wobble driven by the effect's own decay, so no RNG here.
      const t = performance.now() / 40;
      ctx.translate(Math.sin(t) * effects.shake, Math.cos(t * 1.3) * effects.shake);
    }

    ctx.fillStyle = UI.bg;
    ctx.fillRect(-20, -20, this.viewWidth + 40, this.viewHeight + 40);

    this.centerOn(game.player.x, game.player.y, game.map.width, game.map.height);

    const startX = this.camera.x;
    const startY = this.camera.y;
    const endX = Math.min(game.map.width, startX + this.colsVisible + 1);
    const endY = Math.min(game.map.height, startY + this.rowsVisible + 1);

    const sight = derive(game.player).sightRadius;

    ctx.font = `${Math.floor(size * 0.82)}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // --- Terrain ---
    for (let y = Math.max(0, startY); y < endY; y++) {
      for (let x = Math.max(0, startX); x < endX; x++) {
        const visible = game.map.isVisible(x, y);
        const explored = game.map.isExplored(x, y);
        if (!visible && !explored) continue;

        const tile = game.map.get(x, y) as Tile;
        const px = (x - startX) * size;
        const py = (y - startY) * size;

        // Light falls off with distance so the edge of vision reads as gloom
        // rather than a hard circle.
        const distance = Math.hypot(x - game.player.x, y - game.player.y);
        // Remembered ground stays clearly readable — a map you have already
        // walked should not be a guessing game — while staying obviously
        // distinct from what is lit right now.
        const light = visible ? Math.max(0.28, 1 - (distance / (sight + 1)) * 0.75) : 0.34;

        const isWall = tile === Tile.Wall;
        const base = isWall ? game.theme.wallColor : game.theme.floorColor;
        ctx.fillStyle = darken(base, 1 - light);
        ctx.fillRect(px, py, size, size);

        if (isWall) continue;

        const info = TILE_INFO[tile];
        let glyph = info.glyph;
        let color = '#4a505c';

        switch (tile) {
          case Tile.StairsDown:
            glyph = '>';
            color = '#f0d060';
            break;
          case Tile.Door:
            color = '#a07850';
            break;
          case Tile.Water:
            color = '#3a7a9a';
            break;
          case Tile.Rubble:
            color = '#5a5248';
            break;
          case Tile.SafeFloor:
            glyph = '·';
            color = '#4a7a5a';
            break;
          default:
            glyph = '·';
            break;
        }

        ctx.fillStyle = visible ? darken(color, 1 - light) : darken(color, 0.6);
        ctx.fillText(glyph, px + size / 2, py + size / 2 + 1);
      }
    }

    // --- Ground items (only where currently visible) ---
    for (const entry of game.ground) {
      if (!game.map.isVisible(entry.x, entry.y)) continue;
      const px = (entry.x - startX) * size;
      const py = (entry.y - startY) * size;
      if (px < -size || py < -size || px > this.viewWidth || py > this.viewHeight) continue;
      ctx.fillStyle = withAlpha(RARITY_COLORS[entry.item.rarity], 0.18);
      ctx.fillRect(px + 2, py + 2, size - 4, size - 4);
      ctx.fillStyle = RARITY_COLORS[entry.item.rarity];
      ctx.fillText(entry.item.glyph, px + size / 2, py + size / 2 + 1);
    }

    // --- Targeting overlay ---
    if (options.targeting) {
      const { x, y, range, radius } = options.targeting;
      ctx.strokeStyle = withAlpha('#f0a63c', 0.5);
      ctx.lineWidth = 1;
      for (let ty = game.player.y - range; ty <= game.player.y + range; ty++) {
        for (let tx = game.player.x - range; tx <= game.player.x + range; tx++) {
          if (Math.max(Math.abs(tx - game.player.x), Math.abs(ty - game.player.y)) > range) continue;
          if (!game.map.isVisible(tx, ty)) continue;
          ctx.fillStyle = withAlpha('#f0a63c', 0.06);
          ctx.fillRect((tx - startX) * size, (ty - startY) * size, size, size);
        }
      }
      for (let ty = y - radius; ty <= y + radius; ty++) {
        for (let tx = x - radius; tx <= x + radius; tx++) {
          if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) > radius) continue;
          ctx.fillStyle = withAlpha('#ff6b6b', 0.22);
          ctx.fillRect((tx - startX) * size, (ty - startY) * size, size, size);
        }
      }
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2;
      ctx.strokeRect((x - startX) * size + 1, (y - startY) * size + 1, size - 2, size - 2);
    }

    // --- Monsters ---
    for (const monster of game.monsters) {
      if (!monster.alive) continue;
      if (!game.map.isVisible(monster.x, monster.y)) continue;
      const px = (monster.x - startX) * size;
      const py = (monster.y - startY) * size;
      if (px < -size || py < -size || px > this.viewWidth || py > this.viewHeight) continue;

      if (monster.boss) {
        ctx.fillStyle = withAlpha('#ff5f7f', 0.16);
        ctx.fillRect(px, py, size, size);
      }

      ctx.fillStyle = monster.color;
      ctx.fillText(monster.glyph, px + size / 2, py + size / 2 + 1);

      // Health pip under anything that has been hurt.
      if (monster.hp < monster.maxHp) {
        const pct = monster.hp / monster.maxHp;
        ctx.fillStyle = '#000';
        ctx.fillRect(px + 3, py + size - 4, size - 6, 3);
        ctx.fillStyle = pct > 0.5 ? '#5fd08a' : pct > 0.25 ? '#f0c060' : '#e05252';
        ctx.fillRect(px + 3, py + size - 4, (size - 6) * pct, 3);
      }

      if (monster.statuses.length > 0) {
        ctx.font = `${Math.floor(size * 0.4)}px ${FONT_STACK}`;
        ctx.fillStyle = '#ffd166';
        ctx.fillText(
          STATUS_INFO[monster.statuses[0].id].glyph,
          px + size - 5,
          py + 5,
        );
        ctx.font = `${Math.floor(size * 0.82)}px ${FONT_STACK}`;
      }
    }

    // --- Player ---
    {
      const px = (game.player.x - startX) * size;
      const py = (game.player.y - startY) * size;
      ctx.fillStyle = withAlpha('#f4e7c3', 0.14);
      ctx.fillRect(px, py, size, size);
      ctx.fillStyle = game.player.alive ? '#fff4d6' : '#6b7280';
      ctx.fillText('@', px + size / 2, py + size / 2 + 1);
    }

    // --- Hover highlight ---
    if (options.hover && game.map.inBounds(options.hover.x, options.hover.y)) {
      ctx.strokeStyle = withAlpha('#d6dae2', 0.3);
      ctx.lineWidth = 1;
      ctx.strokeRect(
        (options.hover.x - startX) * size + 0.5,
        (options.hover.y - startY) * size + 0.5,
        size - 1,
        size - 1,
      );
    }

    // --- Effects ---
    for (const flash of this.sortedFlashes(effects)) {
      const alpha = (flash.life / flash.maxLife) * 0.6;
      ctx.fillStyle = withAlpha(flash.color, alpha);
      ctx.fillRect((flash.x - startX) * size, (flash.y - startY) * size, size, size);
    }

    ctx.font = `bold ${Math.floor(size * 0.62)}px ${FONT_STACK}`;
    for (const floater of effects.floaters) {
      const alpha = Math.min(1, floater.life / (floater.maxLife * 0.5));
      const px = (floater.x - startX) * size + size / 2;
      const py = (floater.y - startY) * size + size / 2;
      ctx.fillStyle = withAlpha('#000000', alpha * 0.7);
      ctx.fillText(floater.text, px + 1, py + 1);
      ctx.fillStyle = withAlpha(floater.color, alpha);
      ctx.fillText(floater.text, px, py);
    }

    ctx.restore();

    // --- Collapse vignette ---
    if (game.collapsing) {
      const pulse = 0.18 + Math.sin(performance.now() / 200) * 0.08;
      const gradient = ctx.createRadialGradient(
        this.viewWidth / 2,
        this.viewHeight / 2,
        Math.min(this.viewWidth, this.viewHeight) * 0.25,
        this.viewWidth / 2,
        this.viewHeight / 2,
        Math.max(this.viewWidth, this.viewHeight) * 0.7,
      );
      gradient.addColorStop(0, 'rgba(255,0,0,0)');
      gradient.addColorStop(1, `rgba(180,0,0,${pulse})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
    }
  }

  private sortedFlashes(effects: Effects) {
    return effects.flashes;
  }

  /** Small overview map drawn into a separate canvas. */
  drawMinimap(target: HTMLCanvasElement, game: Game): void {
    const ctx = target.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = target.getBoundingClientRect();
    if (rect.width === 0) return;
    target.width = Math.floor(rect.width * dpr);
    target.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fractional scale, not floored: flooring throws away up to a whole pixel
    // per tile, which on a 72-wide map leaves the minimap half the size of the
    // box it is drawn into.
    const scale = Math.min(rect.width / game.map.width, rect.height / game.map.height);
    const cell = Math.max(1, Math.ceil(scale));
    const offsetX = (rect.width - game.map.width * scale) / 2;
    const offsetY = (rect.height - game.map.height * scale) / 2;

    ctx.fillStyle = UI.bg;
    ctx.fillRect(0, 0, rect.width, rect.height);

    for (let y = 0; y < game.map.height; y++) {
      for (let x = 0; x < game.map.width; x++) {
        if (!game.map.isExplored(x, y)) continue;
        const tile = game.map.get(x, y);
        if (tile === Tile.Wall) continue;
        ctx.fillStyle =
          tile === Tile.StairsDown
            ? '#f0d060'
            : tile === Tile.SafeFloor
              ? '#4a7a5a'
              : game.map.isVisible(x, y)
                ? '#4a5262'
                : '#272c36';
        ctx.fillRect(offsetX + x * scale, offsetY + y * scale, cell, cell);
      }
    }

    for (const monster of game.monsters) {
      if (!monster.alive || !game.map.isVisible(monster.x, monster.y)) continue;
      ctx.fillStyle = monster.boss ? '#ff5f7f' : '#e07070';
      ctx.fillRect(offsetX + monster.x * scale, offsetY + monster.y * scale, cell, cell);
    }

    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(
      offsetX + game.player.x * scale - 1,
      offsetY + game.player.y * scale - 1,
      cell + 2,
      cell + 2,
    );
  }
}
