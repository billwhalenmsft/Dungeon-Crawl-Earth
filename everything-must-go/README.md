# Everything Must Go

A third-person survival role-playing game that runs in a browser tab. Earth missed a payment and has been repossessed. You are lot 4,117, standing in what is left of a town, on a shelf, in a warehouse. Get out before the hammer falls.

![The Merry Fairground, late in the evening](screenshot.png)

An original world: its name, characters, art, music and script were made for this project. It shares a repository with the turn-based fan game in the parent folder and nothing else.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # dist/index.html, one self-contained file
```

## The evening

Make somebody (face, old job, what was in your pocket), or play one of four people who already have opinions. You have twenty minutes on the first level.

- About twenty rival survivors are out there living their own evening. They explore, level up, team up, rob each other and die, whether or not you are watching. Recruit two of them, feed them, or rob them.
- Everything you do is on show. Bidders pay for close calls, style and kindness. Sponsors offer contracts.
- You get better at what you use. At level 4 the Registry offers three classes based on how you have been behaving.
- Ring the bell at the fairground when you think you are ready. The way down is under the boss.

| Key | Does |
| --- | --- |
| WASD, mouse | Move and look |
| Click, hold click or F | Hit, hit hard. Swinging also knocks darts back |
| Hold right click, then click | Aim and shoot |
| Shift, hold Shift, Space | Roll, run, jump |
| E, Q | Use or talk, eat a snack |
| 1 2 3 | Skills |
| V | Show off |
| Tab, M, L, P | Bag, map, leaderboard, choose a perk |
| R, C | Use what you just found, sign a contract |

Gamepads and touch work too. The game saves at the start of each level.

## How it works

There are no image, model or sound-effect files. Everything except the voices is computed when the page loads.

- `engine/render.ts` HDR pipeline: sky lighting, soft shadows, ambient occlusion, light shafts, height fog, bloom, depth of field in conversations. Lowers resolution, then features, to hold frame rate.
- `engine/skin.ts`, `game/human.ts`, `game/creatures.ts` build every body from code as a single skinned mesh, animated by functions, not clips.
- `game/world.ts` terrain, collision and a pathfinder. `game/scenery.ts` the places on it.
- `game/person.ts` is shared by you, your companions and your rivals. `game/rivals.ts` decides what the others do, near and far.
- `game/foes.ts` the creatures and the boss. `game/data.ts` jobs, skills, classes, perks and loot.
- `game/game.ts` the rules. `game/ui.ts` everything on paper.

## Tools

- `tools/voices.py` renders `tools/lines.json` to `src/assets/voice.json` with Kokoro-82M (Apache 2.0) stock voices. No real person is imitated.
- `tools/play.mjs outdir "js" ...` drives the running dev server and takes screenshots. `tools/bot.js` adds `runBot` (plays the game), `walkTest` (walks random routes looking for snags) and `scene` (stages a shot).
- `tools/runs.sh outdir "chef nurse"` plays several full runs side by side. `tools/phone.mjs outdir` checks the phone layouts.
