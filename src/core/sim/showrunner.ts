import { ACHIEVEMENTS, emptyRunStats, type RunStats } from '../data/achievements';
import { BARKS, SPONSORS, type SponsorDef } from '../data/barks';
import { getSkill } from '../data/skills';
import type { GameEvent } from '../events';
import type { RNG } from '../rng';
import type { LogTone, Narration } from '../types';

export interface ShowrunnerHooks {
  log: (text: string, tone: LogTone, narrate: Narration) => void;
  /** Grant an achievement/sponsor reward. Implemented by Game. */
  grant: (reward: {
    gold?: number;
    box?: string;
    maxHp?: number;
    maxMp?: number;
    viewers?: number;
  }) => void;
}

/**
 * The audience layer.
 *
 * Viewers are the game's second currency: flashy play raises them, and higher
 * viewership raises loot quality and unlocks sponsors. This is what turns
 * "play well" and "play entertainingly" into two different strategies.
 */
export class Showrunner {
  viewers = 0;
  stats: RunStats = emptyRunStats();
  unlocked = new Set<string>();
  sponsorsTaken = new Set<string>();
  /** Set true when a bark should be suppressed (e.g. during bulk grants). */
  quiet = false;

  private rng: RNG;
  private hooks: ShowrunnerHooks;
  private charisma = 0;
  private lastBark = -99;
  private turn = 0;

  constructor(rng: RNG, hooks: ShowrunnerHooks) {
    this.rng = rng;
    this.hooks = hooks;
  }

  setCharisma(cha: number): void {
    this.charisma = cha;
  }

  /** 0..1-ish luck factor handed to the loot roller. */
  get luck(): number {
    const fromViewers = Math.min(0.6, Math.log10(Math.max(1, this.viewers)) / 12);
    const fromCha = Math.min(0.4, this.charisma * 0.02);
    return fromViewers + fromCha;
  }

  addViewers(delta: number, reason?: string): void {
    if (delta === 0) return;
    // Charisma multiplies viewer gain — the Grave Comedian's whole identity.
    const scaled = delta > 0 ? Math.round(delta * (1 + this.charisma * 0.06)) : delta;
    this.viewers = Math.max(0, this.viewers + scaled);
    if (reason && scaled >= 5000) {
      // A viewer-count readout is a scoreboard update, not the System talking.
      this.hooks.log(`${formatViewers(scaled)} new viewers — ${reason}`, 'system', false);
    }
  }

  handle(event: GameEvent): void {
    switch (event.type) {
      case 'turn':
        this.turn = event.turn;
        this.stats.turns = event.turn;
        this.stats.killsThisTurn = 0;
        // Slow bleed: an audience that is not being entertained wanders off.
        if (event.turn % 15 === 0) this.addViewers(-Math.floor(this.viewers * 0.01));
        break;

      case 'attack': {
        if (event.attacker.kind === 'player') {
          this.stats.damageDealt += event.damage;
          this.stats.biggestHit = Math.max(this.stats.biggestHit, event.damage);
          if (event.crit) {
            this.stats.crits += 1;
            this.addViewers(60 + event.damage * 8);
            this.bark('crit', { damage: String(event.damage) });
          }
        } else {
          this.stats.damageTaken += event.damage;
        }
        break;
      }

      case 'miss':
        if (event.attacker.kind === 'player' && this.rng.chance(0.06)) this.bark('miss', {});
        break;

      case 'kill': {
        if (event.killer.kind !== 'player') break;
        this.stats.kills += 1;
        this.stats.killsThisTurn += 1;
        this.stats.bestKillsInOneTurn = Math.max(
          this.stats.bestKillsInOneTurn,
          this.stats.killsThisTurn,
        );
        if (!event.killer.equipment.weapon) this.stats.unarmedKills += 1;
        if (event.victim.boss) {
          this.stats.bossKills += 1;
          this.addViewers(40000, `you killed ${event.victim.name}`);
          this.bark('killBoss', { target: event.victim.name }, true);
        } else {
          this.addViewers(150 + event.victim.maxHp * 4);
          if (this.rng.chance(0.28)) this.bark('kill', { target: event.victim.name });
        }
        break;
      }

      case 'levelUp':
        this.addViewers(3000, `level ${event.level}`);
        this.bark('levelUp', { level: String(event.level) }, true);
        break;

      case 'skill': {
        this.stats.skillsUsed += 1;
        const skill = getSkill(event.skillId);
        const show = skill?.showmanship ?? 1;
        this.addViewers(show * (80 + event.targets.length * 60));
        if (event.skillId === 'taunt' && this.rng.chance(0.5)) this.bark('taunt', {});
        break;
      }

      case 'consume':
        this.stats.consumablesUsed += 1;
        break;

      case 'equip':
        this.stats.itemsEquipped += 1;
        break;

      case 'boxOpened': {
        this.stats.boxesOpened += 1;
        this.addViewers(900);
        const best = event.items.find((i) => i.rarity === 'legendary' || i.rarity === 'celestial');
        if (best) {
          this.stats.legendariesFound += 1;
          this.addViewers(30000, `a ${best.rarity} drop`);
          this.bark('legendary', {}, true);
        } else {
          this.bark('loot', {});
        }
        break;
      }

      case 'gold':
        if (event.amount > 0) this.stats.goldEarned += event.amount;
        break;

      case 'purchase':
        this.stats.goldSpent += event.cost;
        break;

      case 'descend':
        this.stats.deepestDepth = Math.max(this.stats.deepestDepth, event.depth);
        this.addViewers(2000 + event.depth * 800, `floor ${event.depth}`);
        this.bark('descend', { depth: String(event.depth) }, true);
        break;

      case 'floorCleared':
        this.stats.floorsCleared += 1;
        break;

      case 'collapseWarning':
        this.bark('collapse', { turns: String(event.turnsLeft) }, true);
        break;

      default:
        break;
    }
  }

  /** Called once per player turn with the player's current HP fraction. */
  observeHealth(fraction: number): void {
    this.stats.lowestHpSurvived = Math.min(this.stats.lowestHpSurvived, fraction);
    if (fraction <= 0.25) {
      this.stats.turnsSpentBelowQuarterHp += 1;
      // A dying crawler is compelling television.
      this.addViewers(Math.floor(200 * (1 - fraction)));
      if (fraction <= 0.15 && this.rng.chance(0.12)) {
        this.bark('lowHp', { viewers: formatViewers(this.viewers) }, true);
      }
    }
  }

  /** Check every achievement; returns the ones newly unlocked. */
  checkAchievements(): { id: string; name: string; description: string }[] {
    const unlockedNow: { id: string; name: string; description: string }[] = [];
    for (const def of ACHIEVEMENTS) {
      if (this.unlocked.has(def.id)) continue;
      if (!def.check(this.stats)) continue;
      this.unlocked.add(def.id);
      unlockedNow.push({ id: def.id, name: def.name, description: def.description });
      if (def.reward.viewers) this.addViewers(def.reward.viewers);
      this.hooks.grant(def.reward);
    }
    return unlockedNow;
  }

  /** Returns a sponsor whose viewer threshold was just crossed, if any. */
  checkSponsors(): SponsorDef | null {
    for (const sponsor of SPONSORS) {
      if (this.sponsorsTaken.has(sponsor.id)) continue;
      if (this.viewers < sponsor.minViewers) continue;
      this.sponsorsTaken.add(sponsor.id);
      this.hooks.grant(sponsor.reward);
      return sponsor;
    }
    return null;
  }

  /** Nudge the player if they have been standing around doing nothing. */
  maybeIdleBark(turnsIdle: number): void {
    if (turnsIdle > 0 && turnsIdle % 25 === 0) this.bark('idle', {}, true);
  }

  private bark(key: string, tokens: Record<string, string>, force = false): void {
    if (this.quiet) return;
    // Rate-limit so the System is a presence, not a wall of text.
    if (!force && this.turn - this.lastBark < 4) return;
    const pool = BARKS[key];
    if (!pool || pool.length === 0) return;
    let text = this.rng.pick(pool);
    for (const [token, value] of Object.entries(tokens)) {
      text = text.replaceAll(`{${token}}`, value);
    }
    this.lastBark = this.turn;
    // Forced barks are set pieces and interrupt; the rest is colour that can be
    // dropped if the narrator is mid-sentence.
    this.hooks.log(text, 'system', force ? 'normal' : 'ambient');
  }

  serialize() {
    return {
      viewers: this.viewers,
      stats: this.stats,
      unlocked: [...this.unlocked],
      sponsorsTaken: [...this.sponsorsTaken],
    };
  }

  restore(data: ReturnType<Showrunner['serialize']>): void {
    this.viewers = data.viewers;
    this.stats = { ...emptyRunStats(), ...data.stats };
    this.unlocked = new Set(data.unlocked);
    this.sponsorsTaken = new Set(data.sponsorsTaken);
  }
}

export function formatViewers(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}
