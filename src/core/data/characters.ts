/**
 * The cast.
 *
 * Everyone who speaks in the game is registered here: the System, the sponsor
 * announcer, the safe-room proprietor, and the bosses. Dialogue lives in the
 * core because *what* a character says is fiction, not presentation — the
 * client only decides what they sound like.
 *
 * Log entries carry a `speaker` id from this registry; the audio layer maps
 * each id to a distinct voice treatment, audiobook-style: one narrator, many
 * voices.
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
    name: 'The System',
    billing: 'Your narrator. Unsympathetic. Contractually present.',
    voiceNote: 'Flat, low, unhurried. Reads your death like a schedule change.',
    sample:
      'Floor three. Retail. Statistically the most popular floor with viewers, and the least popular with crawlers.',
  },
  {
    id: 'announcer',
    name: 'The Announcer',
    billing: 'Reads the ad breaks. Loves every product equally and none of them.',
    voiceNote: 'Brighter and faster than the System. Permanently mid-smile.',
    sample:
      'This descent is brought to you by Grub and Co. Nutritional Paste. Grub and Co. — it is technically food!',
  },
  {
    id: 'sixth',
    name: 'Sixth',
    billing: 'Safe-room proprietor. Calls himself Sixth. Declines to say of what.',
    voiceNote: 'Quick, reedy, friendly in a way that makes you count your fingers.',
    sample:
      'Welcome in, welcome in! No biting in here, that is the one rule. Everything else is negotiable.',
  },
  {
    id: 'boss_fountain',
    name: 'The Fountain',
    billing: 'Floor three. Has been collecting wishes. Would like to discuss terms.',
    voiceNote: 'Slow, deep, wet. Every sentence arrives like it rose from the bottom.',
    sample: 'You threw a coin in me once. I have not forgotten what you asked for.',
  },
  {
    id: 'boss_gridlock',
    name: 'Gridlock',
    billing: 'Floor five. Nine highways of stationary traffic, fused and furious.',
    voiceNote: 'Deepest voice in the show, ground out slowly, idling between words.',
    sample: 'Merge. MERGE. You will all get where you are going. Nowhere. Together.',
  },
  {
    id: 'boss_curator',
    name: 'The Curator',
    billing: 'Floor seven. Runs the Museum of You. Has already labelled your case.',
    voiceNote: 'Light, precise, dreadfully polite. Faster than comfort allows.',
    sample: 'Please do not bleed on the exhibits. You are the exhibits.',
  },
  {
    id: 'boss_showrunner',
    name: 'The Showrunner',
    billing: 'Floor nine. Has your file, your ratings, and a budget.',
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
      'STOP. You are in MY lane. Every lane. Is my lane.',
      'Nine highways I ate, and still they honked. Do you want to hear it? The honking?',
    ],
    bloodied: [
      'You DENT me? I have swallowed BRIDGES.',
      'That is fine. That is FINE. I contain nine thousand airbags and NONE of them deployed for me.',
    ],
    death: [
      'Finally... it is... moving...',
      'Green... the light is... green...',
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

/** Sixth's lines, drawn by situation. Original character, original voice. */
export const SIXTH_LINES = {
  greeting: [
    'Welcome in, welcome in! No biting in here, that is the one rule. Everything else is negotiable.',
    'A live one! Come in, sit, browse. The last three customers left in buckets, so you are already my favourite.',
    'Ah, a crawler with money. Or a crawler with hope. I accept exactly one of those.',
    'In, in, quickly — nothing follows you past my door. Professional courtesy between monsters, you understand.',
  ],
  deepGreeting: [
    'You are still alive? Down HERE? Either you are very good or the show is saving you for something. Buy a potion either way.',
    'This deep, my prices go up and my questions go away. Welcome back.',
  ],
  purchase: [
    'Sold! No refunds, no returns, no telling the audience where you got it.',
    'A wise purchase. Or a desperate one. From my side of the counter they ring up the same.',
    'Pleasure doing business. If you die, do it far from the shop, hm? The smell gets into the stock.',
  ],
  sale: [
    'I will take it off your hands. Someone upstairs collects these. Do not ask which direction I mean by upstairs.',
    'Hmm. Dented. Haunted, possibly. I will price it as vintage.',
  ],
  broke: [
    'Ah — no, no, your gold is imaginary and my patience is not. Come back richer.',
    'That costs more than you have. The audience loves an underdog. I do not extend them credit.',
  ],
} as const;

export type SixthSituation = keyof typeof SIXTH_LINES;
