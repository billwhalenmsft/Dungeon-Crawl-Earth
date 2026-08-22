/**
 * Headless balance probe.
 *
 *   npx vite-node scripts/balance.ts        (or: npm run balance)
 *
 * Plays N runs per class with a competent autopilot and reports how deep it
 * gets, how often it wins, and what killed it. The bot has perfect information
 * and never panics, so treat its win rate as an upper bound on a human's —
 * what matters is that the four classes land in the same band and that no
 * single cause dominates the death table.
 */
import { Game } from '../src/core/sim/game';
import { dijkstraMap, stepDownhill, stepUphill } from '../src/core/map/pathfind';
import { chebyshev, hasLineOfSight } from '../src/core/map/fov';
import { derive } from '../src/core/sim/stats';
import { getSkill } from '../src/core/data/skills';
import type { Actor } from '../src/core/types';

const score = (m: any) =>
  (m?.attack ?? 0) * 1.5 + (m?.defense ?? 0) * 1.5 + (m?.maxHp ?? 0) / 3 + (m?.maxMp ?? 0) / 5 + (m?.speed ?? 0) / 6;

/** A competent-player bot: manages resources, uses skills, fights in doorways. */
function autoplay(game: Game, maxActions: number, specPick = 0) {
  let actions = 0;
  while (!game.over && actions < maxActions) {
    actions++;
    const p = game.player;

    // Answer the floor-three ceremony, alternating between the two designations
    // across runs so the probe measures both branches rather than only the first.
    if (game.pendingSpecialization) {
      const pick = game.pendingSpecialization[specPick % game.pendingSpecialization.length];
      game.chooseSpecialization(pick);
      continue;
    }
    const stats = derive(p);
    const hpFrac = p.hp / stats.maxHp;
    const near = game.monsters.filter((m) => m.alive && chebyshev(m.x, m.y, p.x, p.y) <= 6);
    const adj = near.filter((m) => chebyshev(m.x, m.y, p.x, p.y) === 1);

    // --- survival ---
    if (hpFrac < 0.45) {
      const healSkill = p.skills.find((s) => {
        const d = getSkill(s);
        return d?.targeting === 'self' && d.power && (p.cooldowns[s] ?? 0) === 0 && p.mp >= d.mpCost;
      });
      if (healSkill && game.useSkill(healSkill).ok) continue;
      const potion = p.inventory
        .filter((i) => i.kind === 'consumable' && i.effect?.type === 'heal')
        .sort((a, b) => (a.effect as any).amount - (b.effect as any).amount)[0];
      if (potion) { game.useItem(potion.id); continue; }
    }

    // --- gear up when nothing is on top of us ---
    if (adj.length === 0) {
      const better = p.inventory.find((i) => i.slot && i.mods && score(i.mods) > score(p.equipment[i.slot!]?.mods));
      if (better) { game.equipItem(better.id); continue; }
      const box = p.inventory.find((i) => i.kind === 'lootbox');
      if (box) { game.useItem(box.id); continue; }
    }

    // --- shop ---
    if (game.inSafeRoom && game.shop.length > 0) {
      const buyable = game.shop.find((i) => p.gold >= Math.round(i.value * 1.6));
      if (buyable) { game.buy(buyable.id); continue; }
    }

    // --- spend level-up points into the class's best attribute ---
    if ((p.unspentPoints ?? 0) > 0) {
      const pref: Record<string, any> = { scrapper: 'str', signal_witch: 'int', handler: 'dex', comedian: 'cha' };
      game.spendAttributePoint(p.level % 3 === 0 ? 'con' : pref[p.defId]);
      continue;
    }

    // --- combat ---
    const target: Actor | undefined = adj[0] ?? near.find((m) => hasLineOfSight(game.map, p.x, p.y, m.x, m.y));
    if (target) {
      // Prefer an offensive skill that is up and affordable.
      const usable = p.skills
        .map((id) => ({ id, def: getSkill(id)! }))
        .filter(({ id, def }) => def && def.power && def.targeting !== 'self' && (p.cooldowns[id] ?? 0) === 0 && p.mp >= def.mpCost)
        .sort((a, b) => (b.def.power ?? 0) - (a.def.power ?? 0));
      let usedSkill = false;
      for (const { id, def } of usable) {
        const dist = chebyshev(p.x, p.y, target.x, target.y);
        if (def.targeting === 'melee' && dist > 1) continue;
        if (def.targeting === 'ranged' && dist > (def.range ?? 5)) continue;
        if (def.targeting === 'blast' && !def.range && dist > (def.radius ?? 1)) continue;
        if (game.useSkill(id, { x: target.x, y: target.y }).ok) { usedSkill = true; break; }
      }
      if (usedSkill) continue;
      if (adj.length > 0) {
        const t = adj[0];
        game.playerMove(t.x - p.x, t.y - p.y);
        continue;
      }
      // Outnumbered at range: back off so they come one at a time.
      if (near.length >= 3 && hpFrac < 0.6) {
        const field = dijkstraMap(game.map, near.map((m) => ({ x: m.x, y: m.y })));
        const away = stepUphill(game.map, field, p.x, p.y, (x, y) => !!game.actorAt(x, y));
        if (away) { game.playerMove(away.x - p.x, away.y - p.y); continue; }
      }
    }

    if (game.groundAt(p.x, p.y).length > 0) { game.pickUp(); continue; }
    if (game.onStairs) { game.descend(); continue; }

    const field = dijkstraMap(game.map, [game.stairs]);
    const step = stepDownhill(game.map, field, p.x, p.y, (x, y) => !!game.monsterAt(x, y));
    if (step) game.playerMove(step.x - p.x, step.y - p.y);
    else game.playerWait();
  }
}

const RUNS = Number(process.env.RUNS ?? 20);
const deathReport: Record<string, number> = {};
const deathDepths: number[] = [];

const classes = ['scrapper', 'signal_witch', 'handler', 'comedian'];
const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
for (const cls of classes) {
  const depths: number[] = [], levels: number[] = [], kills: number[] = [], viewers: number[] = [];
  const specs: string[] = [];
  let wins = 0;
  for (let i = 0; i < RUNS; i++) {
    const g = new Game({ seed: `bal-${cls}-${i}`, classId: cls, playerName: 'Bot' });
    g.start();
    let lastAttacker = 'unknown';
    let nearAtDeath = 0;
    g.bus.on((e) => {
      if (e.type === 'attack' && e.target.kind === 'player') lastAttacker = e.attacker.name;
      if (e.type === 'damage' && e.target.kind === 'player' && e.source === 'collapse') lastAttacker = 'THE COLLAPSE';
      if (e.type === 'damage' && e.target.kind === 'player' && e.source === 'status') lastAttacker = 'status effects';
    });
    autoplay(g, 30000, i);
    if (!g.victory) {
      nearAtDeath = g.monsters.filter((m) => m.alive && chebyshev(m.x, m.y, g.player.x, g.player.y) <= 4).length;
      const key = `${lastAttacker} (${nearAtDeath} nearby)`;
      deathReport[lastAttacker] = (deathReport[lastAttacker] ?? 0) + 1;
      deathDepths.push(g.depth);
      void key;
    }
    specs.push(g.player.specialization ?? 'none');
    depths.push(g.showrunner.stats.deepestDepth);
    levels.push(g.player.level);
    kills.push(g.showrunner.stats.kills);
    viewers.push(g.showrunner.viewers);
    if (g.victory) wins++;
  }
  console.log(
    `${cls.padEnd(13)} avgDepth=${avg(depths)} maxDepth=${Math.max(...depths)} avgLvl=${avg(levels)} avgKills=${avg(kills)} wins=${wins}/${RUNS} avgViewers=${Math.round(viewers.reduce((a, b) => a + b, 0) / RUNS).toLocaleString()}`,
  );
  const specCounts = specs.reduce<Record<string, number>>((acc, s2) => ((acc[s2] = (acc[s2] ?? 0) + 1), acc), {});
  console.log(`              designations: ${Object.entries(specCounts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

console.log('\n--- what kills runs ---');
for (const [k, v] of Object.entries(deathReport).sort((a, b) => b[1] - a[1])) console.log(`${String(v).padStart(3)}  ${k}`);
