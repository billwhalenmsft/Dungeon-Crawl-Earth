import type { ClassDef } from '../types';

/**
 * Four starting classes. Each one is a different answer to "how do you make an
 * alien audience care about you", which is the actual resource in this game.
 */
export const CLASSES: ClassDef[] = [
  {
    id: 'scrapper',
    name: 'Scrapyard Brawler',
    tagline: 'You hit things with other things.',
    description:
      'High health, high damage, no plan. You solve problems by applying a heavier object to them. The audience finds this reassuringly simple.',
    attrs: { str: 8, dex: 5, con: 8, int: 3, wis: 4, cha: 4 },
    hpPerLevel: 14,
    mpPerLevel: 4,
    startingSkills: ['power_strike', 'patch'],
    skillProgression: [
      { level: 3, skillId: 'cleave' },
      { level: 5, skillId: 'bulwark' },
      { level: 7, skillId: 'improvised_bomb' },
      { level: 10, skillId: 'bloodletter' },
    ],
    startingItems: ['pipe_wrench', 'work_jacket', 'stim_patch', 'stim_patch'],
  },
  {
    id: 'signal_witch',
    name: 'Signal Witch',
    tagline: 'You steal the broadcast and throw it at people.',
    description:
      'The dungeon is televised, which means there is signal everywhere, which means there is ammunition everywhere. Fragile, but ends fights early.',
    attrs: { str: 3, dex: 5, con: 4, int: 9, wis: 7, cha: 4 },
    hpPerLevel: 7,
    mpPerLevel: 9,
    startingSkills: ['signal_bolt', 'patch'],
    skillProgression: [
      { level: 3, skillId: 'scorch' },
      { level: 5, skillId: 'static_burst' },
      { level: 7, skillId: 'regen_protocol' },
      { level: 10, skillId: 'improvised_bomb' },
    ],
    startingItems: ['antenna_rod', 'padded_vest', 'signal_flask', 'stim_patch'],
  },
  {
    id: 'handler',
    name: 'Feral Handler',
    tagline: 'You are on unusually good terms with the wildlife.',
    description:
      'Whatever the dungeon did to the local animals, it did not do it to you. Balanced, mobile, and very hard to corner.',
    attrs: { str: 5, dex: 8, con: 6, int: 4, wis: 7, cha: 5 },
    hpPerLevel: 9,
    mpPerLevel: 7,
    startingSkills: ['feral_call', 'sprint'],
    skillProgression: [
      { level: 3, skillId: 'bloodletter' },
      { level: 5, skillId: 'patch' },
      { level: 7, skillId: 'smoke' },
      { level: 10, skillId: 'regen_protocol' },
    ],
    startingItems: ['bone_shiv', 'hide_wrap', 'stim_patch', 'signal_flask'],
  },
  {
    id: 'comedian',
    name: 'Grave Comedian',
    tagline: 'You are going to die, but the bit will land first.',
    description:
      'Pure showmanship. You gain viewers faster than anyone, and viewers are loot. The catch is that you have to keep being funny while things bite you.',
    attrs: { str: 4, dex: 6, con: 5, int: 5, wis: 4, cha: 10 },
    hpPerLevel: 8,
    mpPerLevel: 8,
    startingSkills: ['taunt', 'smoke'],
    skillProgression: [
      { level: 3, skillId: 'signal_bolt' },
      { level: 5, skillId: 'patch' },
      { level: 7, skillId: 'static_burst' },
      { level: 10, skillId: 'improvised_bomb' },
    ],
    startingItems: ['mic_stand', 'stage_coat', 'stim_patch', 'stim_patch'],
  },
];

export function getClass(id: string): ClassDef {
  return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}
