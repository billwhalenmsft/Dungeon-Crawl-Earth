# Late Checkout

A first-person action game that runs in a browser tab. You came to fix the lift at the Grand Meridian. It has gone past the last basement, and the staff would like a word.

![The staff of the Grand Meridian, in the lobby](screenshot.png)

An original world: its name, characters, art, music and script were made for this project. It shares a repository with the turn-based fan game in the parent folder and nothing else.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # dist/index.html, one self-contained file
```

## Playing

| Key | Does |
| --- | --- |
| WASD, mouse | Move and aim |
| Left click | Fire |
| Right click or F | Spanner. Hits hard, and sends projectiles back |
| Shift | Dash (briefly untouchable) |
| Space, twice | Double jump |
| Q | Throw the service bell: stuns, then bursts |
| 1 2 3 or wheel, R | Weapons, reload |

Gamepads and touch work too. Four floors, a boss, then the hotel keeps going. Kills in quick succession raise your rating with the guests in the opera boxes, who tip; tips buy extra upgrades in the lift.

## How it works

There are no image, model or sound-effect files. Everything except two voices is computed when the page loads.

- `engine/lightvolume.ts` bakes every lamp into a 3D texture with real occlusion, a dominant direction and one bounce. Walls, enemies, the weapon in your hand and the haze all sample it, so light count costs nothing at runtime.
- `engine/render.ts` HDR pipeline: planar floor reflections, haze ray-marched through that volume, bloom, film grade. Drops resolution, then features, to hold frame rate.
- `engine/textures.ts`, `engine/builder.ts` procedural PBR surfaces and vertex-coloured geometry.
- `engine/audio.ts` synthesised effects, and a house band that follows the fight and switches to a waltz for the boss.
- `game/world.ts` 2.5D collision and a shared flow field for everything on foot.
- `game/floors.ts` the floors as data; `game/enemies.ts`, `game/player.ts`, `game/game.ts` the fight.

## Tools

- `tools/bot.js` a playtest bot that runs the real simulation about 40 times faster than real time. It found three progression bugs and set the difficulty.
- `tools/play.mjs`, `tools/view.mjs` headless screenshots (need Playwright).
- `tools/voices.py` renders `tools/lines.json` with Kokoro-82M stock voices (Apache-2.0). No real person is imitated.
