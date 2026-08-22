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

/**
 * Nine floors is the shipped vertical slice. `themeFor` extrapolates past the
 * end so the sim never runs out of dungeon if you keep descending.
 */
export const FLOOR_THEMES: FloorTheme[] = [
  {
    depth: 1,
    name: 'The Basement',
    subtitle: 'Everything below your city, hollowed out overnight.',
    intro:
      'Welcome, crawler. Nine billion of you started. The floor above you no longer exists. Please try to be entertaining.',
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
    name: 'The Parking Structure',
    subtitle: 'Level P2. The signage insists there are forty more.',
    intro:
      'Floor two. Sponsors are watching now, which means the management has stopped pretending this is survivable.',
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
    name: 'The Drowned Mall',
    subtitle: 'The fountain is still running. Nobody knows what into.',
    intro:
      'Floor three. Retail. Statistically the most popular floor with viewers, and the least popular with crawlers.',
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
    name: 'The Server Farm',
    subtitle: 'Something is still being computed down here.',
    intro:
      'Floor four. Please do not interact with the racks. Please do not listen to the racks. Please do not agree to anything the racks propose.',
    collapseTurns: 410,
    monsterDepth: 4,
    safeRoom: false,
    bossRoom: false,
    clutter: 0.2,
    wallColor: '#3a3550',
    floorColor: '#1b1826',
  },
  {
    depth: 5,
    name: 'The Interchange',
    subtitle: 'Nine highways. None of them leave.',
    intro:
      'Floor five. Congratulations, you have outlived ninety-four percent of your species. The remaining six percent are also on this floor.',
    collapseTurns: 390,
    monsterDepth: 5,
    safeRoom: true,
    bossRoom: true,
    clutter: 0.35,
    wallColor: '#4a3a35',
    floorColor: '#241a17',
  },
  {
    depth: 6,
    name: 'The Aquarium',
    subtitle: 'The exhibits have been rearranged. So has the concept of exhibit.',
    intro:
      'Floor six. Feeding time was three hours ago and management skipped it deliberately. For pacing.',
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
    name: 'The Museum of You',
    subtitle: 'Every exhibit is a thing you personally lost.',
    intro:
      'Floor seven. The curators have prepared a retrospective. Viewers find this floor emotionally devastating, which is the point.',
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
    name: 'The Broadcast Floor',
    subtitle: 'You are extremely close to the cameras now.',
    intro:
      'Floor eight. You are inside the production. Try not to look directly at the equipment; it looks back and it takes notes.',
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
    name: 'The Green Room',
    subtitle: 'Where the show decides what happens to you next.',
    intro:
      'Floor nine. Something down here has been given your file, your ratings, and a budget. Good luck, crawler. Genuinely.',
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
    name: `Sub-Basement ${depth}`,
    subtitle: 'Unscripted. The show is improvising.',
    intro: `Floor ${depth}. This floor was not in the production schedule. Nobody is prepared, including us.`,
    collapseTurns: Math.max(240, last.collapseTurns - (depth - last.depth) * 12),
    monsterDepth: depth,
    bossRoom: depth % 3 === 0,
    safeRoom: depth % 2 === 1,
  };
}

/** Floors that end the run when cleared. */
export const FINAL_DEPTH = 9;
