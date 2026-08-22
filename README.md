# Dungeon Crawler Earth

Every building on the planet came down at once. What's underneath is a dungeon,
the dungeon is being broadcast to an audience you will never see, and you are
the entertainment.

A turn-based roguelike, inspired by the *Dungeon Crawler Carl* books, where the
point isn't just to survive nine floors — it's to be worth watching while you do
it. Runs in the browser. No install, no account, no server.

![A floor of the dungeon](docs/screenshot-floor.png)

## Play it

```bash
npm install
npm run dev          # http://localhost:5173
```

Or build a static bundle you can host anywhere:

```bash
npm run build && npm run preview
```

## What's in it

**Nine hand-authored floors**, each procedurally generated fresh from your seed —
The Basement, The Drowned Mall, The Server Farm, The Museum of You, and the
Green Room at the bottom, where something has been handed your file and a budget.
Four bosses along the way. Past floor nine the dungeon keeps going, unscripted.

**Four classes**, each a different answer to *how do you make an alien audience
care about you*:

| Class | Play pattern |
| --- | --- |
| **Scrapyard Brawler** | High health, high damage, no plan |
| **Signal Witch** | The dungeon is televised, so there's ammunition everywhere |
| **Feral Handler** | Fast, mobile, very hard to corner |
| **Grave Comedian** | Pure showmanship — gains audience faster than anyone |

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

![A platinum loot box](docs/screenshot-lootbox.png)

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
| `?` | Full controls and tactics |
| Click a tile | Step toward it |

## How it's built

```
src/core/     the simulation — no DOM, no browser APIs, fully deterministic
  rng.ts        seeded PRNG; every random decision goes through it
  map/          BSP generation, shadowcasting FOV, Dijkstra pathfinding
  data/         floors, monsters, items, skills, classes, achievements, barks
  sim/          combat, loot, statuses, AI, the turn scheduler, the Showrunner
src/client/   everything DOM-side — canvas renderer, HUD, panels, input
scripts/      balance probe and browser smoke test
tests/        62 tests over the core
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
npm test            # 62 tests: determinism, map connectivity, FOV symmetry,
                    # combat maths, loot bounds, save/load fidelity
npm run typecheck
npm run balance     # headless autopilot across all four classes
npm run smoke       # drives the real UI in Chromium, fails on console errors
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

MIT licensed.
