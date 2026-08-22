/**
 * Browser smoke test: boots the built game, walks it through the paths that
 * only exist in the DOM layer (title -> run -> descent -> loot reveal ->
 * panels -> collapse) and fails on any console error.
 *
 *   npm run build && npm run preview &   # or: npm run smoke
 *
 * Screenshots land in shots/ and are handy for eyeballing a UI change.
 */
import { chromium } from 'playwright';

const PORT = process.env.SMOKE_PORT ?? '4173';
const BASE = `http://localhost:${PORT}/`;
const errors = [];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !t.includes('ERR_CONNECTION') && !t.includes('404')) errors.push(t); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
await page.fill('#seed-input', 'showtime');
await page.click('.class-card[data-class="comedian"]');
await page.waitForTimeout(400);

// Reveal the whole floor so the screenshot shows real level geometry.
await page.evaluate(() => {
  const g = window.dce.currentGame;
  g.map.explored.fill(1);
  window.dce.refresh();
});
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/04-floor-revealed.png' });

// Drive several floors down through the real API and check the UI keeps up.
const trace = await page.evaluate(async () => {
  const app = window.dce;
  const g = app.currentGame;
  const out = [];
  for (let d = 0; d < 4; d++) {
    g.player.x = g.stairs.x; g.player.y = g.stairs.y;
    g.refreshFov();
    g.descend();
    g.player.hp = 9999; g.player.mp = 9999;
    app.refresh();
    out.push({ depth: g.depth, theme: g.theme.name, monsters: g.monsters.filter(m=>m.alive).length, timer: g.collapseTimer });
  }
  return out;
});
console.log('descent:', JSON.stringify(trace));
await page.waitForTimeout(300);
await page.evaluate(() => { window.dce.currentGame.map.explored.fill(1); window.dce.refresh(); });
await page.waitForTimeout(200);
await page.screenshot({ path: 'shots/05-floor5.png' });

// Loot box reveal overlay
await page.evaluate(() => { window.dce.currentGame.openLootBox('platinum'); window.dce.refresh(); });
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/06-lootbox.png' });
const revealVisible = await page.evaluate(() => !document.getElementById('reveal').classList.contains('hidden'));
await page.keyboard.press('Escape');

// Inventory with real loot in it
await page.keyboard.press('i');
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/07-inventory.png' });
await page.keyboard.press('Escape');

// Character sheet after levelling
await page.evaluate(() => { const g = window.dce.currentGame; g.player.unspentPoints = 4; window.dce.refresh(); });
await page.keyboard.press('c');
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/08-character.png' });
await page.keyboard.press('Escape');

// Collapse state visuals
await page.evaluate(() => { const g = window.dce.currentGame; g.collapseTimer = 0; g.playerWait(); window.dce.refresh(); });
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/09-collapse.png' });

console.log('revealVisible:', revealVisible);
await browser.close();

if (errors.length > 0) {
  console.error('FAILED — console errors:\n' + errors.join('\n'));
  process.exit(1);
}
if (!revealVisible) {
  console.error('FAILED — the loot box reveal never appeared.');
  process.exit(1);
}
console.log('smoke: clean');
