import { BOSS_BY_DEPTH, getMonster, monstersForDepth } from '../data/monsters';
import {
  BOPCA_LINES,
  BOSS_DIALOGUE,
  ELSEWHERE_LINES,
  ODETTE_LINES,
  type BopcaSituation,
} from '../data/characters';
import { FINAL_DEPTH, themeFor, type FloorTheme } from '../data/floors';
import {
  SPECIALIZATION_DEPTH,
  getSpecialization,
  specializationsFor,
} from '../data/specializations';
import { getSkill } from '../data/skills';
import { EventBus, type GameEvent } from '../events';
import { IdGen } from '../ids';
import { chebyshev, computeFov, hasLineOfSight } from '../map/fov';
import { dijkstraMap } from '../map/pathfind';
import { generateFloor, reachableTiles } from '../map/generate';
import { DungeonMap, Tile, roomCenter, type Room } from '../map/tiles';
import { RNG, hashSeed } from '../rng';
import type {
  Actor,
  BoxTier,
  EquipSlot,
  GroundItem,
  Item,
  LogEntry,
  LogTone,
  Point,
  Attribute,
  Narration,
} from '../types';
import { decide } from './ai';
import { createMonster, createPlayer, gainXp } from './actor';
import { applyDamage, healActor, resolveAttack, restoreMp } from './combat';
import { makeLootBox, openBox, rollFloorItem, rollShopStock } from './loot';
import { Showrunner } from './showrunner';
import { derive } from './stats';
import { applyStatus, cureHarmful, hasStatus, tickStatuses } from './statuses';

export interface GameConfig {
  seed: string;
  classId: string;
  playerName: string;
  mapWidth?: number;
  mapHeight?: number;
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

const OK: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const CEREMONY = fail('The System is waiting for your answer.');

/** How many turns before collapse the System starts warning you. */
const COLLAPSE_WARNING = 120;

export class Game {
  readonly bus = new EventBus();
  readonly config: GameConfig;

  seedValue: number;
  rng: RNG;
  ids: IdGen;

  map!: DungeonMap;
  theme!: FloorTheme;
  depth = 1;
  player!: Actor;
  monsters: Actor[] = [];
  ground: GroundItem[] = [];
  stairs: Point = { x: 0, y: 0 };
  shop: Item[] = [];
  shopRoom: Room | null = null;

  /** Player turns taken. This is the clock the player and the fiction see. */
  turn = 0;
  /** Scheduler ticks. Several of these pass per player turn at normal speed. */
  tickCount = 0;
  collapseTimer = 0;
  collapsing = false;
  warned = false;
  /** Player turns spent inside a collapse, driving the damage cadence. */
  collapseElapsed = 0;
  turnsIdle = 0;

  over = false;
  victory = false;
  /** Bosses already announced, so the reveal only lands once per boss. */
  announcedBosses = new Set<string>();
  /** Bosses that have delivered their below-half-health line. */
  bloodiedBosses = new Set<string>();
  /** Floors where Sixth has already greeted the player. */
  greetedDepths = new Set<number>();

  /**
   * Specialisation ids on offer, or null when there is no pending choice.
   * While this is set the run is genuinely paused: player actions are refused
   * until `chooseSpecialization` resolves it, so the ceremony is a gate rather
   * than a dismissable popup.
   */
  pendingSpecialization: string[] | null = null;

  log: LogEntry[] = [];
  private logCounter = 0;

  showrunner: Showrunner;

  constructor(config: GameConfig) {
    this.config = config;
    this.seedValue = hashSeed(config.seed);
    this.rng = new RNG(this.seedValue);
    this.ids = new IdGen();

    // Derived from the seed rather than forked off the live stream: the live
    // stream's position is restored from a save, but a fork's is not, and a
    // diverging Showrunner changes loot luck and viewer gain.
    this.showrunner = new Showrunner(new RNG((this.seedValue ^ 0x5f3759df) >>> 0), {
      log: (text, tone, narrate) => this.addLog(text, tone, narrate),
      grant: (reward) => this.grantReward(reward),
    });

    this.bus.on((event) => this.showrunner.handle(event));
  }

  /** Build floor 1 and the player. Call once after construction. */
  start(): void {
    this.buildFloor(1);
    this.addLog(this.theme.intro, 'system', 'critical');
    this.addLog(
      `${this.player.name}, floor 1: ${this.theme.name}. Find the stairs. Do not stop moving.`,
      'system',
      'normal',
    );
    this.refreshFov();
    this.showrunner.setCharisma(derive(this.player).attrs.cha);
  }

  // ---------------------------------------------------------------- floors

  private buildFloor(depth: number): void {
    this.depth = depth;
    this.theme = themeFor(depth);
    const floorRng = this.rng.fork();

    const width = this.config.mapWidth ?? 72;
    const height = this.config.mapHeight ?? 44;

    const generated = generateFloor(floorRng, {
      width,
      height,
      minLeafSize: 8,
      maxLeafSize: 17,
      safeRoom: this.theme.safeRoom,
      bossRoom: this.theme.bossRoom,
      clutter: this.theme.clutter,
    });

    this.map = generated.map;
    this.stairs = generated.stairs;
    this.monsters = [];
    this.ground = [];
    this.shop = [];
    this.shopRoom = null;

    if (!this.player) {
      this.player = createPlayer(
        this.ids,
        floorRng,
        this.config.classId,
        this.config.playerName,
        generated.entry.x,
        generated.entry.y,
      );
    } else {
      this.player.x = generated.entry.x;
      this.player.y = generated.entry.y;
      this.player.energy = 0;
    }

    this.populate(floorRng, generated.rooms);

    this.collapseTimer = this.theme.collapseTurns;
    this.collapsing = false;
    this.collapseElapsed = 0;
    this.warned = false;
  }

  private populate(rng: RNG, rooms: Room[]): void {
    const reachable = reachableTiles(this.map, { x: this.player.x, y: this.player.y });
    const entryRoom = rooms.find((r) => r.kind === 'entry');
    const safeRoom = rooms.find((r) => r.kind === 'safe');
    const bossRoom = rooms.find((r) => r.kind === 'boss');

    if (safeRoom) {
      this.shopRoom = safeRoom;
      this.shop = rollShopStock(this.ids, rng, this.depth, 5);
    }

    const spawnable = (x: number, y: number): boolean => {
      if (!this.map.walkable(x, y)) return false;
      if (!reachable.has(this.map.idx(x, y))) return false;
      if (this.map.get(x, y) === Tile.SafeFloor) return false;
      if (x === this.player.x && y === this.player.y) return false;
      if (chebyshev(x, y, this.player.x, this.player.y) < 6) return false;
      return !this.actorAt(x, y);
    };

    const pickSpot = (room?: Room): Point | null => {
      for (let attempt = 0; attempt < 60; attempt++) {
        const r = room ?? rooms[rng.int(rooms.length)];
        if (!room && (r === entryRoom || r === safeRoom)) continue;
        const x = rng.range(r.x, r.x + r.w - 1);
        const y = rng.range(r.y, r.y + r.h - 1);
        if (spawnable(x, y)) return { x, y };
      }
      return null;
    };

    // --- Boss ---
    const bossId = BOSS_BY_DEPTH[this.depth];
    if (bossId && bossRoom) {
      const def = getMonster(bossId);
      if (def) {
        const spot = pickSpot(bossRoom) ?? roomCenter(bossRoom);
        this.monsters.push(createMonster(this.ids, def, this.depth, spot.x, spot.y));
      }
    }

    // --- Regular monsters. Density rises with depth but is capped so a floor
    // stays navigable rather than becoming a wall of bodies. ---
    const pool = monstersForDepth(this.theme.monsterDepth);
    const count = Math.min(36, 8 + Math.floor(this.depth * 3.2) + rng.int(4));
    if (pool.length > 0) {
      for (let i = 0; i < count; i++) {
        const spot = pickSpot();
        if (!spot) continue;
        const def = rng.weighted(pool, (m) => m.weight);
        this.monsters.push(createMonster(this.ids, def, this.theme.monsterDepth, spot.x, spot.y));
      }
    }

    // --- Ground loot and loot boxes ---
    const lootCount = 3 + rng.int(4);
    for (let i = 0; i < lootCount; i++) {
      const spot = pickSpot();
      if (!spot) continue;
      this.ground.push({
        id: this.ids.next('ground'),
        item: rollFloorItem(this.ids, rng, this.depth),
        x: spot.x,
        y: spot.y,
      });
    }

    const boxCount = 1 + rng.int(3);
    for (let i = 0; i < boxCount; i++) {
      const spot = pickSpot();
      if (!spot) continue;
      const tier: BoxTier =
        this.depth >= 8
          ? rng.pick(['gold', 'platinum'] as BoxTier[])
          : this.depth >= 5
            ? rng.pick(['silver', 'gold'] as BoxTier[])
            : rng.pick(['bronze', 'bronze', 'silver'] as BoxTier[]);
      this.ground.push({
        id: this.ids.next('ground'),
        item: makeLootBox(this.ids, tier),
        x: spot.x,
        y: spot.y,
      });
    }
  }

  // ---------------------------------------------------------------- queries

  actorAt(x: number, y: number): Actor | undefined {
    if (this.player.alive && this.player.x === x && this.player.y === y) return this.player;
    return this.monsters.find((m) => m.alive && m.x === x && m.y === y);
  }

  monsterAt(x: number, y: number): Actor | undefined {
    return this.monsters.find((m) => m.alive && m.x === x && m.y === y);
  }

  groundAt(x: number, y: number): GroundItem[] {
    return this.ground.filter((g) => g.x === x && g.y === y);
  }

  get inSafeRoom(): boolean {
    return this.map.get(this.player.x, this.player.y) === Tile.SafeFloor;
  }

  get onStairs(): boolean {
    return this.map.get(this.player.x, this.player.y) === Tile.StairsDown;
  }

  get visibleMonsters(): Actor[] {
    return this.monsters.filter((m) => m.alive && this.map.isVisible(m.x, m.y));
  }

  // ---------------------------------------------------------------- logging

  addLog(
    text: string,
    tone: LogTone = 'plain',
    narrate: Narration = false,
    speaker?: string,
  ): void {
    this.log.push({ id: this.logCounter++, text, tone, turn: this.turn, narrate, speaker });
    // Bound the log so a long run cannot grow memory without limit.
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
  }

  /** Events that mean the run is actually going somewhere. */
  private static readonly EVENTFUL = new Set<GameEvent['type']>([
    'attack',
    'kill',
    'pickup',
    'boxOpened',
    'descend',
    'levelUp',
    'damage',
    'purchase',
  ]);

  private emit(event: GameEvent): void {
    // "Idle" means nothing interesting is happening, not that no key was
    // pressed — walking down an empty corridor for thirty turns is exactly the
    // situation the System is supposed to comment on.
    if (Game.EVENTFUL.has(event.type)) this.turnsIdle = 0;
    this.bus.emit(event);
  }

  // ---------------------------------------------------------------- actions

  /** Move, or attack whatever is in the way. */
  playerMove(dx: number, dy: number): ActionResult {
    if (this.over) return fail('The run is over.');
    if (this.pendingSpecialization) return CEREMONY;
    if (hasStatus(this.player, 'stunned')) {
      this.addLog('You are stunned and cannot move.', 'bad');
      this.endPlayerTurn();
      return OK;
    }

    const nx = this.player.x + dx;
    const ny = this.player.y + dy;

    const target = this.monsterAt(nx, ny);
    if (target) return this.playerAttack(target);

    if (!this.map.walkable(nx, ny)) return fail('Blocked.');

    const from = { x: this.player.x, y: this.player.y };
    this.player.x = nx;
    this.player.y = ny;
    this.emit({ type: 'move', actor: this.player, from });

    this.describeTile();
    this.endPlayerTurn();
    return OK;
  }

  private describeTile(): void {
    const items = this.groundAt(this.player.x, this.player.y);
    if (items.length === 1) {
      this.addLog(`There is a ${items[0].item.name} here. [g] to take it.`, 'loot');
    } else if (items.length > 1) {
      this.addLog(`There are ${items.length} things here. [g] to take them.`, 'loot');
    }
    if (this.onStairs) {
      this.addLog('Stairs down. [>] to descend.', 'system');
    }
    if (this.inSafeRoom && this.shop.length > 0) {
      this.addLog('A safe room. [b] to browse the stock.', 'system');
      if (!this.greetedDepths.has(this.depth)) {
        this.greetedDepths.add(this.depth);
        this.speakBopca(this.depth >= 5 ? 'deepGreeting' : 'greeting', 'normal');
      }
    }
  }

  playerAttack(target: Actor): ActionResult {
    const result = resolveAttack(this.rng, this.player, target);
    if (!result.hit) {
      this.addLog(`You miss the ${target.name}.`, 'plain');
      this.emit({ type: 'miss', attacker: this.player, target });
    } else {
      this.addLog(
        result.crit
          ? `Critical! You hit the ${target.name} for ${result.damage}.`
          : `You hit the ${target.name} for ${result.damage}.`,
        result.crit ? 'good' : 'plain',
      );
      this.emit({
        type: 'attack',
        attacker: this.player,
        target,
        damage: result.damage,
        crit: result.crit,
        killed: result.killed,
      });
      if (result.killed) this.killActor(this.player, target);
    }
    this.endPlayerTurn();
    return OK;
  }

  playerWait(): ActionResult {
    if (this.over) return fail('The run is over.');
    if (this.pendingSpecialization) return CEREMONY;
    this.endPlayerTurn();
    return OK;
  }

  /**
   * Use a skill. `target` is required for ranged/blast-at-range skills; melee
   * and self skills ignore it.
   */
  useSkill(skillId: string, target?: Point): ActionResult {
    if (this.over) return fail('The run is over.');
    if (this.pendingSpecialization) return CEREMONY;
    const skill = getSkill(skillId);
    if (!skill) return fail('Unknown skill.');
    if (!this.player.skills.includes(skillId)) return fail('You do not know that.');
    if ((this.player.cooldowns[skillId] ?? 0) > 0) {
      return fail(`${skill.name} is on cooldown (${this.player.cooldowns[skillId]}).`);
    }
    if (this.player.mp < skill.mpCost) return fail('Not enough mana.');
    if (hasStatus(this.player, 'stunned')) return fail('You are stunned.');

    const affected: Actor[] = [];
    const power = skill.power ?? 1;

    switch (skill.targeting) {
      case 'self': {
        if (skill.power) {
          // `power` scales the heal, as it does for every other targeting mode.
          // It was previously read as a boolean here, which silently made a
          // signature heal identical to the level-one one.
          const base = 20 + derive(this.player).maxHp * 0.22;
          const healed = healActor(this.player, Math.round(base * skill.power));
          this.addLog(`${skill.name}: you patch yourself up for ${healed}.`, 'good');
          this.emit({ type: 'heal', target: this.player, amount: healed });
        }
        if (skill.status) {
          applyStatus(this.player, skill.status.id, skill.status.duration, skill.status.power);
          this.addLog(`${skill.name}: ${skill.status.id}.`, 'good');
        }
        affected.push(this.player);
        break;
      }

      case 'melee': {
        const victim = target
          ? this.monsterAt(target.x, target.y)
          : this.adjacentMonsters()[0];
        if (!victim) return fail('Nothing in reach.');
        if (chebyshev(this.player.x, this.player.y, victim.x, victim.y) > 1) {
          return fail('Too far for that.');
        }
        this.applySkillDamage(victim, power, skill.id, skill.status);
        affected.push(victim);
        break;
      }

      case 'ranged': {
        if (!target) return fail('Pick a target.');
        const victim = this.monsterAt(target.x, target.y);
        if (!victim) return fail('Nothing there.');
        const dist = chebyshev(this.player.x, this.player.y, victim.x, victim.y);
        if (dist > (skill.range ?? 5)) return fail('Out of range.');
        if (!hasLineOfSight(this.map, this.player.x, this.player.y, victim.x, victim.y)) {
          return fail('No line of sight.');
        }
        this.applySkillDamage(victim, power, skill.id, skill.status);
        affected.push(victim);
        break;
      }

      case 'blast':
      case 'cone': {
        const center =
          skill.range && target
            ? target
            : { x: this.player.x, y: this.player.y };
        if (skill.range && target) {
          const dist = chebyshev(this.player.x, this.player.y, target.x, target.y);
          if (dist > skill.range) return fail('Out of range.');
          if (!hasLineOfSight(this.map, this.player.x, this.player.y, target.x, target.y)) {
            return fail('No line of sight.');
          }
        }
        const radius = skill.radius ?? 1;
        for (const monster of this.monsters) {
          if (!monster.alive) continue;
          if (chebyshev(center.x, center.y, monster.x, monster.y) > radius) continue;
          this.applySkillDamage(monster, skill.power ? power : 0, skill.id, skill.status);
          affected.push(monster);
        }
        if (affected.length === 0) this.addLog(`${skill.name} hits nothing.`, 'plain');
        break;
      }
    }

    this.player.mp -= skill.mpCost;
    this.player.cooldowns[skillId] = skill.cooldown;
    this.emit({ type: 'skill', actor: this.player, skillId, targets: affected });
    this.endPlayerTurn();
    return OK;
  }

  private adjacentMonsters(): Actor[] {
    return this.monsters.filter(
      (m) => m.alive && chebyshev(m.x, m.y, this.player.x, this.player.y) <= 1,
    );
  }

  private applySkillDamage(
    victim: Actor,
    powerMultiplier: number,
    skillName: string,
    status?: { id: import('../types').StatusId; duration: number; power: number },
  ): void {
    if (powerMultiplier > 0) {
      const result = resolveAttack(this.rng, this.player, victim, powerMultiplier);
      if (!result.hit) {
        this.addLog(`${skillName} misses the ${victim.name}.`, 'plain');
        this.emit({ type: 'miss', attacker: this.player, target: victim });
      } else {
        this.addLog(
          `${skillName} hits the ${victim.name} for ${result.damage}.`,
          result.crit ? 'good' : 'plain',
        );
        this.emit({
          type: 'attack',
          attacker: this.player,
          target: victim,
          damage: result.damage,
          crit: result.crit,
          killed: result.killed,
        });
        if (result.killed) {
          this.killActor(this.player, victim);
          return;
        }
      }
    }
    if (status && victim.alive) {
      const applied = applyStatus(victim, status.id, status.duration, status.power);
      if (applied) {
        this.addLog(`The ${victim.name} is ${status.id}.`, 'good');
        this.emit({ type: 'status', target: victim, statusId: status.id, applied: true });
      }
    }
  }

  // ---------------------------------------------------------------- items

  pickUp(): ActionResult {
    if (this.pendingSpecialization) return CEREMONY;
    const here = this.groundAt(this.player.x, this.player.y);
    if (here.length === 0) return fail('Nothing here.');
    for (const entry of here) {
      this.player.inventory.push(entry.item);
      this.addLog(`Picked up ${entry.item.name}.`, 'loot');
      this.emit({ type: 'pickup', actor: this.player, item: entry.item });
    }
    this.ground = this.ground.filter((g) => !here.includes(g));
    this.endPlayerTurn();
    return OK;
  }

  dropItem(itemId: string): ActionResult {
    const index = this.player.inventory.findIndex((i) => i.id === itemId);
    if (index < 0) return fail('Not carrying that.');
    const [item] = this.player.inventory.splice(index, 1);
    this.ground.push({
      id: this.ids.next('ground'),
      item,
      x: this.player.x,
      y: this.player.y,
    });
    this.addLog(`Dropped ${item.name}.`, 'plain');
    this.emit({ type: 'drop', actor: this.player, item });
    return OK;
  }

  equipItem(itemId: string): ActionResult {
    const index = this.player.inventory.findIndex((i) => i.id === itemId);
    if (index < 0) return fail('Not carrying that.');
    const item = this.player.inventory[index];
    if (!item.slot) return fail('That cannot be equipped.');

    const previous = this.player.equipment[item.slot];
    this.player.inventory.splice(index, 1);
    this.player.equipment[item.slot] = item;
    if (previous) {
      this.player.inventory.push(previous);
      this.emit({ type: 'unequip', actor: this.player, item: previous });
    }
    this.addLog(`Equipped ${item.name}.`, 'good');
    this.emit({ type: 'equip', actor: this.player, item });
    this.clampVitals();
    this.showrunner.setCharisma(derive(this.player).attrs.cha);
    this.endPlayerTurn();
    return OK;
  }

  unequipSlot(slot: EquipSlot): ActionResult {
    const item = this.player.equipment[slot];
    if (!item) return fail('Nothing equipped there.');
    delete this.player.equipment[slot];
    this.player.inventory.push(item);
    this.addLog(`Removed ${item.name}.`, 'plain');
    this.emit({ type: 'unequip', actor: this.player, item });
    this.clampVitals();
    this.showrunner.setCharisma(derive(this.player).attrs.cha);
    this.endPlayerTurn();
    return OK;
  }

  useItem(itemId: string): ActionResult {
    if (this.pendingSpecialization) return CEREMONY;
    const index = this.player.inventory.findIndex((i) => i.id === itemId);
    if (index < 0) return fail('Not carrying that.');
    const item = this.player.inventory[index];

    if (item.kind === 'lootbox' && item.boxTier) {
      this.player.inventory.splice(index, 1);
      this.openLootBox(item.boxTier);
      this.endPlayerTurn();
      return OK;
    }

    if (item.kind !== 'consumable' || !item.effect) return fail('You cannot use that.');
    const effect = item.effect;

    switch (effect.type) {
      case 'heal': {
        const healed = healActor(this.player, effect.amount);
        this.addLog(`${item.name}: +${healed} health.`, 'good');
        this.emit({ type: 'heal', target: this.player, amount: healed });
        break;
      }
      case 'restoreMp': {
        const restored = restoreMp(this.player, effect.amount);
        this.addLog(`${item.name}: +${restored} mana.`, 'good');
        break;
      }
      case 'cure': {
        const cleared = cureHarmful(this.player);
        this.addLog(
          cleared > 0 ? `${item.name}: cleared ${cleared} condition(s).` : `${item.name}: nothing to clear.`,
          'good',
        );
        break;
      }
      case 'buff': {
        applyStatus(this.player, effect.status, effect.duration, effect.power);
        this.addLog(`${item.name}: ${effect.status}.`, 'good');
        break;
      }
      case 'damageAll': {
        let hits = 0;
        for (const monster of this.monsters) {
          if (!monster.alive) continue;
          if (chebyshev(monster.x, monster.y, this.player.x, this.player.y) > effect.radius) continue;
          const killed = applyDamage(monster, effect.amount);
          hits += 1;
          this.emit({
            type: 'attack',
            attacker: this.player,
            target: monster,
            damage: effect.amount,
            crit: false,
            killed,
          });
          if (killed) this.killActor(this.player, monster);
        }
        this.addLog(`${item.name}: ${hits} target(s) affected.`, 'good');
        break;
      }
      case 'teleport': {
        const spot = this.randomWalkableFarFrom(this.player.x, this.player.y);
        if (spot) {
          this.player.x = spot.x;
          this.player.y = spot.y;
          this.addLog(`${item.name}: the scene changes.`, 'good');
        } else {
          this.addLog(`${item.name}: nowhere to go.`, 'bad');
        }
        break;
      }
    }

    this.player.inventory.splice(index, 1);
    this.emit({ type: 'consume', actor: this.player, item });
    this.endPlayerTurn();
    return OK;
  }

  private randomWalkableFarFrom(x: number, y: number): Point | null {
    for (let attempt = 0; attempt < 200; attempt++) {
      const nx = this.rng.int(this.map.width);
      const ny = this.rng.int(this.map.height);
      if (!this.map.walkable(nx, ny)) continue;
      if (this.actorAt(nx, ny)) continue;
      if (chebyshev(nx, ny, x, y) < 10) continue;
      return { x: nx, y: ny };
    }
    return null;
  }

  /** Roll and award the contents of a box. Public so the UI can animate it. */
  openLootBox(tier: BoxTier): { items: Item[]; gold: number } {
    const contents = openBox(this.ids, this.rng, tier, this.depth, this.showrunner.luck);
    for (const item of contents.items) {
      this.player.inventory.push(item);
      this.addLog(`  ${item.name} (${item.rarity})`, 'loot');
      this.emit({ type: 'rarityFound', rarity: item.rarity, item });
    }
    if (contents.gold > 0) {
      this.player.gold += contents.gold;
      this.addLog(`  ${contents.gold} gold`, 'loot');
      this.emit({ type: 'gold', actor: this.player, amount: contents.gold });
    }
    this.emit({
      type: 'boxOpened',
      actor: this.player,
      tier,
      items: contents.items,
      gold: contents.gold,
    });
    return contents;
  }

  buy(itemId: string): ActionResult {
    if (!this.inSafeRoom) return fail('You are not in a safe room.');
    const index = this.shop.findIndex((i) => i.id === itemId);
    if (index < 0) return fail('Not for sale.');
    const item = this.shop[index];
    const cost = Math.round(item.value * 1.6);
    if (this.player.gold < cost) {
      this.speakBopca('broke', 'ambient');
      return fail(`Need ${cost} gold.`);
    }
    this.player.gold -= cost;
    this.shop.splice(index, 1);
    this.player.inventory.push(item);
    this.addLog(`Bought ${item.name} for ${cost} gold.`, 'loot');
    this.speakBopca('purchase', 'ambient');
    this.emit({ type: 'purchase', actor: this.player, item, cost });
    return OK;
  }

  sell(itemId: string): ActionResult {
    if (!this.inSafeRoom) return fail('You are not in a safe room.');
    const index = this.player.inventory.findIndex((i) => i.id === itemId);
    if (index < 0) return fail('Not carrying that.');
    const [item] = this.player.inventory.splice(index, 1);
    const value = Math.max(1, Math.round(item.value * 0.45));
    this.player.gold += value;
    this.addLog(`Sold ${item.name} for ${value} gold.`, 'loot');
    this.speakBopca('sale', 'ambient');
    this.emit({ type: 'gold', actor: this.player, amount: value });
    return OK;
  }

  spendAttributePoint(attr: Attribute): ActionResult {
    if ((this.player.unspentPoints ?? 0) <= 0) return fail('No points to spend.');
    this.player.attrs[attr] += 1;
    this.player.unspentPoints = (this.player.unspentPoints ?? 1) - 1;
    this.addLog(`${attr.toUpperCase()} increased to ${this.player.attrs[attr]}.`, 'good');
    this.clampVitals();
    this.showrunner.setCharisma(derive(this.player).attrs.cha);
    return OK;
  }

  // ---------------------------------------------------------------- descent

  descend(): ActionResult {
    if (this.pendingSpecialization) return CEREMONY;
    if (!this.onStairs) return fail('No stairs here.');
    const turnsTaken = this.theme.collapseTurns - this.collapseTimer;
    this.emit({ type: 'floorCleared', depth: this.depth, turnsTaken });
    if (this.warned) this.showrunner.stats.collapseWarningsSurvived += 1;

    // Clearing a floor is worth real XP on its own. Without this the collapse
    // timer and the XP curve pull in opposite directions: the game tells you to
    // keep moving, then punishes you on arrival for being under-levelled.
    const clearXp = Math.round(34 * Math.pow(this.depth, 1.4));
    const levels = gainXp(this.player, clearXp);
    this.addLog(`Floor cleared. +${clearXp} XP.`, 'achievement');
    if (levels.levelsGained > 0) {
      this.addLog(
        `LEVEL ${this.player.level}. ${this.player.unspentPoints} attribute point(s) available.`,
        'achievement',
      );
      this.emit({ type: 'levelUp', actor: this.player, level: this.player.level });
      for (const skillId of levels.newSkills) {
        const skill = getSkill(skillId);
        if (skill) {
          this.addLog(`New skill unlocked. ${skill.name}. ${skill.description}`, 'achievement', 'normal');
        }
      }
    }

    if (this.depth >= FINAL_DEPTH) {
      this.finish(true);
      return OK;
    }

    this.buildFloor(this.depth + 1);
    this.refreshFov();
    this.addLog('', 'plain');
    this.addLog(`— FLOOR ${this.depth}: ${this.theme.name.toUpperCase()} —`, 'system');
    this.addLog(this.theme.subtitle, 'plain');
    this.addLog(this.theme.intro, 'system', 'critical');
    this.emit({ type: 'descend', depth: this.depth });
    // Between floors the System files a dispatch about the rest of the season
    // — this crawl shares a broadcast with the Royal Court, never a floor.
    if (this.rng.chance(0.6)) {
      this.addLog(this.rng.pick(ELSEWHERE_LINES), 'system', 'normal');
    }
    this.checkMeta();
    this.maybeOfferSpecialization();
    return OK;
  }

  /**
   * The floor-three interruption. Offered once, and only once the player has
   * actually arrived — the System does not plan ahead, it reacts to footage.
   */
  private maybeOfferSpecialization(): void {
    if (this.player.specialization) return;
    if (this.depth < SPECIALIZATION_DEPTH) return;
    const options = specializationsFor(this.player.defId);
    if (options.length === 0) return;

    this.pendingSpecialization = options.map((o) => o.id);
    this.addLog('', 'plain');
    this.addLog('— PROVISIONAL CLASS REVIEW —', 'achievement');
    this.addLog(
      `${this.player.name}. You have survived long enough to be worth categorising. Production has prepared two designations. Choose one. This is permanent, and we will not be discussing it again.`,
      'system',
      'critical',
    );
    this.emit({ type: 'specializationOffered', options: this.pendingSpecialization });
  }

  /** Resolve the ceremony. Rejected unless the id is one of the offered pair. */
  chooseSpecialization(id: string): ActionResult {
    if (!this.pendingSpecialization) return fail('There is nothing to choose.');
    if (!this.pendingSpecialization.includes(id)) return fail('That was not on offer.');
    const spec = getSpecialization(id);
    if (!spec) return fail('Unknown designation.');

    for (const [attr, value] of Object.entries(spec.attrs)) {
      if (value) this.player.attrs[attr as Attribute] += value;
    }
    this.player.maxHp += spec.hpBonus;
    this.player.maxMp += spec.mpBonus;
    this.player.specialization = spec.id;
    if (!this.player.skills.includes(spec.skillId)) this.player.skills.push(spec.skillId);

    // The ceremony restores you. It is the one moment the show is generous.
    const stats = derive(this.player);
    this.player.hp = stats.maxHp;
    this.player.mp = stats.maxMp;
    this.showrunner.setCharisma(stats.attrs.cha);

    this.pendingSpecialization = null;
    this.addLog(`Designation confirmed: ${spec.name}.`, 'achievement', 'critical');
    const skill = getSkill(spec.skillId);
    if (skill) {
      this.addLog(`New skill unlocked. ${skill.name}. ${skill.description}`, 'achievement', 'normal');
    }
    this.showrunner.addViewers(60000, `your class reveal`);
    this.emit({ type: 'specializationChosen', id: spec.id, name: spec.name });
    this.checkMeta();
    return OK;
  }

  private finish(victory: boolean): void {
    this.over = true;
    this.victory = victory;
    if (victory) {
      this.addLog('', 'plain');
      this.addLog(
        'You clear the final floor. The broadcast does not cut away. For the first time, nobody is narrating.',
        'system',
        'critical',
      );
      this.addLog('RUN COMPLETE.', 'achievement');
    } else {
      this.addLog('', 'plain');
      this.addLog(
        'You are dead. The feed lingers a moment longer than it needs to.',
        'danger',
        'critical',
      );
    }
    this.emit({ type: 'gameOver', victory, depth: this.depth });
  }

  // ---------------------------------------------------------------- turns

  private endPlayerTurn(): void {
    this.player.energy -= 100;
    this.turnsIdle += 1;
    this.turn += 1;
    this.emit({ type: 'turn', turn: this.turn });

    // The collapse is measured in player turns, not scheduler ticks — the
    // floor gives you N moves, regardless of how fast you happen to be.
    this.tickCollapse();
    if (this.over) return;

    this.advance();
  }

  /** Run the world until the player can act again. */
  private advance(): void {
    let guard = 0;
    while (!this.over && this.player.energy < 100 && guard < 5000) {
      guard += 1;
      this.tick();
    }
    this.refreshFov();
    this.announceBosses();
    this.checkBossBanter();
    this.checkMeta();
  }

  /**
   * One scheduler tick: everyone gains energy proportional to speed, and every
   * actor at or above the threshold takes an action. Faster actors reach the
   * threshold more often, which is how haste and slow actually work.
   */
  private tick(): void {
    this.tickCount += 1;

    const playerSpeed = derive(this.player).speed;
    this.player.energy += playerSpeed / 10;

    for (const monster of this.monsters) {
      if (!monster.alive) continue;
      monster.energy += derive(monster).speed / 10;
    }

    // Player upkeep happens on the tick that grants them their turn.
    if (this.player.energy >= 100) {
      this.upkeep(this.player);
      if (!this.player.alive) {
        this.finish(false);
        return;
      }
      const fraction = this.player.hp / Math.max(1, derive(this.player).maxHp);
      this.showrunner.observeHealth(fraction);
      this.showrunner.maybeIdleBark(this.turnsIdle);
    }

    const playerField = dijkstraMap(this.map, [{ x: this.player.x, y: this.player.y }]);
    const occupied = (x: number, y: number): boolean => !!this.actorAt(x, y);

    for (const monster of this.monsters) {
      if (!monster.alive) continue;
      while (monster.energy >= 100) {
        monster.energy -= 100;
        this.upkeep(monster);
        if (!monster.alive) break;
        this.takeMonsterTurn(monster, playerField, occupied);
        if (this.over) return;
      }
    }

    // Sweep the dead so lists stay small over a long run.
    if (this.tickCount % 20 === 0) {
      this.monsters = this.monsters.filter((m) => m.alive);
    }
  }

  /** First sight of a boss gets its own beat, with the monster's own taunt. */
  private announceBosses(): void {
    for (const monster of this.monsters) {
      if (!monster.alive || !monster.boss) continue;
      if (this.announcedBosses.has(monster.id)) continue;
      if (!this.map.isVisible(monster.x, monster.y)) continue;
      this.announcedBosses.add(monster.id);

      const def = getMonster(monster.defId);
      this.addLog('', 'plain');
      const tier = def?.bossTier ? ` — ${def.bossTier.toUpperCase()}` : '';
      this.addLog(`${monster.name.toUpperCase()}${tier}`, 'danger', 'critical');
      const taunt = def?.taunt?.[0];
      if (taunt) this.addLog(taunt, 'danger', false);
      // The boss gets its own voice: a first-person line in its own register,
      // where the System's taunt above is just stage direction.
      const dialogue = BOSS_DIALOGUE[monster.defId];
      if (dialogue) {
        this.addLog(this.rng.pick(dialogue.sighted), 'danger', 'normal', monster.defId);
      }
      this.emit({ type: 'bossSighted', boss: monster });
    }
  }

  private upkeep(actor: Actor): void {
    const { delta, expired } = tickStatuses(actor);
    if (delta !== 0) {
      if (delta < 0) {
        const killed = applyDamage(actor, -delta);
        this.emit({ type: 'damage', target: actor, amount: -delta, source: 'status' });
        if (actor.kind === 'player') {
          this.addLog(`You take ${-delta} damage from your conditions.`, 'bad');
        }
        if (killed) {
          this.emit({ type: 'death', victim: actor });
          if (actor.kind === 'monster') {
            this.addLog(`The ${actor.name} succumbs.`, 'good');
            this.rewardKill(actor);
          }
        }
      } else {
        const healed = healActor(actor, delta);
        if (healed > 0 && actor.kind === 'player') {
          this.emit({ type: 'heal', target: actor, amount: healed });
        }
      }
    }
    if (actor.kind === 'player') {
      for (const id of expired) this.addLog(`${id} wears off.`, 'plain');
      for (const key of Object.keys(actor.cooldowns)) {
        if (actor.cooldowns[key] > 0) actor.cooldowns[key] -= 1;
      }
      // Slow passive regeneration so downtime is not purely dead turns.
      if (this.turn % 4 === 0) {
        restoreMp(actor, 1 + Math.floor(derive(actor).attrs.wis / 4));
        healActor(actor, 1);
      }
    }
  }

  private takeMonsterTurn(
    monster: Actor,
    playerField: Float64Array,
    occupied: (x: number, y: number) => boolean,
  ): void {
    const action = decide(monster, {
      map: this.map,
      rng: this.rng,
      player: this.player,
      playerField,
      occupied,
    });

    switch (action.type) {
      case 'wait':
        break;
      case 'move':
        if (!this.actorAt(action.x, action.y)) {
          monster.x = action.x;
          monster.y = action.y;
        }
        break;
      case 'attack': {
        const result = resolveAttack(this.rng, monster, this.player);
        const seen = this.map.isVisible(monster.x, monster.y);
        if (!result.hit) {
          if (seen) this.addLog(`The ${monster.name} misses you.`, 'plain');
          this.emit({ type: 'miss', attacker: monster, target: this.player });
        } else {
          this.addLog(
            result.crit
              ? `The ${monster.name} lands a critical hit for ${result.damage}!`
              : `The ${monster.name} hits you for ${result.damage}.`,
            result.crit ? 'danger' : 'bad',
          );
          this.emit({
            type: 'attack',
            attacker: monster,
            target: this.player,
            damage: result.damage,
            crit: result.crit,
            killed: result.killed,
          });
          if (result.statusApplied) {
            this.addLog(`You are ${result.statusApplied}.`, 'bad');
          }
          if (result.killed) {
            this.emit({ type: 'kill', killer: monster, victim: this.player });
            this.finish(false);
          }
        }
        break;
      }
    }
  }

  private tickCollapse(): void {
    if (this.collapseTimer > 0) {
      this.collapseTimer -= 1;
      if (this.collapseTimer === COLLAPSE_WARNING && !this.warned) {
        this.warned = true;
        this.addLog(
          `Floor integrity warning. ${COLLAPSE_WARNING} turns until this floor stops existing.`,
          'danger',
          'critical',
        );
        this.emit({ type: 'collapseWarning', turnsLeft: COLLAPSE_WARNING });
      }
      return;
    }

    if (!this.collapsing) {
      this.collapsing = true;
      this.collapseElapsed = 0;
      this.addLog('The floor is coming down. Find the stairs.', 'danger', 'critical');
      this.emit({ type: 'collapse' });
    }

    // Escalating damage rather than instant death: still survivable if the
    // stairs are close, lethal if you dawdled. The first collapsing turn hurts.
    const beat = this.collapseElapsed % 3 === 0;
    this.collapseElapsed += 1;
    if (beat) {
      const damage = 6 + Math.floor(this.depth * 2);
      const killed = applyDamage(this.player, damage);
      this.addLog(`The collapse tears at you for ${damage}.`, 'danger');
      this.emit({ type: 'damage', target: this.player, amount: damage, source: 'collapse' });
      if (killed) this.finish(false);
    }
  }

  // ---------------------------------------------------------------- kills

  /**
   * A boss dropping below half health gets one mid-fight line. Called after
   * anything that damages monsters; cheap enough to run unconditionally.
   */
  private checkBossBanter(): void {
    for (const monster of this.monsters) {
      if (!monster.alive || !monster.boss) continue;
      if (this.bloodiedBosses.has(monster.id)) continue;
      if (monster.hp > monster.maxHp / 2) continue;
      this.bloodiedBosses.add(monster.id);
      const dialogue = BOSS_DIALOGUE[monster.defId];
      if (dialogue) {
        this.addLog(this.rng.pick(dialogue.bloodied), 'danger', 'normal', monster.defId);
      }
    }
  }

  private killActor(killer: Actor, victim: Actor): void {
    victim.alive = false;
    victim.hp = 0;
    if (victim.boss) {
      const dialogue = BOSS_DIALOGUE[victim.defId];
      // Last words interrupt: a boss death is the biggest beat a floor has.
      if (dialogue) {
        this.addLog(this.rng.pick(dialogue.death), 'danger', 'critical', victim.defId);
      }
      // The after-show notices a boss kill every time.
      this.addLog(this.rng.pick(ODETTE_LINES), 'sponsor', 'normal', 'odette');
    }
    this.addLog(`The ${victim.name} dies.`, 'good');
    this.emit({ type: 'kill', killer, victim });
    this.emit({ type: 'death', victim });
    this.rewardKill(victim);
  }

  private rewardKill(victim: Actor): void {
    const def = getMonster(victim.defId);
    if (!def) return;

    const levelResult = gainXp(this.player, def.xp);
    const gold = this.rng.range(def.gold[0], def.gold[1]);
    if (gold > 0) {
      this.player.gold += gold;
      this.emit({ type: 'gold', actor: this.player, amount: gold });
    }

    if (def.drop && this.rng.chance(def.drop.chance) && def.drop.boxTier) {
      this.ground.push({
        id: this.ids.next('ground'),
        item: makeLootBox(this.ids, def.drop.boxTier, victim.boss ? 'boss' : 'adventurer'),
        x: victim.x,
        y: victim.y,
      });
      this.addLog(`The ${victim.name} drops a ${def.drop.boxTier} box.`, 'loot');
    }

    if (levelResult.levelsGained > 0) {
      this.addLog(
        `LEVEL ${this.player.level}. Health and mana restored. ${this.player.unspentPoints} attribute point(s) available.`,
        'achievement',
      );
      this.emit({ type: 'levelUp', actor: this.player, level: this.player.level });
      for (const skillId of levelResult.newSkills) {
        const skill = getSkill(skillId);
        if (skill) {
          this.addLog(`New skill unlocked. ${skill.name}. ${skill.description}`, 'achievement', 'normal');
        }
      }
    }
  }

  // ---------------------------------------------------------------- meta

  /** Achievements and sponsors, checked after anything that could trigger them. */
  private checkMeta(): void {
    for (const unlocked of this.showrunner.checkAchievements()) {
      this.addLog(
        `Achievement unlocked. ${unlocked.name}. ${unlocked.description}`,
        'achievement',
        'normal',
      );
      this.emit({
        type: 'achievement',
        id: unlocked.id,
        name: unlocked.name,
        description: unlocked.description,
      });
    }
    const sponsor = this.showrunner.checkSponsors();
    if (sponsor) {
      this.addLog(`SPONSOR: ${sponsor.name}`, 'sponsor');
      this.addLog(sponsor.offer, 'sponsor', 'normal', 'zev');
      this.emit({ type: 'sponsor', id: sponsor.id, name: sponsor.name, offer: sponsor.offer });
    }
  }

  private grantReward(reward: {
    gold?: number;
    box?: string;
    maxHp?: number;
    maxMp?: number;
  }): void {
    if (reward.gold) {
      this.player.gold += reward.gold;
      this.addLog(`  +${reward.gold} gold`, 'loot');
    }
    if (reward.maxHp) {
      this.player.maxHp += reward.maxHp;
      this.player.hp += reward.maxHp;
      this.addLog(`  +${reward.maxHp} max health`, 'loot');
    }
    if (reward.maxMp) {
      this.player.maxMp += reward.maxMp;
      this.player.mp += reward.maxMp;
      this.addLog(`  +${reward.maxMp} max mana`, 'loot');
    }
    if (reward.box) {
      // Achievement payouts arrive as Fan Boxes — gifts from the audience.
      const box = makeLootBox(this.ids, reward.box as BoxTier, 'fan');
      this.player.inventory.push(box);
      this.addLog(`  +${box.name}`, 'loot');
    }
  }

  private clampVitals(): void {
    const stats = derive(this.player);
    this.player.hp = Math.min(this.player.hp, stats.maxHp);
    this.player.mp = Math.min(this.player.mp, stats.maxMp);
  }

  private speakBopca(situation: BopcaSituation, narrate: Narration): void {
    this.addLog(this.rng.pick(BOPCA_LINES[situation]), 'plain', narrate, 'bopca');
  }

  refreshFov(): void {
    const radius = derive(this.player).sightRadius;
    computeFov(this.map, this.player.x, this.player.y, radius);
  }

}
