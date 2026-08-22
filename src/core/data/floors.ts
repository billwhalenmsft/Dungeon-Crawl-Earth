/**
 * The first nine floors of the World Dungeon, as broadcast on Dungeon Crawler
 * World: Earth.
 *
 * Floor names and structure follow the source books; every line of text here
 * is original to this fan game. Floor seven is canonically bypassed and never
 * properly explored, so its content is this game's own invention — which the
 * System is happy to admit.
 */
export interface FloorTheme {
  depth: number;
  name: string;
  subtitle: string;
  /** Flavour the System reads out on arrival. */
  intro: string;
  /** Player turns before the floor starts collapsing. */
  collapseTurns: number;
  monsterDepth: number;
  safeRoom: boolean;
  bossRoom: boolean;
  clutter: number;
  /** Tint used by the renderer for walls on this floor. */
  wallColor: string;
  floorColor: string;
}

export const FLOOR_THEMES: FloorTheme[] = [
  {
    depth: 1,
    name: 'The First Floor',
    subtitle: 'Everything that was under your city, and quite a lot that was not.',
    intro:
      'Welcome to Dungeon Crawler World: Earth. The surface has been reclaimed. The Borant Corporation thanks you for your participation, which was mandatory. Please try to be entertaining.',
    collapseTurns: 480,
    monsterDepth: 1,
    safeRoom: true,
    bossRoom: false,
    clutter: 0.4,
    wallColor: '#3b3f4a',
    floorColor: '#1a1d24',
  },
  {
    depth: 2,
    name: 'The Second Floor',
    subtitle: 'Denser, meaner, and already better lit than your old apartment.',
    intro:
      'The second floor. The mobs are stronger and the tutorial is over. At the bottom of this floor you will be choosing what you are for the rest of the crawl, so do try to arrive with a functioning head.',
    collapseTurns: 455,
    monsterDepth: 2,
    safeRoom: false,
    bossRoom: false,
    clutter: 0.3,
    wallColor: '#4a4438',
    floorColor: '#21201a',
  },
  {
    depth: 3,
    name: 'The Over City',
    subtitle: 'A whole ruined city, with landlords.',
    intro:
      'The Over City. Settlements, quests, politics, and several things wearing the word "mayor" like a costume. The Desperado Club is down here somewhere. You are not on the list.',
    collapseTurns: 430,
    monsterDepth: 3,
    safeRoom: true,
    bossRoom: true,
    clutter: 0.6,
    wallColor: '#2f4a4a',
    floorColor: '#16232a',
  },
  {
    depth: 4,
    name: 'The Iron Tangle',
    subtitle: 'Every train on Earth, tied into a knot.',
    intro:
      'The Iron Tangle. Hundreds of kilometres of track, none of it going where it says. The trains run on time. That is a threat.',
    collapseTurns: 410,
    monsterDepth: 4,
    safeRoom: false,
    bossRoom: true,
    clutter: 0.2,
    wallColor: '#3a3550',
    floorColor: '#1b1826',
  },
  {
    depth: 5,
    name: 'The Bubbles',
    subtitle: 'Little worlds in little jars, each one somebody’s bad idea.',
    intro:
      'The fifth floor. Self-contained worlds, each with its own physics, rulers, and opinion of you. Management denies that any of them are haunted. Management is lying about at least one.',
    collapseTurns: 390,
    monsterDepth: 5,
    safeRoom: true,
    bossRoom: false,
    clutter: 0.35,
    wallColor: '#4a3a35',
    floorColor: '#241a17',
  },
  {
    depth: 6,
    name: 'The Hunting Grounds',
    subtitle: 'The jungle took the city back. Then the tourists arrived.',
    intro:
      'The Hunting Grounds. Wealthy off-worlders have paid handsomely to be down here with you, and they are not here for the scenery. You are the scenery.',
    collapseTurns: 375,
    monsterDepth: 6,
    safeRoom: false,
    bossRoom: false,
    clutter: 0.7,
    wallColor: '#26485a',
    floorColor: '#0f1e2a',
  },
  {
    depth: 7,
    name: 'The Seventh Floor',
    subtitle: 'No previous crawler has properly seen this floor. Lucky you.',
    intro:
      'The seventh floor. Off the record: nobody ever explores this one, so production got creative. The exhibits are things you personally lost. We are as curious as you are.',
    collapseTurns: 360,
    monsterDepth: 7,
    safeRoom: true,
    bossRoom: true,
    clutter: 0.25,
    wallColor: '#50463a',
    floorColor: '#26211a',
  },
  {
    depth: 8,
    name: 'The Ghosts of Earth',
    subtitle: 'They rebuilt your world to scale. Then they haunted it.',
    intro:
      'The Ghosts of Earth. Faithful recreations of the world you lost, staffed by things that remember it better than you do. Viewers find this floor devastating. That is the point of it.',
    collapseTurns: 345,
    monsterDepth: 8,
    safeRoom: false,
    bossRoom: false,
    clutter: 0.15,
    wallColor: '#4a2f4a',
    floorColor: '#26162a',
  },
  {
    depth: 9,
    name: 'Faction Wars',
    subtitle: 'Everyone who is anyone in the galaxy has an army here.',
    intro:
      'The ninth floor. Faction Wars. The syndicates have brought armies, the armies have brought sponsors, and somewhere in the middle of all of it is you. Good luck, crawler. Genuinely.',
    collapseTurns: 330,
    monsterDepth: 9,
    safeRoom: true,
    bossRoom: true,
    clutter: 0.2,
    wallColor: '#5a3030',
    floorColor: '#2a1414',
  },
];

export function themeFor(depth: number): FloorTheme {
  const known = FLOOR_THEMES.find((t) => t.depth === depth);
  if (known) return known;
  // Past the authored floors, keep generating harder versions of the last one
  // rather than crashing or looping back to floor 1.
  const last = FLOOR_THEMES[FLOOR_THEMES.length - 1];
  return {
    ...last,
    depth,
    name: `Floor ${depth}`,
    subtitle: 'Beyond the season plan. The show is improvising.',
    intro: `Floor ${depth}. This deep, even production is guessing. Nobody is prepared, including us.`,
    collapseTurns: Math.max(240, last.collapseTurns - (depth - last.depth) * 12),
    monsterDepth: depth,
    bossRoom: depth % 3 === 0,
    safeRoom: depth % 2 === 1,
  };
}

/** Floors that end the run when cleared. */
export const FINAL_DEPTH = 9;
