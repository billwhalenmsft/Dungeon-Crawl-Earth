/**
 * Showrunner commentary. Templates use {token} placeholders filled in by
 * `Showrunner.say`. Keys are event categories, not raw event types, so several
 * events can share a voice.
 */
export const BARKS: Record<string, string[]> = {
  kill: [
    '{target} is down. Replay is already cut and scored.',
    'That is one fewer {target} in the world. The world declines to comment.',
    '{target} eliminated. Three sponsors just updated their offer sheets.',
    'Clean work on {target}. Somebody in a distant galaxy just spat out their drink.',
    'Down goes {target}. The chat is a wall of symbols we cannot render.',
  ],
  killBoss: [
    'THE {target} IS DOWN. Repeat: the {target} is down. Nobody had this on their card.',
    'Boss eliminated. Production is scrambling. Production is *delighted*, but scrambling.',
    'You killed {target}. There is now a betting scandal happening in four star systems.',
  ],
  crit: [
    'Oh, that landed. {damage} damage, and the replay will be shown at reduced speed.',
    'Critical hit for {damage}. That is going in the highlight package.',
    '{damage}. We felt that through the camera.',
  ],
  levelUp: [
    'Level {level}. You are measurably harder to kill than you were an hour ago.',
    'Level {level}. Statistically you should be dead. The audience finds this endearing.',
    'Level {level} achieved. A modest number of viewers have moved you to their favourites.',
  ],
  lowHp: [
    'Vitals critical. Do something interesting or do something smart. Ideally both.',
    'You are bleeding out on a broadcast with a live audience of {viewers}. No pressure.',
    'This is the part where the audience leans forward.',
  ],
  nearDeath: [
    'That was close enough that the odds shifted mid-swing.',
    'The medical betting pool has been suspended pending review.',
  ],
  loot: [
    'Contents logged. Try to look pleased; someone paid for that box.',
    'The box is open. The algorithm was generous. The algorithm wants something.',
    'Congratulations. Please note that satisfaction is not included.',
  ],
  legendary: [
    'LEGENDARY. Production did not authorise that drop. Production is going to review the tape.',
    'That is a legendary item. Somewhere, an accountant is having a very bad shift.',
  ],
  descend: [
    'Floor {depth}. Please mind the gap, the wildlife, and the general concept of hope.',
    'Descending to floor {depth}. Your previous floor no longer exists in any meaningful sense.',
  ],
  collapse: [
    'Floor integrity failing. This is not a threat. It is a schedule.',
    'The floor is coming down. We did tell you. We told you {turns} turns ago.',
  ],
  idle: [
    'Standing still is a choice. It is not a popular one.',
    'The audience has noticed you are not doing anything. So have we.',
    'A reminder that the dungeon is on a timer and you are on a broadcast.',
  ],
  taunt: [
    'That was genuinely funny. Ratings up.',
    'The crowd is with you. Do not let that go to your head; it goes fast.',
  ],
  miss: [
    'A swing and nothing. The audience makes a noise we have chosen not to translate.',
    'Missed. Embarrassing on this many screens.',
  ],
};

export interface SponsorDef {
  id: string;
  name: string;
  /** Minimum viewers before this sponsor will even look at you. */
  minViewers: number;
  offer: string;
  reward: { gold?: number; box?: string; maxHp?: number; maxMp?: number };
}

export const SPONSORS: SponsorDef[] = [
  {
    id: 'grubco',
    name: 'GRUB & CO. NUTRITIONAL PASTE',
    minViewers: 5000,
    offer: 'They want you to eat visibly on camera at least once. Payment is upfront.',
    reward: { gold: 150, box: 'bronze' },
  },
  {
    id: 'vault',
    name: 'THE VAULT MUTUAL',
    minViewers: 25000,
    offer: 'Death insurance, for the beneficiaries you no longer have. They pay to say your name.',
    reward: { gold: 400, maxHp: 20 },
  },
  {
    id: 'spinal',
    name: 'SPINAL DYNAMICS',
    minViewers: 60000,
    offer: 'They would like the rights to your posture. It is unclear what this means.',
    reward: { box: 'gold', maxMp: 25 },
  },
  {
    id: 'lastcall',
    name: 'LAST CALL ENTERTAINMENT',
    minViewers: 150000,
    offer: 'A rival production wants exclusive rights to your finale. They are pre-paying.',
    reward: { gold: 1200, box: 'platinum', maxHp: 40 },
  },
];
