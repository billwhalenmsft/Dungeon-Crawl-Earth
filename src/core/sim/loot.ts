import { AFFIXES, ITEM_DEFS, getItemDef, type ItemDef } from '../data/items';
import type { IdGen } from '../ids';
import type { RNG } from '../rng';
import {
  RARITY_ORDER,
  type BoxTier,
  type Item,
  type ItemMods,
  type Rarity,
  type Attributes,
} from '../types';

/** Relative weight of each rarity, per box tier. Index matches RARITY_ORDER. */
const BOX_RARITY_WEIGHTS: Record<BoxTier, number[]> = {
  //          common uncommon rare  epic  legendary celestial
  bronze: [70, 26, 4, 0, 0, 0],
  silver: [30, 48, 19, 3, 0, 0],
  gold: [6, 32, 43, 17, 2, 0],
  platinum: [0, 12, 38, 39, 10, 1],
  celestial: [0, 0, 18, 42, 32, 8],
};

const BOX_ITEM_COUNT: Record<BoxTier, [number, number]> = {
  bronze: [1, 2],
  silver: [1, 3],
  gold: [2, 3],
  platinum: [2, 4],
  celestial: [3, 5],
};

const BOX_GOLD: Record<BoxTier, [number, number]> = {
  bronze: [10, 40],
  silver: [40, 120],
  gold: [120, 320],
  platinum: [320, 800],
  celestial: [800, 2000],
};

/** Multiplier applied to an item's numeric mods per rarity step above its base. */
const RARITY_SCALE: Record<Rarity, number> = {
  common: 1,
  uncommon: 1.35,
  rare: 1.8,
  epic: 2.45,
  legendary: 3.4,
  celestial: 4.8,
};

export function rarityIndex(rarity: Rarity): number {
  return RARITY_ORDER.indexOf(rarity);
}

export function rollRarity(rng: RNG, tier: BoxTier, luck = 0): Rarity {
  const weights = BOX_RARITY_WEIGHTS[tier].slice();
  // Luck (from charisma / viewers) shifts weight from the bottom of the table
  // to the top without ever guaranteeing anything.
  if (luck > 0) {
    const shift = Math.min(weights[0], weights[0] * luck);
    weights[0] -= shift;
    weights[Math.min(weights.length - 1, 3)] += shift * 0.6;
    weights[Math.min(weights.length - 1, 2)] += shift * 0.4;
  }
  let total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 'common';
  let roll = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return RARITY_ORDER[i];
  }
  return 'common';
}

function scaleMods(mods: ItemMods, factor: number): ItemMods {
  const out: ItemMods = {};
  if (mods.attack) out.attack = Math.round(mods.attack * factor);
  if (mods.defense) out.defense = Math.round(mods.defense * factor);
  if (mods.maxHp) out.maxHp = Math.round(mods.maxHp * factor);
  if (mods.maxMp) out.maxMp = Math.round(mods.maxMp * factor);
  if (mods.speed) out.speed = Math.round(mods.speed * factor);
  // Percentage stats scale sublinearly or they run away at high rarity.
  if (mods.crit) out.crit = Math.round(mods.crit * (1 + (factor - 1) * 0.5) * 1000) / 1000;
  if (mods.dodge) out.dodge = Math.round(mods.dodge * (1 + (factor - 1) * 0.5) * 1000) / 1000;
  if (mods.attrs) {
    const attrs: Partial<Attributes> = {};
    for (const [key, value] of Object.entries(mods.attrs)) {
      if (value) attrs[key as keyof Attributes] = Math.round(value * factor);
    }
    out.attrs = attrs;
  }
  return out;
}

function mergeMods(a: ItemMods, b: ItemMods): ItemMods {
  const out: ItemMods = { ...a };
  out.attack = (a.attack ?? 0) + (b.attack ?? 0) || undefined;
  out.defense = (a.defense ?? 0) + (b.defense ?? 0) || undefined;
  out.maxHp = (a.maxHp ?? 0) + (b.maxHp ?? 0) || undefined;
  out.maxMp = (a.maxMp ?? 0) + (b.maxMp ?? 0) || undefined;
  out.speed = (a.speed ?? 0) + (b.speed ?? 0) || undefined;
  out.crit = Math.round(((a.crit ?? 0) + (b.crit ?? 0)) * 1000) / 1000 || undefined;
  out.dodge = Math.round(((a.dodge ?? 0) + (b.dodge ?? 0)) * 1000) / 1000 || undefined;
  const attrs: Partial<Attributes> = { ...(a.attrs ?? {}) };
  for (const [key, value] of Object.entries(b.attrs ?? {})) {
    if (!value) continue;
    const k = key as keyof Attributes;
    attrs[k] = (attrs[k] ?? 0) + value;
  }
  if (Object.keys(attrs).length > 0) out.attrs = attrs;
  return out;
}

/** Build a concrete Item from a definition at a given rarity. */
export function makeItem(
  ids: IdGen,
  rng: RNG,
  def: ItemDef,
  rarity: Rarity = def.baseRarity,
): Item {
  const steps = Math.max(0, rarityIndex(rarity) - rarityIndex(def.baseRarity));
  const factor = steps === 0 ? 1 : RARITY_SCALE[rarity] / RARITY_SCALE[def.baseRarity];

  let mods = def.mods ? scaleMods(def.mods, factor) : undefined;
  let name = def.name;
  let affixId: string | undefined;

  // Consumables scale their payload instead of rolling affixes.
  if (def.kind === 'consumable' && def.effect) {
    const effect = { ...def.effect } as NonNullable<Item['effect']>;
    if ('amount' in effect && typeof effect.amount === 'number') {
      effect.amount = Math.round(effect.amount * factor);
    }
    return {
      id: ids.next('item'),
      defId: def.id,
      name,
      kind: def.kind,
      rarity,
      glyph: def.glyph,
      effect,
      value: Math.round(def.value * factor),
      flavor: def.flavor,
    };
  }

  if (steps > 0 && mods) {
    const eligible = AFFIXES.filter((a) => rarityIndex(a.minRarity) <= rarityIndex(rarity));
    if (eligible.length > 0 && rng.chance(Math.min(0.85, 0.3 + steps * 0.2))) {
      const affix = rng.pick(eligible);
      affixId = affix.id;
      mods = mergeMods(mods, scaleMods(affix.mods, factor));
      if (affix.multiplier) mods = scaleMods(mods, affix.multiplier);
      name = affix.position === 'prefix' ? `${affix.name} ${name}` : `${name} ${affix.name}`;
    }
  }

  return {
    id: ids.next('item'),
    defId: def.id,
    name,
    kind: def.kind,
    rarity,
    glyph: def.glyph,
    slot: def.slot,
    mods,
    value: Math.round(def.value * factor),
    flavor: def.flavor,
    affix: affixId,
  };
}

export function makeItemById(ids: IdGen, rng: RNG, defId: string, rarity?: Rarity): Item | null {
  const def = getItemDef(defId);
  if (!def) return null;
  return makeItem(ids, rng, def, rarity ?? def.baseRarity);
}

/**
 * Box types follow the books: Adventurer Boxes are found on the floor, Boss
 * Boxes drop from bosses, Fan Boxes arrive with achievements, and Benefactor
 * Boxes come from sponsors. The type is flavour on the name; the tier drives
 * the loot table.
 */
export type BoxKind = 'adventurer' | 'boss' | 'fan' | 'benefactor';

export function makeLootBox(ids: IdGen, tier: BoxTier, kind: BoxKind = 'adventurer'): Item {
  const tierNames: Record<BoxTier, string> = {
    bronze: 'Bronze',
    silver: 'Silver',
    gold: 'Gold',
    platinum: 'Platinum',
    celestial: 'Celestial',
  };
  const kindNames: Record<BoxKind, string> = {
    adventurer: 'Adventurer Box',
    boss: 'Boss Box',
    fan: 'Fan Box',
    benefactor: 'Benefactor Box',
  };
  const values: Record<BoxTier, number> = {
    bronze: 40,
    silver: 130,
    gold: 350,
    platinum: 900,
    celestial: 2400,
  };
  return {
    id: ids.next('item'),
    defId: `box_${tier}`,
    name: `${tierNames[tier]} ${kindNames[kind]}`,
    kind: 'lootbox',
    rarity: tier === 'celestial' ? 'celestial' : tier === 'platinum' ? 'legendary' : 'uncommon',
    glyph: '□',
    boxTier: tier,
    value: values[tier],
    flavor: 'Sealed. Sponsored. Statistically disappointing.',
  };
}

export interface BoxContents {
  items: Item[];
  gold: number;
}

/** Roll the contents of a loot box. `luck` is 0..1-ish, from charisma/viewers. */
export function openBox(
  ids: IdGen,
  rng: RNG,
  tier: BoxTier,
  depth: number,
  luck = 0,
): BoxContents {
  const [minCount, maxCount] = BOX_ITEM_COUNT[tier];
  const count = rng.range(minCount, maxCount);
  const items: Item[] = [];

  for (let i = 0; i < count; i++) {
    const rarity = rollRarity(rng, tier, luck);
    // Only offer items whose depth band we have reached, so floor 1 boxes do
    // not hand out floor 8 gear.
    const pool = ITEM_DEFS.filter(
      (d) => (d.minDepth ?? 1) <= depth + 1 && rarityIndex(d.baseRarity) <= rarityIndex(rarity),
    );
    const usable = pool.length > 0 ? pool : ITEM_DEFS.filter((d) => (d.minDepth ?? 1) <= depth + 1);
    if (usable.length === 0) continue;
    const def = rng.weighted(usable, (d) => d.weight ?? 5);
    items.push(makeItem(ids, rng, def, rarity));
  }

  const [minGold, maxGold] = BOX_GOLD[tier];
  return { items, gold: rng.range(minGold, maxGold) };
}

/** Ground loot dropped by a dead monster or scattered during floor gen. */
export function rollFloorItem(ids: IdGen, rng: RNG, depth: number): Item {
  const pool = ITEM_DEFS.filter((d) => (d.minDepth ?? 1) <= depth);
  const def = rng.weighted(pool.length > 0 ? pool : ITEM_DEFS, (d) => d.weight ?? 5);
  const bonus = rng.chance(0.2 + depth * 0.02) ? 1 : 0;
  const rarity = RARITY_ORDER[Math.min(RARITY_ORDER.length - 1, rarityIndex(def.baseRarity) + bonus)];
  return makeItem(ids, rng, def, rarity);
}

/** Stock for a safe-room vendor: always useful, priced above box value. */
export function rollShopStock(ids: IdGen, rng: RNG, depth: number, count: number): Item[] {
  const stock: Item[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      const kit = getItemDef(depth >= 3 ? 'trauma_kit' : 'stim_patch');
      if (kit) stock.push(makeItem(ids, rng, kit));
      continue;
    }
    if (i === 1) {
      const flask = getItemDef('signal_flask');
      if (flask) stock.push(makeItem(ids, rng, flask));
      continue;
    }
    if (i === 2) {
      stock.push(makeLootBox(ids, depth >= 6 ? 'gold' : depth >= 3 ? 'silver' : 'bronze'));
      continue;
    }
    stock.push(rollFloorItem(ids, rng, depth + 1));
  }
  return stock;
}
