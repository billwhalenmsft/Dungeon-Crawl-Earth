/**
 * The cast of this season of Dungeon Crawler World: Earth.
 *
 * Character roles follow the source books — the System AI narrates, Zev
 * handles PR for the Borant Corporation, Bopcas staff the safe rooms, Odette
 * hosts the after-show — but every line of dialogue is original to this fan
 * game, and individual characters not named in the books (Pergo) are our own.
 *
 * Log entries carry a `speaker` id from this registry; the audio layer maps
 * each id to its recorded voice.
 */
export interface CharacterDef {
  id: string;
  name: string;
  /** One line for the cast list in the audio panel. */
  billing: string;
  /** How the voice direction reads — shown in the cast list. */
  voiceNote: string;
  /** Line used by the audio panel's audition button. */
  sample: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'system',
    name: 'The System AI',
    billing: 'Runs the interface, the achievements, and your life expectancy.',
    voiceNote: 'Your device’s own synthetic voice — it is a machine, and sounds like one.',
    sample:
      'New achievement. You have survived longer than projected. Several actuaries have been dismissed.',
  },
  {
    id: 'zev',
    name: 'Zev',
    billing: 'Borant Corporation public relations. Your liaison, unfortunately for her.',
    voiceNote: 'Brisk, upbeat, professionally exhausted. Reads sponsor copy like it is true.',
    sample:
      'Hi, hi — Zev, from the Communications Department. Wonderful footage today. Please stop showing the cameras your rude gestures; it is a nightmare for the sponsors.',
  },
  {
    id: 'bopca',
    name: 'Pergo',
    billing: 'The bopca who staffs your safe rooms. Contractually cheerful.',
    voiceNote: 'Quick, reedy, eager to please. Not permitted to discuss certain topics.',
    sample:
      'Welcome, welcome, crawler! Food is hot, beds are clean, and I am not allowed to answer that question, whatever it was going to be.',
  },
  {
    id: 'odette',
    name: 'Odette',
    billing: 'Former crawler. Host of Dungeon Crawler After Hours.',
    voiceNote: 'Silky, amused, older than the show and letting you know it.',
    sample:
      'Darling, wonderful carnage. When you are done not dying, my producers would love a word. Everyone watches After Hours. Everyone who matters, anyway.',
  },
  {
    id: 'boss_fountain',
    name: 'The Fountain',
    billing: 'City Boss of the Over City. Has been collecting wishes. Would like to discuss terms.',
    voiceNote: 'Slow, deep, wet. Every sentence arrives like it rose from the bottom.',
    sample: 'You threw a coin in me once. I have not forgotten what you asked for.',
  },
  {
    id: 'boss_gridlock',
    name: 'Gridlock',
    billing: 'Floor Boss of the Iron Tangle. Every train on Earth, fused and furious.',
    voiceNote: 'Deepest voice in the show, ground out slowly, idling between words.',
    sample: 'All aboard. ALL. ABOARD. This is a non-stopping service. To nowhere. Forever.',
  },
  {
    id: 'boss_curator',
    name: 'The Curator',
    billing: 'Keeper of the seventh floor. Has already labelled your case.',
    voiceNote: 'Light, precise, dreadfully polite. Faster than comfort allows.',
    sample: 'Please do not bleed on the exhibits. You are the exhibits.',
  },
  {
    id: 'boss_showrunner',
    name: 'The Showrunner',
    billing: 'Floor Boss of the ninth. Has your file, your ratings, and a budget.',
    voiceNote: 'Close to the System, but warmer — which is worse.',
    sample: 'I have watched every minute of you. Notes-wise, I have just the one: die better.',
  },
];

export function getCharacter(id: string): CharacterDef | undefined {
  return CHARACTERS.find((c) => c.id === id);
}

// ------------------------------------------------------------------ dialogue

/** First-person lines a boss delivers at each story beat of its fight. */
export interface BossDialogue {
  sighted: string[];
  /** Spoken once when the boss first drops below half health. */
  bloodied: string[];
  death: string[];
}

export const BOSS_DIALOGUE: Record<string, BossDialogue> = {
  boss_fountain: {
    sighted: [
      'Ah. A wisher. Come closer. I still have everything you ever threw away.',
      'You wished for money. You wished for love. You wished, once, for this. Shall I grant it?',
    ],
    bloodied: [
      'You are spilling me. Do you know how many wishes you are treading in?',
      'Every coin in me was a please. You are wading through please.',
    ],
    death: [
      'Fine. Granted. All of it, granted. See how you like... being seen...',
      'The wishes... go back... to their owners. Yours too. I am sorry about yours.',
    ],
  },
  boss_gridlock: {
    sighted: [
      'Tickets. TICKETS. You are travelling without a ticket, and the penalty... is the journey.',
      'Every train on your world ran through me eventually. None of them ever left. Platform one. For you.',
    ],
    bloodied: [
      'You DENT me? I have swallowed BRIDGES. I have eaten TIMETABLES.',
      'That is fine. That is FINE. Rail replacement service will now operate. The service is teeth.',
    ],
    death: [
      'Finally... it is... moving...',
      'End of... the line... mind the gap... between me... and everything...',
    ],
  },
  boss_curator: {
    sighted: [
      'Right on schedule. Your case is prepared. Climb in yourself, or be arranged — the placard is printed either way.',
      'Welcome to your retrospective. Attendance tonight: everyone you ever lost. They are not impressed yet.',
    ],
    bloodied: [
      'Mind the glass. Mind the GLASS. Some of these pieces are irreplaceable — you would know, you lost them the first time.',
      'Vandal. I curated you a beautiful ending and you are getting fingerprints on it.',
    ],
    death: [
      'The collection... unlabelled... they will forget where everything... goes...',
      'Keep the exhibits. They were always... yours...',
    ],
  },
  boss_showrunner: {
    sighted: [
      'There you are. Nine floors of footage and you still have not found your light. Stand there. No — there. Perfect. Action.',
      'I greenlit your whole run, you know. The rat on floor one? Mine. The timer? Mine. This conversation? Also mine.',
    ],
    bloodied: [
      'Good! GOOD! Keep that energy — no notes — well, one note — you are hurting the wrong one of us.',
      'This is the third act. I wrote it. I just did not write you getting this far into it.',
    ],
    death: [
      'Oh. A twist ending. I... did not... approve that...',
      'Roll credits... roll the credits... somebody... cut to the wide shot...',
    ],
  },
};

// ----------------------------------------------------------------- the shop

/** Pergo's lines, drawn by situation. Bopcas are canon; Pergo is ours. */
export const BOPCA_LINES = {
  greeting: [
    'Welcome, welcome, crawler! Food is hot, beds are clean, and I am contractually delighted to see you.',
    'A live one! Come in, come in. The last party through here tipped in teeth, so you are already my favourite.',
    'In, in, quickly — nothing follows you past my door. Borant is very firm about that, and about almost nothing else.',
    'Oh, wonderful, a customer with all their limbs. Browse! Rest! Please do not ask me about the deeper floors; they take it out of my pay.',
  ],
  deepGreeting: [
    'You are still alive? Down HERE? Either you are very good or the show is saving you for something. Buy a potion either way.',
    'This deep, my prices go up and my questions go away. Welcome back, crawler.',
  ],
  purchase: [
    'Sold! No refunds, no returns, and thank you for shopping somewhere the monsters cannot reach.',
    'A wise purchase. Or a desperate one. From my side of the counter they ring up the same.',
    'Pleasure doing business! If you die, do it far from the shop, hm? The smell gets into the stock.',
  ],
  sale: [
    'I will take it off your hands. Somebody upstairs collects these. I am not permitted to say which direction I mean by upstairs.',
    'Hmm. Dented. Haunted, possibly. I will price it as vintage.',
  ],
  broke: [
    'Ah — no, no. Your gold is imaginary and my patience is regulated by contract. Come back richer.',
    'That costs more than you have. The audience loves an underdog. Borant does not extend them credit.',
  ],
} as const;

export type BopcaSituation = keyof typeof BOPCA_LINES;

// ----------------------------------------------------------- the after-show

/** Odette's interest picks up every time you kill a boss on camera. */
export const ODETTE_LINES: string[] = [
  'Darling, that was television. When you tire of not dying, After Hours has a chair with your name on it. The chair is very comfortable. The questions are not.',
  'Odette here. I have hosted this show since before your planet had cameras, and that, sweetheart, was a highlight reel all by itself.',
  'My producers just fell over themselves. Kill another one like that and I will have to invent a new segment for you.',
];

/**
 * The System's dispatches about the rest of the season. The Royal Court of
 * Princess Donut is this season's headline party — the player shares a
 * broadcast with them, never a floor.
 */
export const ELSEWHERE_LINES: string[] = [
  'Elsewhere on the broadcast: the Royal Court of Princess Donut has destroyed another borough. Insurance does not exist anymore, which is fortunate for everyone involved.',
  'Season update: the cat is still the favourite. Her human remains barefoot, profane, and statistically unkillable. Viewers are asked to stop mailing him shoes.',
  'In other news, the Royal Court of Princess Donut has offended a city boss, a talk show host, and an entire mercantile guild. Ratings have never been higher.',
  'A reminder that you share this season with a show cat whose audience is larger than your species. No pressure.',
  'Elsewhere in the dungeon: something on the fourth floor exploded. Officially, no comment. Unofficially, it was probably him again.',
];
