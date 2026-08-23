# Roadmap

What exists today is a complete, winnable single-player game. This is the honest
order to build the rest in, and why.

## Now: v0.2 (shipped)

Nine floors, four classes opening into eight designations, four bosses, loot
boxes with affixes, achievements, sponsors, the audience economy, the collapse
timer, safe-room trading, save and resume.

**Spoken narration** through the browser's speech engine, **synthesised sound
and per-floor ambience** with no audio files, and **two class ceremonies** — a
provisional assignment at the start and a permanent one on floor three.

A recorded cast — the four bosses, a safe-room proprietor and a sponsor
announcer, each a genuinely different neural voice, pre-rendered and shipped
with the game (~1.3 MB). The System stays on live browser synthesis: its lines
are dynamic, and it is a machine.

112 tests, a balance probe, a browser smoke test.

## Next: depth before breadth

The fastest way to make this feel bigger is more *content*, not more *systems* —
the data-driven layout means it's cheap:

- **More floors and a real ending.** Floor nine currently ends the run; the Green
  Room deserves an actual finale rather than a stairwell — and now that
  cinematics exist, it can have one.
- **More ceremonies.** The component is data-driven and reusable. A floor-six
  prestige choice, or a sponsor negotiation you can actually refuse, are both
  config objects rather than new screens.
- **Elite and named monsters.** A prefix/suffix system for monsters mirroring the
  item affixes — a Sponsored Concrete Hound with a viewer bonus attached.
- **Pets and summons.** The Feral Handler's fantasy is still only half
  implemented — its designations lean on speed and control instead. Ally actors
  need a monster-targeting distance field, which is a genuine piece of work
  rather than a data entry.
- **Consumable crafting** at safe rooms, so gold has a second sink.
- **A run history screen** — seeds, deaths, best floors — since runs are already
  fully reproducible from a seed.

## Then: making it feel like a broadcast

The premise has room the current build doesn't use:

- **Sponsor contracts with obligations**, not just payouts. Accept the deal and
  you owe a kill quota, or a floor time, or a specific stupid stunt.
- **A viewer chat feed** in the sidebar, reacting to what you actually did.
- **A bigger cast.** Bosses, Zev, Pergo and Odette are recorded; a new
  character is a data entry, a casting line, and one `npm run voices`. The
  obvious additions from canon: a manager NPC for the player's party, Kevin
  the show host doing floor transitions, and the Desperado Club on floor
  three and below as a place where the season's other crawlers actually
  appear.
- **Higher-grade recordings.** The pipeline is provider-agnostic: the manifest
  of lines is plain JSON, so pointing the generator at a premium TTS (with an
  API key) upgrades the whole cast without touching the game.
- **Reactive narration.** The System currently draws barks from pools. Feeding
  it more run state — your build, your worst moment, what you keep failing at —
  would let it be pointed rather than generic.
- **Rival crawlers** appearing as NPCs on your floor — competing for the same
  loot boxes, sometimes hostile, sometimes not.
- **Directed events**: the show cutting to your floor, doubling viewer gain and
  monster aggression for twenty turns.

## Playing as the Royal Court

The most-wanted future feature: a mode where you play Carl and Princess Donut
themselves. It is deliberately unbuilt, in this order, for one reason — it
stages the author's actual protagonists, so it happens with Matt Dinniman's
explicit blessing or not at all (see [SHARING.md](SHARING.md)).

What it takes technically, when that day comes:

- **Carl** is an unarmed-scaling build (fists and famous feet) with an
  explosives kit — the combat system already supports unarmed kills and blast
  skills, so his loadout is mostly data.
- **Donut** is a charisma monster with Magic Missile — the audience economy
  was practically built for her — but she needs **Mongo**, and a pet requires
  the ally-actor work (a monster-targeting distance field and a faction that
  fights for the player). That is the real engineering line item.
- **Two protagonists** means either an AI-controlled partner or the co-op
  path in the multiplayer section below. Canonically they are inseparable,
  which makes this feature a natural co-op flagship.

## Multiplayer

This is why the architecture is shaped the way it is, and it is deliberately not
started yet — the single-player loop should be good first.

The groundwork is already done. `src/core` is headless, deterministic from a
seed, and serializes to plain JSON, so it runs unchanged under Node. The path:

1. **Authoritative server.** Node process runs `Game`, clients send intents
   (`move`, `useSkill`, `equip`), the server validates and broadcasts state
   deltas. Because the sim is already the only thing that mutates state, this is
   a transport layer, not a refactor.
2. **Co-op first, 2–4 players on a shared floor.** The turn scheduler already
   handles arbitrary actors on an energy queue; a second player is another actor
   with `faction: 'crawler'`. The real work is UX: whose turn is it, and how do
   you keep a turn-based game from stalling on one player's coffee break. A
   per-player action timer is the likely answer — and it's thematically perfect,
   because this dungeon already runs on a clock.
3. **Shared audience.** Viewers become a party resource, and showmanship becomes
   a role someone can specialise into. The Grave Comedian gets much more
   interesting when there's someone else to play off.
4. **Asynchronous competition** before real-time PvP: shared daily seeds,
   leaderboards by depth and by peak audience. Cheap, because runs are already
   reproducible and verifiable from a seed plus an input log.

## Not planned

**Open world.** It was in the original brief and it's worth saying why not: the
tension in this premise comes from the floor timer and forced descent. An open
world removes both. The dungeon should feel like it's pushing you down, not
inviting you to wander.

**Recorded voice acting.** It would sound better than speech synthesis, and it
would also mean shipping audio for every line, re-recording on every text change,
and no narration at all for anything procedural. The current approach reads
whatever the System says, including lines written five minutes ago.

**3D or sprite art.** Glyph rendering is what keeps content authorable in data
files. Losing that trades the game's main strength — cheap, fast content — for a
production pipeline. Better lighting, particles and animation on the existing
renderer would buy most of the same feel for a fraction of the cost.
