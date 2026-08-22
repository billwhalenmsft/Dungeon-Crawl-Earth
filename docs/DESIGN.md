# Design notes

## The pitch

You are a crawler on a televised dungeon floor. The interesting tension isn't
"can you kill the monster" — it's that **surviving and entertaining are not the
same goal**, and the game pays out on both.

Four pillars follow from that:

1. **The audience is a resource.** Viewers go up when you do something worth
   watching: a critical hit, a flashy skill, a boss kill, nearly dying. Viewers
   feed loot quality and unlock sponsors. So a safe, boring run is a *poorer*
   run, mechanically, not just aesthetically.
2. **Nothing is yours for long.** The floor collapse timer means you can never
   fully clear a floor at leisure. Every floor is a triage problem: what do you
   grab, what do you fight, what do you walk past.
3. **The System is a character.** The narration is not decoration. It is the
   only voice in the game, it is unsympathetic, and it treats your death as a
   scheduling matter. It is also *literally* a voice — see below.
4. **Being classified is a ceremony, not a menu.** Twice a run the game stops
   and the System addresses you directly. That beat is the emotional centre of
   the source material, and a dropdown would waste it.

## Why a turn-based grid roguelike

It's the genre that can carry the systems the premise demands. Loot with real
depth, an achievement layer, status effects, an audience meter and a countdown
all need a game where the player has time to read state and make a decision.
Real-time action would have meant shipping a thinner version of all of it.

Turn-based also means the simulation is a pure state machine, which is what makes
the deterministic-core architecture (and therefore the multiplayer path) work.

## The voice

The narration is spoken aloud through the Web Speech API.

**Why the browser's engine rather than a hosted TTS service:** no API key, no
network round trip, no per-word cost, no audio to ship, and it works offline.
The trade-off is real and worth stating plainly — voice quality depends entirely
on what the player's device has installed, and some devices have nothing. The
audio panel says so honestly when that happens, and the game plays on in
silence.

### What is allowed to speak

The log carries two different kinds of line: the narrator's voice
("Floor three. Retail.") and interface hints ("Stairs down. [>] to descend.").
Reading the second kind aloud would be grating and would break the fiction.

That distinction is a question about the fiction, so the *simulation* answers it
rather than the client guessing from wording. Every log line carries a
`narrate` field:

- `false` — interface text, never spoken
- `'ambient'` — combat colour, dropped if the narrator is mid-sentence
- `'normal'` — queues behind whatever is speaking
- `'critical'` — interrupts, for deaths, bosses and floor intros

The client speaks exactly the sentence it displays, so what you read and what
you hear can never drift apart. `tests/narration.test.ts` asserts that no hint
string ever ends up flagged for the voice.

### Making it robust

Speech synthesis is a notoriously flaky API, and the cinematics *await* it, so a
stuck utterance would strand the player on a black screen. Three defences:

- The narrator watchdogs every utterance and force-completes it if the engine
  accepts a line and then goes silent — which headless browsers and some mobile
  engines do.
- Cinematics additionally cap their own wait, so a hung narrator cannot block
  the sequence.
- Chrome silently stops speech after roughly fifteen seconds, so the narrator
  pauses and resumes on a timer to keep long lines intact.

`tests/voice.test.ts` runs the narrator against a fake speech engine and covers
priority handling, queue trimming and the stuck-utterance case specifically.

### The cast

Everyone who talks is registered in `core/data/characters.ts`: the System, the
sponsor Announcer, Sixth the safe-room proprietor, and the four bosses. What a
character says is fiction, so dialogue lives in the core; what they sound like
is presentation, so that lives in the client and the voice pipeline.

**The cast is recorded, not synthesized at runtime.** Every authored cast line
is pre-rendered by `scripts/generate_voices.py` using Piper TTS and a
904-speaker model, with each character cast as a genuinely different speaker.
Casting was done by measurement, not listening: a survey script synthesizes a
test line across the speaker pool, estimates fundamental frequency by
autocorrelation, and characters are assigned registers from the spread —
Gridlock lands at 79 Hz, Sixth at 276 Hz. The two monsters are additionally
pitch-shifted by resampling, which deepens and slows the voice together;
for them that coupling is the direction, not an artefact.

**The System deliberately stays on live browser synthesis.** Two reasons that
line up: its lines are templated with run state (names, numbers, floors), so
they cannot be pre-rendered; and it is an AI in the fiction, so a synthetic
voice is characterisation, not a compromise. The split also avoids the
jarring effect of one voice pipeline impersonating the other — humans sound
human, the machine sounds like a machine.

Clips are looked up by a stable hash of `speaker|text`
(`core/voicehash.ts`), shared between the generation script and the runtime.
Editing a line orphans its clip: the runtime falls back to live synthesis in
the character's register (the treatments in `client/audio/casting.ts` remain
as the fallback and as the System's palette), and a test fails until the
clips are regenerated — dialogue and recordings cannot silently drift apart.

Bosses get three authored beats — entrance, bloodied, last words — triggered
by the sim and delivered in first person, while the System's own taunt line
stays stage direction. Each beat fires exactly once and the fired-state is
saved, so a reload cannot replay an entrance. Sixth reacts to arrivals,
purchases, sales and empty pockets, at ambient priority so rapid trading
never queues a backlog.

On voice likeness: the audiobooks this game draws on are famous for one actor
performing every character. This project borrows the *technique* — one
pipeline, many distinct registers — and none of the performances. No real
person's voice is cloned or imitated; the models are trained on openly
licensed speech corpora (LibriTTS-R, CC BY 4.0).

## Sound

Every sound in the game is synthesised at runtime from oscillators and a shared
noise buffer. There are no audio files.

That is a content-authoring decision as much as a bundle-size one, and it
matches the reasoning behind glyph rendering: a new sound is a function, not a
trip to a sample library. Taking damage and dealing damage use deliberately
different registers — a low, dirty thud versus a bright snap — so you can tell
them apart with your eyes on the HP bar.

The ambient bed is two detuned oscillators through a slow filter sweep, with its
base frequency dropping as you descend, so floor nine sits audibly lower and
heavier than floor one without needing nine audio files. It tightens and rises
when a floor starts to collapse.

## Class selection

Two ceremonies, one component.

**At the start** the System assigns a provisional class. **On floor three** it
interrupts the descent, cites your kill count and your audience, and makes the
choice permanent — each class opens into two designations with a signature
skill.

Floor three is deliberate: it is late enough that the System is reacting to
footage rather than guessing, and early enough that the designation shapes most
of the run.

The gate is enforced in the simulation, not the interface. While
`pendingSpecialization` is set, every player action returns a failure, so the
ceremony cannot be dismissed, clicked past, or lost to a reload — it is saved
and restored mid-choice. Anything that mutates state surfaces it, not just
player actions, so a ceremony can never end up pending with nothing showing it.

Hovering an option makes the System pitch it aloud at `ambient` priority, so
sweeping the mouse across the cards cannot queue a backlog of narration.

Skipping fast-forwards the whole sequence rather than one line at a time, and
carries that intent into the confirmation — a repeat player gets from the title
screen into a run in under two seconds.

## Architecture

The hard rule: **`src/core` never imports from `src/client`, and never touches
`document`, `window`, `Date.now` or `Math.random`.**

Everything random goes through `RNG` (mulberry32), which serializes to a single
integer. Ids come from a counter, not a timestamp. The result is that a seed plus
a list of player inputs fully determines a run — which buys three things:

- **Tests that mean something.** `tests/game.test.ts` runs an autopilot for
  thousands of actions and asserts the sim stayed internally consistent.
- **A balance probe.** `npm run balance` plays 80 full runs and reports a death
  table. That's how the difficulty curve below was found.
- **A server-authoritative multiplayer path** that doesn't need a rewrite.

Events flow one way. The sim emits `GameEvent`s on a bus; the Showrunner,
achievements and the renderer all subscribe. The flavour layer never reaches
into the simulation, so it stays swappable.

### Notable implementation choices

**Dijkstra distance field, not per-monster A\*.** One field is computed per tick
with the player at zero, and every hunting monster reads it downhill. Fleeing
monsters read the same field uphill, for free. A room full of hunters costs
roughly one pathfind, not twenty.

**Recursive shadowcasting for FOV**, chosen over raycasting because it's
symmetric: if you can see a tile, something standing there can see you. Once
ranged monsters shoot from the dark, asymmetric vision is a bug you feel.

**BSP room generation**, chosen because it guarantees connectivity structurally —
every corridor is carved between two sibling subtrees, so no floor can generate
with unreachable stairs. `tests/mapgen.test.ts` holds us to that across 60 seeds.

**Two ceremonies sharing one component**, driven by data rather than bespoke
screens, so adding a third (a floor-six prestige, say) is a config object.

**Diminishing-returns armour** (`damage × (1 − def/(def+45))`). Flat subtraction
makes armour either worthless or invincible; this keeps every point worth
something and never reaches total immunity.

**Energy-based scheduler.** Actors accumulate energy equal to their speed and act
at a threshold, so haste and slow fall out of one mechanism rather than being
special-cased.

## Two clocks

Worth calling out, because getting this wrong was the single biggest balance bug
during development.

`turn` counts **player turns**. `tickCount` counts **scheduler ticks**, and
several of those pass per player turn. The collapse timer, cooldowns and passive
regeneration are all denominated in player turns — the floor gives you N *moves*,
regardless of how fast you happen to be.

The first implementation decremented the collapse timer per tick while the floor
data was authored in player turns, making every floor roughly ten times shorter
than intended. The symptom was a 95% death rate; the balance probe's death table
named the cause immediately (`76 × THE COLLAPSE`), which is the entire argument
for having the probe.

## Balance

Measured with `npm run balance`: 16 runs per class, autopilot with perfect
information about visible monsters, optimal gear swaps, no hesitation and no
misclicks, alternating designations so both branches are sampled.

**Treat its win rate as an upper bound on a human's, and a loose one.** The bot
wins most runs. A person playing this for the first time will not — they will
die somewhere between floors three and five, which is where the numbers put a
player who is still learning the collapse timer.

| Class | Avg depth | Avg level | Wins | Designations sampled |
| --- | --- | --- | --- | --- |
| Scrapyard Brawler | 8.9 | 12.3 | 14/16 | Wrecking Crew 8 · Bloodsport 8 |
| Signal Witch | 8.4 | 12.0 | 13/16 | Broadcast Tyrant 8 · Static Saint 8 |
| Feral Handler | 8.9 | 12.1 | 15/16 | Apex 8 · Snare Artist 8 |
| Grave Comedian | 8.2 | 11.5 | 11/16 | Heckler 8 · Headliner 7 |

Across those 64 runs, 11 deaths spread over 8 distinct causes — two bosses, five
monster types and status effects — with no cause accounting for more than two.

What's being tuned for isn't a target win rate so much as two shape properties:

- **The four classes land in the same band.** An early pass had the Signal Witch
  at 17/20 against the Scrapper's 7/20, which meant one class was the answer.
- **No single cause dominates the death table.** Deaths are currently spread
  across status effects, four different bosses, five monster types and the
  collapse. When one row owns the table, that's a bug, not a difficulty setting.

Status effects are consistently among the largest rows, which is legitimate:
they reward carrying cures, and the autopilot never buys any.

The probe alternates between the two designations across runs, so both branches
of every class are measured rather than only the first one offered.

### The specialisation spike

Adding the floor-three ceremony moved the autopilot's win rate from roughly
10/20 to roughly 17/20 in one change — a designation grants a signature skill,
a large stat bump and a full restore, all at once.

The fix was to make floors four to nine harder rather than to shrink the reward.
The ceremony is the emotional peak of a run; a version of it that does not feel
powerful is not worth stopping the game for. So monster scaling, floor density
and the three back-half bosses were all raised to meet a specialised crawler
instead.

## Content and canon

This became an explicit (unofficial, non-commercial) fan game at the owner's
request. The split we hold: **facts from canon, words from us.** Floor names
and themes, the Borant Corporation, boss ranks, box types, bopca shopkeepers,
Zev's and Odette's roles, and the timing of class selection all follow the
books, verified against the fan wikis. Every actual sentence — dialogue,
narration, item text — is written for this project; nothing is copied from
the books, the audiobooks, or wiki prose.

The player is deliberately *not* Carl. Canon world, original crawler — the
Royal Court of Princess Donut exists in the season's broadcast dispatches,
never on the player's floor, so the game stays out of the books' own story.

Floor seven is a gift: canon says no crawler ever properly explored it, so
that floor's content (and its boss, the Curator) is our invention with a
lampshade on it.

Content lives in `src/core/data/` as plain data. Adding a monster is an entry in
`monsters.ts`; adding a skill is an entry in `skills.ts` that `applySkill`
already knows how to interpret. Neither requires touching combat code, which is
the property that makes the game cheap to expand.
