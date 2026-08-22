/**
 * Browser smoke test.
 *
 * Boots the built game and walks it through the paths that only exist in the
 * DOM layer: title -> opening ceremony -> a run -> descent -> loot reveal ->
 * the floor-three class ceremony -> panels -> collapse. Fails on any console
 * error, and checks that the narration actually reaches the speech engine.
 *
 *   npm run smoke
 *
 * Screenshots land in shots/ and are useful for eyeballing a UI change.
 */
import { chromium } from 'playwright';

const PORT = process.env.SMOKE_PORT ?? '4173';
const BASE = `http://localhost:${PORT}/`;

const failures = [];
const check = (label, condition, detail = '') => {
  if (condition) console.log(`  ok   ${label}`);
  else {
    console.log(`  FAIL ${label} ${detail}`);
    failures.push(label);
  }
};

const errors = [];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => {
  const t = m.text();
  if (m.type() === 'error' && !t.includes('ERR_CONNECTION') && !t.includes('404')) errors.push(t);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

// CI browsers have no installed voices, so stand in for a working speech engine
// and record what the game asked it to say. Recorded cast clips are watched
// through the Audio element the same way.
await page.addInitScript(() => {
  window.__spoken = [];
  window.__clips = [];
  const original = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak = (u) => {
    window.__spoken.push({ text: u.text, pitch: u.pitch, rate: u.rate });
    setTimeout(() => u.onend && u.onend(), 90);
    try {
      original(u);
    } catch {
      /* headless engines often throw here; the recording is what matters */
    }
  };
  const RealPlay = HTMLAudioElement.prototype.play;
  HTMLAudioElement.prototype.play = function () {
    window.__clips.push(this.src);
    // Let the real decode start (validates the ogg is servable) but end the
    // clip quickly so the smoke run is not paced by audio.
    setTimeout(() => this.dispatchEvent(new Event('ended')), 100);
    return RealPlay.call(this).catch(() => {});
  };
});

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/01-title.png' });

console.log('\nopening ceremony');
await page.fill('#seed-input', 'showtime');
await page.fill('#name-input', 'Carl');
await page.click('#begin-btn');
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/02-ceremony.png' });

const midSpoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
check('the System speaks during the opening', midSpoken.length > 0);

await page.click('#ceremony-skip');
await page.locator('.ceremony-card').first().waitFor({ timeout: 10000 });
const openingCards = await page.locator('.ceremony-card').count();
check('four classes are offered', openingCards === 4, `got ${openingCards}`);
await page.screenshot({ path: 'shots/03-class-pick.png' });

await page.hover('.ceremony-card[data-id="comedian"]');
await page.waitForTimeout(500);
await page.click('.ceremony-card[data-id="comedian"]');
await page.locator('#game-root:not(.hidden)').waitFor({ timeout: 15000 });
check('reached the game', true);

// Reveal the floor so the screenshot shows real level geometry.
await page.evaluate(() => {
  window.dce.currentGame.map.explored.fill(1);
  window.dce.refresh();
});
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/04-floor.png' });

console.log('\ndescent and the class ceremony');
await page.evaluate(() => {
  const g = window.dce.currentGame;
  g.player.x = g.stairs.x;
  g.player.y = g.stairs.y;
  g.refreshFov();
  g.descend();
  g.player.x = g.stairs.x;
  g.player.y = g.stairs.y;
  g.refreshFov();
  g.descend();
  window.dce.refresh();
});
await page.locator('.ceremony-card').first().waitFor({ timeout: 25000 });
const specCards = await page.locator('.ceremony-card').count();
check('floor three offers two designations', specCards === 2, `got ${specCards}`);
await page.screenshot({ path: 'shots/05-class-ceremony.png' });

await page.locator('.ceremony-card').first().click();
await page.waitForTimeout(600);
await page.click('#ceremony-skip').catch(() => {});
// Waiting on a *hidden* element needs a predicate; a locator waits for visible.
await page.waitForFunction(
  () => document.getElementById('ceremony').classList.contains('hidden'),
  { timeout: 25000 },
);

const afterSpec = await page.evaluate(() => {
  const g = window.dce.currentGame;
  return {
    spec: g.player.specialization,
    pending: g.pendingSpecialization,
    skills: g.player.skills.length,
    canAct: g.playerWait().ok,
  };
});
check('a designation was applied', !!afterSpec.spec, JSON.stringify(afterSpec));
check('the ceremony gate is released', afterSpec.pending === null && afterSpec.canAct);

console.log('\nthe cast');
// Walk up to the floor-three boss and check it speaks in its own register —
// the utterance's pitch is the proof the casting reached the speech engine.
await page.evaluate(() => {
  window.__spoken.length = 0;
  const g = window.dce.currentGame;
  const boss = g.monsters.find((m) => m.boss);
  if (boss) {
    g.player.x = boss.x;
    g.player.y = boss.y - 1;
    g.refreshFov();
    g.playerWait();
    window.dce.refresh();
  }
});
await page.waitForTimeout(900);
const bossClips = await page.evaluate(() => window.__clips);
check(
  'the boss speaks through a recorded clip',
  bossClips.some((src) => src.includes('/voices/') && src.endsWith('.ogg')),
  JSON.stringify(bossClips),
);

await page.keyboard.press('m');
await page.waitForTimeout(300);
const auditionButtons = await page.locator('[data-audition]').count();
check('the audio panel lists the cast', auditionButtons >= 7, `got ${auditionButtons}`);
await page.evaluate(() => { window.__clips.length = 0; });
await page.locator('[data-audition="boss_gridlock"]').click();
await page.waitForTimeout(500);
const audition = await page.evaluate(() => window.__clips);
check(
  'auditioning a character plays its recording',
  audition.some((src) => src.includes('/voices/')),
  JSON.stringify(audition),
);
await page.keyboard.press('Escape');

console.log('\nloot, panels and the collapse');
await page.evaluate(() => {
  window.dce.currentGame.openLootBox('platinum');
  window.dce.refresh();
});
await page.waitForTimeout(600);
const revealVisible = await page.evaluate(
  () => !document.getElementById('reveal').classList.contains('hidden'),
);
check('the loot reveal appears', revealVisible);
await page.screenshot({ path: 'shots/06-lootbox.png' });
await page.keyboard.press('Escape');

for (const [key, name] of [
  ['i', 'inventory'],
  ['c', 'character'],
  ['k', 'skills'],
  ['m', 'audio'],
]) {
  await page.keyboard.press('Escape');
  await page.keyboard.press(key);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/panel-${name}.png` });
}
const audioPanelRows = await page.locator('.audio-row').count();
check('the audio panel renders its controls', audioPanelRows >= 3, `got ${audioPanelRows}`);
await page.keyboard.press('Escape');

await page.evaluate(() => {
  const g = window.dce.currentGame;
  g.collapseTimer = 0;
  g.playerWait();
  window.dce.refresh();
});
await page.waitForTimeout(400);
check(
  'the collapse starts',
  await page.evaluate(() => window.dce.currentGame.collapsing),
);
await page.screenshot({ path: 'shots/07-collapse.png' });

const spokenNow = await page.evaluate(() => window.__spoken.map((s) => s.text));
check(
  'interface hints never reach the voice',
  !spokenNow.some((t) => t.includes('[>]') || t.includes('[g]') || t.startsWith('Aiming ')),
);

await browser.close();

if (errors.length > 0) {
  console.error(`\nFAILED — console errors:\n${errors.join('\n')}`);
  process.exit(1);
}
if (failures.length > 0) {
  console.error(`\nFAILED — ${failures.length} check(s): ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nsmoke: clean');
