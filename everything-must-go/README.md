# Every Floor Is Worse

A third-person dungeon crawl that runs in a browser tab. Earth failed its inspection. Everybody left was moved downstairs, on live television. You are crawler 4,117. Get to the stairs before the ceiling does.

![Crawler 4,117 and Brenda, on the way to the safe room](screenshot.png)

The genre is the one the Dungeon Crawler Carl books made people love: a death game run as a TV show by somebody who is enjoying it too much. The world, name, characters, art, music, jokes and script are original to this project; no names, characters or text come from the books, and it is not connected with their author or publisher. The folder and save keys keep the first working title, "Everything Must Go".

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # dist/index.html, one self-contained file
```

## The show

Make somebody (face, old job, what was in your pocket), or play one of four people who already have opinions. You have twenty minutes on the first floor before it collapses, from the edges in.

- **Management** runs the dungeon, watches everything and has a remark. There are 50 things it can notice you doing, and most pay out a box: cardboard, tin, brass, velvet, or one marked do not open. Boxes only open in a safe room.
- **Brenda** is a goose. She found you. She bites, honks, collects hats and has a bigger fan club than you.
- **Viewers** go up for close calls, style and kindness. Sponsors offer contracts. Camera drones follow anybody worth watching.
- **About twenty other crawlers** are having their own bad day. They explore, level up, team up, rob each other and die, whether or not you are watching. Recruit two of them, feed them, or rob them.
- **Every monster gets an introduction** the first time you meet it.
- You get better at what you use. At level 4 the Registrar offers three classes based on how you have been behaving.
- Ring the bell at the fairground when you think you are ready. The stairs are under the boss.
- Between floors you are a guest on **Down With Auntie**, hosted by a very large moth. Your answers change how many people are watching, and who comes looking for you.

| Key | Does |
| --- | --- |
| WASD, mouse | Move and look |
| Click, hold click or F | Hit, hit hard. Swinging also knocks darts back |
| Hold right click, then click | Aim and shoot |
| Shift, hold Shift, Space | Roll, run, jump |
| E, Q | Use or talk, eat a snack |
| 1 2 3 | Skills |
| V | Show off |
| Tab, M, L, B, P | Bag, map, leaderboard, boxes, choose a perk |
| R, C | Use what you just found, sign a contract |

Gamepads and touch work too. The game saves at the start of each floor.

## How it works

There are no image, model or sound-effect files. Everything except the voices is computed when the page loads.

- `engine/render.ts` HDR pipeline: sky lighting, soft shadows, ambient occlusion, light shafts, height fog, bloom, depth of field in conversations. Lowers resolution, then features, to hold frame rate.
- `engine/skin.ts`, `game/human.ts`, `game/creatures.ts` build every body from code as a single skinned mesh, animated by functions, not clips.
- `game/world.ts` caverns, tunnels, collision and a pathfinder. `game/scenery.ts` the places on it.
- `game/person.ts` is shared by you, your companions and your rivals. `game/rivals.ts` decides what the others do, near and far.
- `game/foes.ts` the creatures and the boss. `game/data.ts` jobs, skills, classes, perks and loot.
- `game/show.ts` achievements, boxes, interview questions. `game/goose.ts` Brenda. `game/tv.ts` the studio.
- `game/game.ts` the rules. `game/ui.ts` the panels and cards.

## Tools

- `tools/voices.py` renders `tools/lines.json` to `src/assets/voice.json` with Kokoro-82M (Apache 2.0) stock voices. No real person is imitated.
- `tools/play.mjs outdir "js" ...` drives the running dev server and takes screenshots. `tools/bot.js` adds `runBot` (plays the game), `walkTest` (walks random routes looking for snags) and `scene` (stages a shot).
- `tools/runs.sh outdir "chef nurse"` plays several full runs side by side. `tools/phone.mjs outdir` checks the phone layouts.
