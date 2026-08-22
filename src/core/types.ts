/** Shared data shapes for the headless simulation. Pure data, no behaviour. */

export type Point = { x: number; y: number };

export type Faction = 'crawler' | 'dungeon' | 'neutral';

export type Attribute = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export const ATTRIBUTES: Attribute[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const ATTRIBUTE_NAMES: Record<Attribute, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

export type Attributes = Record<Attribute, number>;

export type EquipSlot = 'weapon' | 'offhand' | 'head' | 'body' | 'feet' | 'trinket';

export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'offhand', 'head', 'body', 'feet', 'trinket'];

export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  offhand: 'Off-hand',
  head: 'Head',
  body: 'Body',
  feet: 'Feet',
  trinket: 'Trinket',
};

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'celestial';

export const RARITY_ORDER: Rarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'celestial',
];

export const RARITY_NAMES: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  celestial: 'Celestial',
};

export type BoxTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'celestial';

export const BOX_TIERS: BoxTier[] = ['bronze', 'silver', 'gold', 'platinum', 'celestial'];

export const BOX_NAMES: Record<BoxTier, string> = {
  bronze: 'Bronze Loot Box',
  silver: 'Silver Loot Box',
  gold: 'Gold Loot Box',
  platinum: 'Platinum Loot Box',
  celestial: 'Celestial Loot Box',
};

export type ItemKind = 'weapon' | 'armor' | 'trinket' | 'consumable' | 'lootbox' | 'misc';

/** A stat block an item contributes while equipped. */
export interface ItemMods {
  attack?: number;
  defense?: number;
  maxHp?: number;
  maxMp?: number;
  speed?: number;
  crit?: number;
  dodge?: number;
  attrs?: Partial<Attributes>;
}

export interface Item {
  id: string;
  defId: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  glyph: string;
  slot?: EquipSlot;
  mods?: ItemMods;
  /** Consumable payload, resolved by `useConsumable`. */
  effect?: ConsumableEffect;
  boxTier?: BoxTier;
  stack?: number;
  value: number;
  flavor?: string;
  /** Set when the item rolled a prefix/suffix affix during generation. */
  affix?: string;
}

export type ConsumableEffect =
  | { type: 'heal'; amount: number }
  | { type: 'restoreMp'; amount: number }
  | { type: 'cure' }
  | { type: 'buff'; status: StatusId; duration: number; power: number }
  | { type: 'damageAll'; amount: number; radius: number }
  | { type: 'teleport' };

export type StatusId =
  | 'poisoned'
  | 'burning'
  | 'bleeding'
  | 'stunned'
  | 'slowed'
  | 'hasted'
  | 'shielded'
  | 'enraged'
  | 'blinded'
  | 'regenerating';

export interface Status {
  id: StatusId;
  duration: number;
  power: number;
}

export type TargetingMode = 'self' | 'melee' | 'ranged' | 'blast' | 'cone';

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  mpCost: number;
  cooldown: number;
  targeting: TargetingMode;
  range?: number;
  radius?: number;
  power?: number;
  status?: { id: StatusId; duration: number; power: number };
  /** Flashiness — how much the audience enjoys seeing it. Feeds viewer gain. */
  showmanship?: number;
}

export interface ClassDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  attrs: Attributes;
  hpPerLevel: number;
  mpPerLevel: number;
  startingSkills: string[];
  /** skillId unlocked at the given level. */
  skillProgression: { level: number; skillId: string }[];
  startingItems: string[];
}

export interface MonsterDef {
  id: string;
  name: string;
  glyph: string;
  color: string;
  /** Depth band this monster can appear on. */
  minDepth: number;
  maxDepth: number;
  weight: number;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  xp: number;
  gold: [number, number];
  /** Preferred engagement distance; > 1 means it shoots. */
  attackRange: number;
  /** Chance per hit to inflict this status. */
  onHit?: { id: StatusId; duration: number; power: number; chance: number };
  boss?: boolean;
  /** Canon boss ranking: Neighborhood, Borough, City, Province, Country, Floor. */
  bossTier?: string;
  /** Flees below this fraction of max HP. */
  fleeAt?: number;
  /** Loot the monster is guaranteed to drop. */
  drop?: { boxTier?: BoxTier; chance: number };
  taunt?: string[];
}

export interface Actor {
  id: string;
  kind: 'player' | 'monster';
  defId: string;
  name: string;
  glyph: string;
  color: string;
  faction: Faction;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  xp: number;
  attrs: Attributes;
  /** Base values before equipment and statuses. */
  baseAttack: number;
  baseDefense: number;
  baseSpeed: number;
  attackRange: number;
  energy: number;
  statuses: Status[];
  equipment: Partial<Record<EquipSlot, Item>>;
  inventory: Item[];
  cooldowns: Record<string, number>;
  skills: string[];
  gold: number;
  alive: boolean;
  /** Monster AI bookkeeping. */
  ai?: {
    state: 'idle' | 'hunting' | 'fleeing';
    lastKnownPlayer?: Point;
    turnsSinceSeen: number;
  };
  boss?: boolean;
  onHit?: MonsterDef['onHit'];
  fleeAt?: number;
  drop?: MonsterDef['drop'];
  /** Attribute points banked from levelling, spent by the player. */
  unspentPoints?: number;
  /** Floor-three class selection, once the System has made it official. */
  specialization?: string;
}

export interface GroundItem {
  id: string;
  item: Item;
  x: number;
  y: number;
}

export type LogTone =
  | 'plain'
  | 'good'
  | 'bad'
  | 'system'
  | 'loot'
  | 'achievement'
  | 'danger'
  | 'sponsor';

/**
 * Whether a log line is the System *speaking* and how urgently.
 *
 * The distinction matters because the log carries two different things: the
 * narrator's voice ("Floor three. Retail.") and interface hints ("Stairs down.
 * [>] to descend."). Only the former should ever be read aloud, and that is a
 * question about the fiction, so the sim answers it rather than the client
 * guessing from wording.
 *
 * 'ambient' lines are dropped if the narrator is already busy, 'normal' lines
 * queue, and 'critical' lines interrupt.
 */
export type Narration = false | 'ambient' | 'normal' | 'critical';

export interface LogEntry {
  id: number;
  text: string;
  tone: LogTone;
  turn: number;
  narrate: Narration;
  /**
   * Who is talking, from the character registry in data/characters.ts.
   * Absent means the System (or, when narrate is false, nobody — plain
   * interface text). The client renders dialogue with the speaker's name and
   * voices it with the speaker's own treatment.
   */
  speaker?: string;
}
