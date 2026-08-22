# Design notes

## The pitch

You are a crawler on a televised dungeon floor. The interesting tension isn't
"can you kill the monster" — it's that **surviving and entertaining are not the
same goal**, and the game pays out on both.

Three pillars follow from that:

1. **The audience is a resource.** Viewers go up when you do something worth
   watching: a critical hit, a flashy skill, a boss kill, nearly dying. Viewers
   feed loot quality and unlock sponsors. So a safe, boring run is a *poorer*
   run, mechanically, not just aesthetically.
2. **Nothing is yours for long.** The floor collapse timer means you can never
   fully clear a floor at leisure. Every floor is a triage problem: what do you
   grab, what do you fight, what do you walk past.
3. **The System is a character.** The narration is not decoration. It is the
   only voice in the game, it is unsympathetic, and it treats your death as a
   scheduling matter.

## Why a turn-based grid roguelike

It's the genre that can carry the systems the premise demands. Loot with real
depth, an achievement layer, status effects, an audience meter and a countdown
all need a game where the player has time to read state and make a decision.
Real-time action would have meant shipping a thinner version of all of it.

Turn-based also means the simulation is a pure state machine, which is what makes
the deterministic-core architecture (and therefore the multiplayer path) work.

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

Measured with `npm run balance`: 20 runs per class, autopilot with perfect
information about visible monsters, optimal gear swaps and no hesitation. **Treat
its win rate as an upper bound on a human's.**

| Class | Avg depth | Avg level | Wins |
| --- | --- | --- | --- |
| Scrapyard Brawler | 7.0 | 8.7 | 9/20 |
| Signal Witch | 7.5 | 10.7 | 13/20 |
| Feral Handler | 6.8 | 8.8 | 8/20 |
| Grave Comedian | 7.0 | 9.6 | 12/20 |

What's being tuned for isn't a target win rate so much as two shape properties:

- **The four classes land in the same band.** An early pass had the Signal Witch
  at 17/20 against the Scrapper's 7/20, which meant one class was the answer.
- **No single cause dominates the death table.** Deaths are currently spread
  across status effects, four different bosses, five monster types and the
  collapse. When one row owns the table, that's a bug, not a difficulty setting.

Status effects are currently the largest single row, which is legitimate: they
reward carrying cures, and the autopilot never buys any.

## Content

All original. The books supply the *premise* — televised dungeon, sardonic AI
narrator, loot boxes, achievements as spectacle, a countdown that doesn't care.
Every floor, monster, item, class, achievement and line of narration in this repo
was written for it.

Content lives in `src/core/data/` as plain data. Adding a monster is an entry in
`monsters.ts`; adding a skill is an entry in `skills.ts` that `applySkill`
already knows how to interpret. Neither requires touching combat code, which is
the property that makes the game cheap to expand.
