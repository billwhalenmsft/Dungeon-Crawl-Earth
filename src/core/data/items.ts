import type { Item, ItemMods, Rarity } from '../types';

export interface ItemDef {
  id: string;
  name: string;
  kind: Item['kind'];
  slot?: Item['slot'];
  glyph: string;
  baseRarity: Rarity;
  mods?: ItemMods;
  effect?: Item['effect'];
  value: number;
  flavor?: string;
  /** Depth band where this can roll out of a loot box. */
  minDepth?: number;
  weight?: number;
}

export const ITEM_DEFS: ItemDef[] = [
  // --- Weapons ---
  { id: 'pipe_wrench', name: 'Pipe Wrench', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'common', mods: { attack: 5 }, value: 20, weight: 10, minDepth: 1, flavor: 'Heavy at the wrong end, which is the right end.' },
  { id: 'bone_shiv', name: 'Bone Shiv', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'common', mods: { attack: 4, crit: 0.06 }, value: 22, weight: 10, minDepth: 1 },
  { id: 'antenna_rod', name: 'Antenna Rod', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'common', mods: { attack: 3, maxMp: 12 }, value: 24, weight: 10, minDepth: 1 },
  { id: 'mic_stand', name: 'Mic Stand', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'common', mods: { attack: 4, attrs: { cha: 2 } }, value: 25, weight: 10, minDepth: 1 },
  { id: 'fire_axe', name: 'Fire Axe', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'uncommon', mods: { attack: 10, crit: 0.05 }, value: 70, weight: 8, minDepth: 2 },
  { id: 'rebar_spear', name: 'Rebar Spear', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'uncommon', mods: { attack: 9, dodge: 0.04 }, value: 68, weight: 8, minDepth: 2 },
  { id: 'server_blade', name: 'Server Blade', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'rare', mods: { attack: 16, maxMp: 20, attrs: { int: 3 } }, value: 190, weight: 6, minDepth: 4, flavor: 'Still warm. Still computing something.' },
  { id: 'toll_hammer', name: 'Toll Hammer', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'rare', mods: { attack: 20, speed: -8 }, value: 200, weight: 6, minDepth: 5 },
  { id: 'boom_mic', name: 'Boom Mic', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'epic', mods: { attack: 26, crit: 0.12, attrs: { cha: 4 } }, value: 480, weight: 4, minDepth: 6, flavor: 'Picks up every sound you make while using it. That is the point.' },
  { id: 'curator_scalpel', name: "Curator's Scalpel", kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'epic', mods: { attack: 24, crit: 0.2, speed: 10 }, value: 520, weight: 4, minDepth: 7 },
  { id: 'final_cut', name: 'Final Cut', kind: 'weapon', slot: 'weapon', glyph: '/', baseRarity: 'legendary', mods: { attack: 38, crit: 0.18, speed: 12, attrs: { str: 4, dex: 4 } }, value: 1400, weight: 2, minDepth: 8, flavor: 'The edit is not a metaphor.' },

  // --- Armour ---
  { id: 'work_jacket', name: 'Work Jacket', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'common', mods: { defense: 4, maxHp: 8 }, value: 20, weight: 10, minDepth: 1 },
  { id: 'padded_vest', name: 'Padded Vest', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'common', mods: { defense: 3, maxMp: 10 }, value: 22, weight: 10, minDepth: 1 },
  { id: 'hide_wrap', name: 'Hide Wrap', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'common', mods: { defense: 3, dodge: 0.05 }, value: 22, weight: 10, minDepth: 1 },
  { id: 'stage_coat', name: 'Stage Coat', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'common', mods: { defense: 3, attrs: { cha: 2 } }, value: 24, weight: 10, minDepth: 1 },
  { id: 'riot_plate', name: 'Riot Plate', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'uncommon', mods: { defense: 9, maxHp: 20, speed: -5 }, value: 80, weight: 8, minDepth: 3 },
  { id: 'rack_weave', name: 'Rack Weave', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'rare', mods: { defense: 14, maxMp: 30 }, value: 210, weight: 6, minDepth: 5 },
  { id: 'exhibit_case', name: 'Exhibit Casing', kind: 'armor', slot: 'body', glyph: '[', baseRarity: 'epic', mods: { defense: 22, maxHp: 45 }, value: 540, weight: 4, minDepth: 7 },

  { id: 'hard_hat', name: 'Hard Hat', kind: 'armor', slot: 'head', glyph: '^', baseRarity: 'common', mods: { defense: 2, maxHp: 6 }, value: 15, weight: 10, minDepth: 1 },
  { id: 'headset', name: 'Production Headset', kind: 'armor', slot: 'head', glyph: '^', baseRarity: 'uncommon', mods: { defense: 3, maxMp: 15, attrs: { wis: 2 } }, value: 75, weight: 8, minDepth: 3 },
  { id: 'crown_static', name: 'Crown of Static', kind: 'armor', slot: 'head', glyph: '^', baseRarity: 'epic', mods: { defense: 8, maxMp: 40, attrs: { int: 5 } }, value: 500, weight: 4, minDepth: 6 },

  { id: 'work_boots', name: 'Work Boots', kind: 'armor', slot: 'feet', glyph: ']', baseRarity: 'common', mods: { defense: 2, speed: 4 }, value: 18, weight: 10, minDepth: 1 },
  { id: 'runner_soles', name: 'Runner Soles', kind: 'armor', slot: 'feet', glyph: ']', baseRarity: 'uncommon', mods: { defense: 2, speed: 14, dodge: 0.05 }, value: 85, weight: 8, minDepth: 3 },
  { id: 'gridlock_treads', name: 'Gridlock Treads', kind: 'armor', slot: 'feet', glyph: ']', baseRarity: 'rare', mods: { defense: 6, speed: 20 }, value: 230, weight: 6, minDepth: 5 },

  { id: 'riot_shield', name: 'Riot Shield', kind: 'armor', slot: 'offhand', glyph: ')', baseRarity: 'uncommon', mods: { defense: 8, speed: -4 }, value: 70, weight: 8, minDepth: 2 },
  { id: 'signal_ward', name: 'Signal Ward', kind: 'armor', slot: 'offhand', glyph: ')', baseRarity: 'rare', mods: { defense: 5, maxMp: 25, attrs: { wis: 3 } }, value: 200, weight: 6, minDepth: 4 },

  // --- Trinkets ---
  { id: 'lucky_token', name: 'Lucky Token', kind: 'trinket', slot: 'trinket', glyph: '*', baseRarity: 'uncommon', mods: { crit: 0.08 }, value: 90, weight: 8, minDepth: 2, flavor: 'It was lucky for exactly one previous owner.' },
  { id: 'sponsor_pin', name: 'Sponsor Pin', kind: 'trinket', slot: 'trinket', glyph: '*', baseRarity: 'rare', mods: { attrs: { cha: 5 } }, value: 220, weight: 6, minDepth: 4, flavor: 'Wearing it means someone owns a small percentage of your death.' },
  { id: 'deadman_switch', name: "Dead Man's Switch", kind: 'trinket', slot: 'trinket', glyph: '*', baseRarity: 'epic', mods: { maxHp: 40, defense: 6 }, value: 560, weight: 4, minDepth: 6 },
  { id: 'audience_favor', name: 'Audience Favour', kind: 'trinket', slot: 'trinket', glyph: '*', baseRarity: 'legendary', mods: { attrs: { cha: 8, wis: 4 }, crit: 0.1, maxHp: 30 }, value: 1600, weight: 2, minDepth: 8 },

  // --- Consumables ---
  { id: 'stim_patch', name: 'Stim Patch', kind: 'consumable', glyph: '!', baseRarity: 'common', effect: { type: 'heal', amount: 35 }, value: 25, weight: 14, minDepth: 1 },
  { id: 'trauma_kit', name: 'Trauma Kit', kind: 'consumable', glyph: '!', baseRarity: 'uncommon', effect: { type: 'heal', amount: 110 }, value: 90, weight: 9, minDepth: 3 },
  { id: 'signal_flask', name: 'Signal Flask', kind: 'consumable', glyph: '!', baseRarity: 'common', effect: { type: 'restoreMp', amount: 30 }, value: 28, weight: 12, minDepth: 1 },
  { id: 'clean_slate', name: 'Clean Slate', kind: 'consumable', glyph: '!', baseRarity: 'uncommon', effect: { type: 'cure' }, value: 60, weight: 8, minDepth: 2 },
  { id: 'adrenal_shot', name: 'Adrenal Shot', kind: 'consumable', glyph: '!', baseRarity: 'uncommon', effect: { type: 'buff', status: 'hasted', duration: 15, power: 1 }, value: 80, weight: 8, minDepth: 2 },
  { id: 'iron_draught', name: 'Iron Draught', kind: 'consumable', glyph: '!', baseRarity: 'rare', effect: { type: 'buff', status: 'shielded', duration: 12, power: 10 }, value: 140, weight: 6, minDepth: 4 },
  { id: 'scene_change', name: 'Scene Change', kind: 'consumable', glyph: '!', baseRarity: 'rare', effect: { type: 'teleport' }, value: 130, weight: 6, minDepth: 3, flavor: 'The editors cut away. You are somewhere else when they cut back.' },
  { id: 'cancellation', name: 'Cancellation Notice', kind: 'consumable', glyph: '!', baseRarity: 'epic', effect: { type: 'damageAll', amount: 90, radius: 5 }, value: 320, weight: 4, minDepth: 5, flavor: 'Everything nearby is informed that it has been cancelled.' },
];

/**
 * Affixes roll on top of a base item when a loot box is generous. They scale
 * the base mods and rename the item, which is where most of the loot variety
 * actually comes from.
 */
export interface Affix {
  id: string;
  name: string;
  position: 'prefix' | 'suffix';
  minRarity: Rarity;
  mods: ItemMods;
  multiplier?: number;
}

export const AFFIXES: Affix[] = [
  { id: 'sponsored', name: 'Sponsored', position: 'prefix', minRarity: 'uncommon', mods: { attrs: { cha: 3 } } },
  { id: 'reinforced', name: 'Reinforced', position: 'prefix', minRarity: 'uncommon', mods: { defense: 4, maxHp: 12 } },
  { id: 'overclocked', name: 'Overclocked', position: 'prefix', minRarity: 'rare', mods: { speed: 12, crit: 0.06 } },
  { id: 'haunted', name: 'Haunted', position: 'prefix', minRarity: 'rare', mods: { maxMp: 25, attrs: { wis: 3 } } },
  { id: 'prototype', name: 'Prototype', position: 'prefix', minRarity: 'epic', mods: { attack: 8, defense: 4 }, multiplier: 1.15 },
  { id: 'of_the_crowd', name: 'of the Crowd', position: 'suffix', minRarity: 'uncommon', mods: { attrs: { cha: 2 }, crit: 0.04 } },
  { id: 'of_the_deep', name: 'of the Deep Floors', position: 'suffix', minRarity: 'rare', mods: { maxHp: 25, defense: 5 } },
  { id: 'of_bad_press', name: 'of Bad Press', position: 'suffix', minRarity: 'rare', mods: { attack: 7 } },
  { id: 'of_the_finale', name: 'of the Finale', position: 'suffix', minRarity: 'legendary', mods: { attack: 12, maxHp: 30, crit: 0.08 }, multiplier: 1.2 },
];

export function getItemDef(id: string): ItemDef | undefined {
  return ITEM_DEFS.find((d) => d.id === id);
}
