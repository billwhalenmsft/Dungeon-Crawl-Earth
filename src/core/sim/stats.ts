import { ATTRIBUTES, type Actor, type Attribute, type Attributes, type ItemMods } from '../types';

export interface DerivedStats {
  attack: number;
  defense: number;
  maxHp: number;
  maxMp: number;
  speed: number;
  crit: number;
  dodge: number;
  attrs: Attributes;
  sightRadius: number;
}

/** Sum the mods of every equipped item. */
function equipmentMods(actor: Actor): ItemMods {
  const total: Required<Omit<ItemMods, 'attrs'>> & { attrs: Partial<Attributes> } = {
    attack: 0,
    defense: 0,
    maxHp: 0,
    maxMp: 0,
    speed: 0,
    crit: 0,
    dodge: 0,
    attrs: {},
  };
  for (const item of Object.values(actor.equipment)) {
    if (!item?.mods) continue;
    total.attack += item.mods.attack ?? 0;
    total.defense += item.mods.defense ?? 0;
    total.maxHp += item.mods.maxHp ?? 0;
    total.maxMp += item.mods.maxMp ?? 0;
    total.speed += item.mods.speed ?? 0;
    total.crit += item.mods.crit ?? 0;
    total.dodge += item.mods.dodge ?? 0;
    for (const attr of ATTRIBUTES) {
      const bonus = item.mods.attrs?.[attr];
      if (bonus) total.attrs[attr] = (total.attrs[attr] ?? 0) + bonus;
    }
  }
  return total;
}

/**
 * Single source of truth for effective stats. Nothing else may read raw
 * `baseAttack` for a calculation — equipment and statuses are folded in here so
 * a new status or item type only has to be handled once.
 */
export function derive(actor: Actor): DerivedStats {
  const eq = equipmentMods(actor);

  const attrs = { ...actor.attrs };
  for (const attr of ATTRIBUTES) {
    attrs[attr] += eq.attrs?.[attr] ?? 0;
  }

  let attack = actor.baseAttack + (eq.attack ?? 0) + Math.floor(attrs.str * 1.2);
  let defense = actor.baseDefense + (eq.defense ?? 0) + Math.floor(attrs.con * 0.6);
  let speed = actor.baseSpeed + (eq.speed ?? 0) + Math.floor(attrs.dex * 1.5);
  let crit = 0.05 + (eq.crit ?? 0) + attrs.dex * 0.004 + attrs.cha * 0.002;
  let dodge = 0.02 + (eq.dodge ?? 0) + attrs.dex * 0.006;

  const maxHp = actor.maxHp + (eq.maxHp ?? 0);
  const maxMp = actor.maxMp + (eq.maxMp ?? 0);

  for (const status of actor.statuses) {
    switch (status.id) {
      case 'hasted':
        speed += 60;
        break;
      case 'slowed':
        speed -= 45;
        break;
      case 'enraged':
        attack = Math.floor(attack * 1.35);
        defense = Math.floor(defense * 0.7);
        break;
      case 'blinded':
        // Blinded actors flail: they can still swing, just badly. Kept above a
        // hard disable so blind-stacking is strong rather than an auto-win.
        attack = Math.floor(attack * 0.62);
        dodge *= 0.45;
        break;
      case 'shielded':
        defense += status.power;
        break;
      default:
        break;
    }
  }

  const sightRadius = 7 + Math.floor(attrs.wis / 4);

  return {
    attack: Math.max(1, attack),
    defense: Math.max(0, defense),
    maxHp: Math.max(1, maxHp),
    maxMp: Math.max(0, maxMp),
    speed: Math.max(20, speed),
    crit: Math.min(0.75, Math.max(0, crit)),
    dodge: Math.min(0.6, Math.max(0, dodge)),
    attrs,
    sightRadius: Math.min(14, sightRadius),
  };
}

/** XP required to advance from `level` to `level + 1`. */
export function xpForLevel(level: number): number {
  return Math.floor(38 * Math.pow(level, 1.45));
}

export function attributeCost(current: number): number {
  return Math.max(1, Math.floor(current / 5));
}

export function attrLabel(attr: Attribute): string {
  return attr.toUpperCase();
}
