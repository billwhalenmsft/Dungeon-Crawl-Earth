# Dungeon Crawler Earth

Every building on the planet came down at once. What's underneath is a dungeon,
the dungeon is being broadcast to an audience you will never see, and you are
the entertainment.

A turn-based roguelike, inspired by the *Dungeon Crawler Carl* books, where the
point isn't just to survive nine floors — it's to be worth watching while you do
it. **The System narrates your run out loud.** Runs in the browser. No install,
no account, no server.

![The class selection ceremony](docs/screenshot-ceremony.png)

## Play it

```bash
npm install
npm run dev          # http://localhost:5173
```

Or build a static bundle you can host anywhere:

```bash
npm run build && npm run preview
```

## The System talks

The narration is read aloud. Floor intros, achievements, sponsor spots, boss
reveals and the collapse warning are all voiced, and the System has opinions
about how you are playing.

It uses your browser's built-in speech engine, so there is no API key, no
network round trip and no audio to download — it works offline and starts
instantly. Press <kbd>m</kbd> in game to change the voice, adjust it, or switch
it off entirely.

The sim decides what counts as the System *speaking* versus the interface giving
you a hint, so `Stairs down. [>] to descend.` stays silent while
`Floor three. Retail. Statistically the most popular floor with viewers, and the
least popular with crawlers.` does not.

## One narrator, every part

The game has a cast now, voiced the way the audiobooks do it: one narrator
performing every character in a different register. Each speaker is the same
engine voice you chose, re-pitched and re-paced into someone else — which is
also the only approach that works on a device with a single installed voice.

- **The System** — flat, low, unhurried. Your narrator.
- **The Announcer** — brighter and faster. Reads the sponsor spots.
- **Sixth** — the safe-room proprietor. Reedy, quick, friendly in a way that
  makes you count your fingers. Greets you, comments on your purchases, and
  declines to extend credit.
- **The four bosses** — each with a first-person entrance line, a mid-fight
  line when bloodied, and last words. Gridlock idles at the very bottom of the
  engine's range; the Curator is light, brisk and dreadfully polite.

Dialogue is attributed in the log like a script (`Sixth — "Welcome in…"`) but
the voice never reads the attribution — it just performs the character. Press
<kbd>m</kbd> for the cast list, where every character can be auditioned.

![The cast panel](docs/screenshot-cast.png)

**Every sound in the game is synthesised in the browser.** There are no audio
files — hits, crits, loot chimes, the level-up fanfare and the per-floor
ambient drone are all built from oscillators at runtime, and the drone pitches
down as you descend.

## Class selection is a ceremony

Twice a run the screen goes dark and the System addresses you directly, text
typing out as it speaks.

**At the start**, it assigns a *provisional* class — one of four.

**On floor three**, it interrupts your descent, cites your kill count and your
audience, and makes it permanent. Each class opens into two designations with
their own signature skill, and the choice can't be undone. Hovering an option
makes the System pitch it to you.

| Class | Becomes |
| --- | --- |
| Scrapyard Brawler | **Wrecking Crew** — hit rooms, not people · **Bloodsport** — make it last |
| Signal Witch | **Broadcast Tyrant** — own the feed · **Static Saint** — refuse to die, loudly |
| Feral Handler | **Apex Predator** — nothing here is faster · **Snare Artist** — let the floor do it |
| Grave Comedian | **Headliner** — you are the show · **Heckler** — ruin their concentration |

The run is genuinely paused until you answer — the simulation refuses every
other action while a choice is pending.

![A platinum loot box](docs/screenshot-lootbox.png)

## What's in it

**Nine hand-authored floors**, each procedurally generated fresh from your seed —
The Basement, The Drowned Mall, The Server Farm, The Museum of You, and the
Green Room at the bottom, where something has been handed your file and a budget.
Four bosses along the way. Past floor nine the dungeon keeps going, unscripted.

**Four classes and eight designations**, each a different answer to *how do you
make an alien audience care about you* — see above.

**Viewers are a currency.** Critical hits, showy skills, boss kills and
near-death moments raise your audience. A bigger audience rolls better loot and
unlocks sponsors who pay you in gold, gear and permanent stat bumps. Playing
*well* and playing *entertainingly* are two different strategies, and the game
pays out on both.

**Loot boxes** in five tiers, with rarity scaling and random affixes — a Mic
Stand of the Deep Floors hits differently than a Mic Stand. **Achievements**
broadcast live, each with a payout. **A floor collapse timer** that means you can
never fully clear a floor at your leisure, paired with a floor-clear XP bonus so
that descending is progress rather than retreat.

## Controls

| Key | Does |
| --- | --- |
| Arrows / WASD | Move, or attack what's in the way |
| Y U B N | Diagonals |
| `.` / Space | Wait a turn |
| `1`–`9` | Use a skill (aim with the mouse, Esc cancels) |
| `g` | Pick up |
| `>` | Take the stairs |
| `i` `c` `k` `v` `b` | Inventory, character, skills, achievements, trade |
| `m` | Audio — the System's voice, effects, atmosphere |
| `?` | Full controls and tactics |
| Click a tile | Step toward it |

## How it's built

```
src/core/     the simulation — no DOM, no browser APIs, fully deterministic
  rng.ts        seeded PRNG; every random decision goes through it
  map/          BSP generation, shadowcasting FOV, Dijkstra pathfinding
  data/         floors, monsters, items, skills, classes, specializations,
                achievements, and everything the System says
  sim/          combat, loot, statuses, AI, the turn scheduler, the Showrunner
src/client/   everything DOM-side
  audio/        speech narration, synthesised SFX, per-floor ambience
  render/       canvas renderer and effects
  ui/           HUD, panels, cinematics, the class ceremony
scripts/      balance probe and browser smoke test
tests/        106 tests over the core, the narrator and the cast
```

The split is load-bearing, not cosmetic. `src/core` never touches `document` or
`window`, takes all its randomness from a seeded RNG, and serializes to plain
JSON. That's what lets the same simulation run headless in tests, drive the
balance probe, and — when multiplayer arrives — run on a server as the
authority without a rewrite. See [docs/ROADMAP.md](docs/ROADMAP.md).

The renderer is glyph-based with per-tile lighting falloff. That's a deliberate
choice, not a placeholder: it means content is authored in data files rather
than in an art pipeline, so adding a monster is four lines instead of a sprite
sheet.

## Working on it

```bash
npm test            # 106 tests: determinism, map connectivity, FOV symmetry,
                    # combat maths, loot bounds, save/load fidelity, the
                    # ceremony gate, what the System is allowed to say, and
                    # the cast — every character voiced, every boss's beats
npm run typecheck
npm run balance     # headless autopilot across all four classes
npm run smoke       # drives the real UI in Chromium: ceremony, descent, loot,
                    # panels, collapse — and checks narration reaches the
                    # speech engine. Fails on any console error.
```

`npm run balance` is the tool that shaped the difficulty curve. It plays 20 runs
per class with an autopilot and reports depth reached, win rate and a death
table. Current numbers are in [docs/DESIGN.md](docs/DESIGN.md#balance).

In a live run, `window.dce` is the app: `window.dce.currentGame` is the
simulation, and `window.dce.refresh()` re-renders after you poke at it.

## Notes

All content here is original. The books are the inspiration for the *premise* —
televised dungeon, sardonic AI, loot boxes, achievements as spectacle — but every
floor, monster, item, class and line of narration was written for this project.

Nothing is saved except the run you're on, in `localStorage`. Die and it's gone.
Audio preferences persist separately, so your chosen voice survives a death.

Speech quality depends entirely on the voices your device has installed — this
is the trade-off for not shipping audio or calling out to a service. If your
system has none, the audio panel says so and the game plays on in silence.

MIT licensed.
