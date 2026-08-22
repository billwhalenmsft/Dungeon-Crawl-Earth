import { getClass } from '../data/classes';
import type { MonsterDef } from '../types';
import type { IdGen } from '../ids';
import type { RNG } from '../rng';
import { makeItemById } from './loot';
import { derive, xpForLevel } from './stats';
import type { Actor } from '../types';

export function createPlayer(
  ids: IdGen,
  rng: RNG,
  classId: string,
  name: string,
  x: number,
  y: number,
): Actor {
  const cls = getClass(classId);
  const actor: Actor = {
    id: ids.next('actor'),
    kind: 'player',
    defId: cls.id,
    name,
    glyph: '@',
    color: '#f4e7c3',
    faction: 'crawler',
    x,
    y,
    hp: 1,
    maxHp: 52 + cls.hpPerLevel,
    mp: 1,
    maxMp: 20 + cls.mpPerLevel,
    level: 1,
    xp: 0,
    attrs: { ...cls.attrs },
    baseAttack: 3,
    baseDefense: 1,
    baseSpeed: 100,
    attackRange: 1,
    energy: 0,
    statuses: [],
    equipment: {},
    inventory: [],
    cooldowns: {},
    skills: [...cls.startingSkills],
    gold: 25,
    alive: true,
    unspentPoints: 0,
  };

  for (const defId of cls.startingItems) {
    const item = makeItemById(ids, rng, defId);
    if (!item) continue;
    if (item.slot && !actor.equipment[item.slot]) actor.equipment[item.slot] = item;
    else actor.inventory.push(item);
  }

  const stats = derive(actor);
  actor.hp = stats.maxHp;
  actor.mp = stats.maxMp;
  return actor;
}

export function createMonster(
  ids: IdGen,
  def: MonsterDef,
  depth: number,
  x: number,
  y: number,
): Actor {
  // Monsters scale within their depth band so a floor-1 rat on floor 3 is not
  // free XP, without needing a separate entry per floor.
  const overDepth = Math.max(0, depth - def.minDepth);
  const scale = 1 + overDepth * 0.20;
  const maxHp = Math.round(def.hp * scale);

  return {
    id: ids.next('actor'),
    kind: 'monster',
    defId: def.id,
    name: def.name,
    glyph: def.glyph,
    color: def.color,
    faction: 'dungeon',
    x,
    y,
    hp: maxHp,
    maxHp,
    mp: 0,
    maxMp: 0,
    level: depth,
    xp: 0,
    attrs: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    baseAttack: Math.round(def.attack * scale),
    baseDefense: Math.round(def.defense * scale),
    baseSpeed: def.speed,
    attackRange: def.attackRange,
    energy: 0,
    statuses: [],
    equipment: {},
    inventory: [],
    cooldowns: {},
    skills: [],
    gold: 0,
    alive: true,
    ai: { state: 'idle', turnsSinceSeen: 0 },
    boss: def.boss,
    onHit: def.onHit,
    fleeAt: def.fleeAt,
    drop: def.drop,
  };
}

export interface LevelUpResult {
  levelsGained: number;
  newSkills: string[];
}

/** Award XP and resolve any level-ups it triggers. */
export function gainXp(actor: Actor, amount: number): LevelUpResult {
  const result: LevelUpResult = { levelsGained: 0, newSkills: [] };
  if (actor.kind !== 'player') return result;

  actor.xp += amount;
  const cls = getClass(actor.defId);

  while (actor.xp >= xpForLevel(actor.level)) {
    actor.xp -= xpForLevel(actor.level);
    actor.level += 1;
    result.levelsGained += 1;

    actor.maxHp += cls.hpPerLevel;
    actor.maxMp += cls.mpPerLevel;
    actor.baseAttack += 1;
    if (actor.level % 2 === 0) actor.baseDefense += 1;
    actor.unspentPoints = (actor.unspentPoints ?? 0) + 2;

    for (const unlock of cls.skillProgression) {
      if (unlock.level === actor.level && !actor.skills.includes(unlock.skillId)) {
        actor.skills.push(unlock.skillId);
        result.newSkills.push(unlock.skillId);
      }
    }

    // Levelling fully restores you. It is the only reliable heal in the game,
    // which makes pushing for a level a real tactical option mid-fight.
    const stats = derive(actor);
    actor.hp = stats.maxHp;
    actor.mp = stats.maxMp;
  }

  return result;
}

export function xpProgress(actor: Actor): { current: number; needed: number; pct: number } {
  const needed = xpForLevel(actor.level);
  return { current: actor.xp, needed, pct: Math.min(1, actor.xp / needed) };
}
