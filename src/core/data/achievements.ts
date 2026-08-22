import type { BoxTier } from '../types';

/**
 * Running tally of everything the achievement system can ask about. The sim
 * updates this from the event stream, so adding an achievement usually means
 * adding one counter here and one entry below.
 */
export interface RunStats {
  turns: number;
  kills: number;
  bossKills: number;
  deepestDepth: number;
  damageDealt: number;
  damageTaken: number;
  biggestHit: number;
  crits: number;
  boxesOpened: number;
  goldEarned: number;
  goldSpent: number;
  itemsEquipped: number;
  skillsUsed: number;
  consumablesUsed: number;
  legendariesFound: number;
  floorsCleared: number;
  lowestHpSurvived: number;
  killsThisTurn: number;
  bestKillsInOneTurn: number;
  turnsSpentBelowQuarterHp: number;
  collapseWarningsSurvived: number;
  unarmedKills: number;
}

export function emptyRunStats(): RunStats {
  return {
    turns: 0,
    kills: 0,
    bossKills: 0,
    deepestDepth: 1,
    damageDealt: 0,
    damageTaken: 0,
    biggestHit: 0,
    crits: 0,
    boxesOpened: 0,
    goldEarned: 0,
    goldSpent: 0,
    itemsEquipped: 0,
    skillsUsed: 0,
    consumablesUsed: 0,
    legendariesFound: 0,
    floorsCleared: 0,
    lowestHpSurvived: 1,
    killsThisTurn: 0,
    bestKillsInOneTurn: 0,
    turnsSpentBelowQuarterHp: 0,
    collapseWarningsSurvived: 0,
    unarmedKills: 0,
  };
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  /** Shown to the player before it unlocks. Hidden ones are a surprise. */
  hidden?: boolean;
  check: (s: RunStats) => boolean;
  reward: {
    gold?: number;
    box?: BoxTier;
    viewers?: number;
    /** Permanent bonus applied on unlock. */
    maxHp?: number;
    maxMp?: number;
  };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_blood',
    name: 'First Blood',
    description: 'Kill something. The bar is on the floor and so is it.',
    check: (s) => s.kills >= 1,
    reward: { viewers: 400, gold: 20 },
  },
  {
    id: 'double_feature',
    name: 'Double Feature',
    description: 'Kill two things in the same turn.',
    check: (s) => s.bestKillsInOneTurn >= 2,
    reward: { viewers: 2500, box: 'bronze' },
  },
  {
    id: 'crowd_pleaser',
    name: 'Crowd Pleaser',
    description: 'Kill four things in the same turn. Somebody clipped that.',
    check: (s) => s.bestKillsInOneTurn >= 4,
    reward: { viewers: 22000, box: 'gold' },
  },
  {
    id: 'body_count',
    name: 'Body Count',
    description: 'Kill 25 things.',
    check: (s) => s.kills >= 25,
    reward: { viewers: 6000, box: 'silver' },
  },
  {
    id: 'professional',
    name: 'Professional',
    description: 'Kill 100 things. This is a job now.',
    check: (s) => s.kills >= 100,
    reward: { viewers: 40000, box: 'gold', maxHp: 25 },
  },
  {
    id: 'giant_killer',
    name: 'Giant Killer',
    description: 'Kill a floor boss.',
    check: (s) => s.bossKills >= 1,
    reward: { viewers: 30000, box: 'gold' },
  },
  {
    id: 'headliner',
    name: 'Headliner',
    description: 'Kill three floor bosses.',
    check: (s) => s.bossKills >= 3,
    reward: { viewers: 150000, box: 'platinum', maxHp: 50 },
  },
  {
    id: 'going_down',
    name: 'Going Down',
    description: 'Reach floor 3.',
    check: (s) => s.deepestDepth >= 3,
    reward: { viewers: 3000, box: 'bronze' },
  },
  {
    id: 'committed',
    name: 'Committed',
    description: 'Reach floor 5.',
    check: (s) => s.deepestDepth >= 5,
    reward: { viewers: 15000, box: 'silver', maxMp: 20 },
  },
  {
    id: 'deep_cut',
    name: 'Deep Cut',
    description: 'Reach floor 8.',
    check: (s) => s.deepestDepth >= 8,
    reward: { viewers: 90000, box: 'platinum' },
  },
  {
    id: 'that_hurt',
    name: 'That Hurt',
    description: 'Take 500 damage across a run and keep going.',
    check: (s) => s.damageTaken >= 500,
    reward: { viewers: 5000, gold: 100 },
  },
  {
    id: 'haymaker',
    name: 'Haymaker',
    description: 'Land a single hit for 80 or more.',
    check: (s) => s.biggestHit >= 80,
    reward: { viewers: 12000, box: 'silver' },
  },
  {
    id: 'unsponsored_violence',
    name: 'Unsponsored Violence',
    description: 'Land 25 critical hits.',
    check: (s) => s.crits >= 25,
    reward: { viewers: 18000, box: 'gold' },
  },
  {
    id: 'gambling_problem',
    name: 'Gambling Problem',
    description: 'Open 15 loot boxes.',
    check: (s) => s.boxesOpened >= 15,
    reward: { viewers: 20000, box: 'gold' },
  },
  {
    id: 'jackpot',
    name: 'Jackpot',
    description: 'Pull a legendary out of a box.',
    check: (s) => s.legendariesFound >= 1,
    reward: { viewers: 60000, gold: 400 },
  },
  {
    id: 'close_call',
    name: 'Close Call',
    description: 'Survive a turn at under 10% health.',
    hidden: true,
    check: (s) => s.lowestHpSurvived <= 0.1,
    reward: { viewers: 45000, box: 'gold', maxHp: 20 },
  },
  {
    id: 'must_see_tv',
    name: 'Must-See TV',
    description: 'Spend 20 turns below a quarter health. The audience is not breathing.',
    hidden: true,
    check: (s) => s.turnsSpentBelowQuarterHp >= 20,
    reward: { viewers: 80000, box: 'platinum' },
  },
  {
    id: 'beat_the_clock',
    name: 'Beat the Clock',
    description: 'Clear a floor after the collapse warning starts.',
    hidden: true,
    check: (s) => s.collapseWarningsSurvived >= 1,
    reward: { viewers: 35000, box: 'gold' },
  },
  {
    id: 'bare_handed',
    name: 'Bare-Handed',
    description: 'Kill five things with no weapon equipped.',
    hidden: true,
    check: (s) => s.unarmedKills >= 5,
    reward: { viewers: 50000, box: 'platinum', maxHp: 30 },
  },
  {
    id: 'clear_eyes',
    name: 'Clear Eyes',
    description: 'Clear five floors.',
    check: (s) => s.floorsCleared >= 5,
    reward: { viewers: 25000, box: 'gold' },
  },
];
