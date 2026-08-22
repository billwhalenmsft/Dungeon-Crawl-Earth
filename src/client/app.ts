import { getSkill } from '../core/data/skills';
import { castList, voiceFor } from './audio/casting';
import { getCharacter } from '../core/data/characters';
import { clips } from './audio/clips';
import { audioDirector } from './audio/director';
import { playSfx } from './audio/sfx';
import { narrator } from './audio/voice';
import { Ceremony, openingCeremony, specializationCeremony } from './ui/ceremony';
import type { GameEvent } from '../core/events';
import { chebyshev } from '../core/map/fov';
import { dijkstraMap, stepDownhill } from '../core/map/pathfind';
import { Game } from '../core/sim/game';
import { clearStorage, hasSave, loadFromStorage, saveToStorage } from '../core/sim/save';
import { formatViewers } from '../core/sim/showrunner';
import { derive } from '../core/sim/stats';
import type { Attribute, BoxTier, EquipSlot, Item } from '../core/types';
import { MOVE_KEYS, WAIT_KEYS, isTypingTarget } from './input';
import { Effects } from './render/effects';
import { RARITY_COLORS } from './render/palette';
import { Renderer } from './render/renderer';
import { Hud, type HudElements } from './ui/hud';
import { MessageLog } from './ui/log';
import {
  renderAchievements,
  renderAudio,
  renderBoxReveal,
  renderCharacter,
  renderHelp,
  renderInventory,
  renderShop,
  renderSkills,
  type PanelId,
} from './ui/panels';

interface TargetingState {
  skillId: string;
  range: number;
  radius: number;
  cursor: { x: number; y: number };
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

export class App {
  /** Current run, or null on the title screen. Exposed for the debug handle. */
  get currentGame(): Game | null {
    return this.game;
  }

  /** Re-render every view from the sim. Public so the debug handle can call it. */
  refresh(): void {
    this.sync();
    // Any state change can leave a ceremony pending, not just a player action,
    // so surface it here as well — the sim refuses input until it is answered.
    void this.checkCeremony();
  }

  private game: Game | null = null;
  private renderer: Renderer;
  private effects = new Effects();
  private hud: Hud;
  private messageLog: MessageLog;

  private openPanel: PanelId | null = null;
  private targeting: TargetingState | null = null;
  private hover: { x: number; y: number } | null = null;
  private lastFrame = 0;
  private unsubscribe: (() => void) | null = null;
  private pendingReveal = false;
  private ceremony: Ceremony;
  /** True while a ceremony owns the screen, so input and saves stand down. */
  private ceremonyActive = false;

  constructor() {
    this.renderer = new Renderer($<HTMLCanvasElement>('map-canvas'));
    this.messageLog = new MessageLog($('log'));
    this.hud = new Hud({
      floorName: $('floor-name'),
      floorSub: $('floor-sub'),
      hpBar: $('hp-bar'),
      hpText: $('hp-text'),
      mpBar: $('mp-bar'),
      mpText: $('mp-text'),
      xpBar: $('xp-bar'),
      levelText: $('level-text'),
      goldText: $('gold-text'),
      viewerText: $('viewer-text'),
      turnText: $('turn-text'),
      collapseText: $('collapse-text'),
      statuses: $('statuses'),
      skillBar: $('skill-bar'),
      threats: $('threats'),
    } satisfies HudElements);

    this.ceremony = new Ceremony($('ceremony'));
    // Fetch the recorded-voice manifest early so the cast's first line on any
    // floor plays as a clip rather than falling back to synthesis.
    void clips.load();
    this.bindGlobalEvents();
    this.showTitle();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ------------------------------------------------------------- screens

  private showTitle(): void {
    const screen = $('screen');
    screen.classList.remove('hidden');
    $('game-root').classList.add('hidden');
    audioDirector.stopAll();

    const canContinue = hasSave(window.localStorage);

    screen.innerHTML = `
      <div class="title-wrap">
        <h1 class="title">DUNGEON CRAWLER <span>EARTH</span></h1>
        <p class="tagline">
          The World Dungeon has opened and the Borant Corporation is broadcasting every minute
          of it. Somewhere on this season a cat is outdrawing your whole species.
          You are the entertainment. Try to be worth the airtime.
        </p>
        ${canContinue ? `<button id="continue-btn" class="ghost big">Continue your run</button>` : ''}
        <div class="setup">
          <label>Name <input id="name-input" maxlength="18" value="Crawler" /></label>
          <label>Seed <input id="seed-input" maxlength="24" placeholder="leave blank for random" /></label>
        </div>
        <button id="begin-btn" class="primary big">Begin the descent</button>
        <p class="voice-note" id="voice-note"></p>
        <p class="footnote">
          Turn-based. Nine floors. The System narrates aloud — headphones recommended.
          Press <kbd>?</kbd> in game for controls, or <kbd>m</kbd> to change the voice.
        </p>
        <p class="footnote disclaimer">
          An unofficial, non-commercial fan game set in the world of Matt Dinniman's
          <em>Dungeon Crawler Carl</em>. Not affiliated with or endorsed by the author or his
          publishers. All game text is original.
        </p>
      </div>`;

    const note = $('voice-note');
    note.textContent = narrator.available
      ? 'The System speaks. You can change its voice, or silence it, from the audio panel.'
      : 'Your browser has no speech engine, so the System will stay silent. Everything else works.';

    $('begin-btn').addEventListener('click', () => {
      void this.beginNewRun();
    });

    const continueBtn = document.getElementById('continue-btn');
    continueBtn?.addEventListener('click', () => {
      audioDirector.unlock();
      const restored = loadFromStorage(window.localStorage);
      if (!restored) {
        continueBtn.textContent = 'That save could not be read.';
        return;
      }
      this.startGame(restored, false);
    });
  }

  /** Opening ceremony, then the run. */
  private async beginNewRun(): Promise<void> {
    // Browsers only allow audio to start from a gesture, and this click is it.
    audioDirector.unlock();

    const name = ($('name-input') as HTMLInputElement).value.trim() || 'Crawler';
    const seedInput = ($('seed-input') as HTMLInputElement).value.trim();
    // Only the seed draws on wall-clock entropy; everything downstream is
    // derived deterministically from it.
    const seed =
      seedInput || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

    $('screen').classList.add('hidden');
    this.ceremonyActive = true;
    const classId = await this.ceremony.run(openingCeremony(name));
    this.ceremonyActive = false;

    this.startGame(new Game({ seed, classId, playerName: name }), true);
  }

  private startGame(game: Game, fresh: boolean): void {
    this.unsubscribe?.();
    this.game = game;
    this.effects.clear();
    this.messageLog.reset();
    this.openPanel = null;
    this.targeting = null;

    this.unsubscribe = game.bus.on((event) => this.onGameEvent(event));
    if (fresh) game.start();

    $('screen').classList.add('hidden');
    $('game-root').classList.remove('hidden');
    this.renderer.resize();
    game.refreshFov();

    audioDirector.unlock();
    audioDirector.startFloor(game.depth);
    // A resumed run should not replay its entire backlog of narration.
    if (fresh) audioDirector.resetNarrationCursor([]);
    else audioDirector.resetNarrationCursor(game.log);

    this.sync();
    void this.checkCeremony();
  }

  private showGameOver(): void {
    const game = this.game;
    if (!game) return;
    const stats = game.showrunner.stats;
    const screen = $('screen');
    screen.classList.remove('hidden');

    screen.innerHTML = `
      <div class="title-wrap gameover">
        <h1 class="title ${game.victory ? 'won' : 'lost'}">${game.victory ? 'RUN COMPLETE' : 'YOU DIED'}</h1>
        <p class="tagline">${
          game.victory
            ? 'You cleared the last authored floor. The broadcast is still running. It is always still running.'
            : `The feed cuts to a sponsor. Floor ${game.depth}, turn ${game.turn}.`
        }</p>
        <div class="score-grid">
          <div><label>Deepest floor</label><span>${stats.deepestDepth}</span></div>
          <div><label>Level reached</label><span>${game.player.level}</span></div>
          <div><label>Kills</label><span>${stats.kills}</span></div>
          <div><label>Bosses</label><span>${stats.bossKills}</span></div>
          <div><label>Biggest hit</label><span>${stats.biggestHit}</span></div>
          <div><label>Boxes opened</label><span>${stats.boxesOpened}</span></div>
          <div><label>Final audience</label><span>${formatViewers(game.showrunner.viewers)}</span></div>
          <div><label>Achievements</label><span>${game.showrunner.unlocked.size}</span></div>
        </div>
        <p class="seed-note">Seed: <code>${game.config.seed}</code></p>
        <button id="restart-btn" class="primary big">Crawl again</button>
      </div>`;

    clearStorage(window.localStorage);
    audioDirector.stopAll();
    $('restart-btn').addEventListener('click', () => {
      playSfx('select');
      this.showTitle();
    });
  }

  // ------------------------------------------------------------- events

  /** Translate sim events into visual feedback. Never changes game state. */
  private onGameEvent(event: GameEvent): void {
    const game = this.game;
    if (!game) return;

    audioDirector.handleEvent(event, game);

    switch (event.type) {
      case 'attack': {
        const visible = game.map.isVisible(event.target.x, event.target.y);
        if (!visible) break;
        const toPlayer = event.target.kind === 'player';
        this.effects.addFloater(
          event.target.x,
          event.target.y,
          `${event.crit ? '!' : ''}${event.damage}`,
          toPlayer ? '#ff6b6b' : event.crit ? '#ffd166' : '#f4f4f4',
          event.crit,
        );
        this.effects.addFlash(event.target.x, event.target.y, toPlayer ? '#ff3b3b' : '#ffffff');
        if (toPlayer) this.effects.addShake(event.crit ? 7 : 3);
        else if (event.crit) this.effects.addShake(3);
        break;
      }
      case 'heal':
        if (game.map.isVisible(event.target.x, event.target.y) && event.amount > 0) {
          this.effects.addFloater(event.target.x, event.target.y, `+${event.amount}`, '#7fd8a0');
        }
        break;
      case 'damage':
        if (event.target.kind === 'player') {
          this.effects.addFloater(event.target.x, event.target.y, `${event.amount}`, '#e08a7a');
          if (event.source === 'collapse') this.effects.addShake(9);
        }
        break;
      case 'levelUp':
        this.effects.addFloater(game.player.x, game.player.y, 'LEVEL UP', '#f5d76e', true);
        break;
      case 'kill':
        if (event.victim.boss) this.effects.addShake(12);
        break;
      case 'achievement':
        this.toast(`★ ${event.name}`, event.description, 'achievement');
        break;
      case 'sponsor':
        this.toast(`SPONSOR: ${event.name}`, event.offer, 'sponsor');
        break;
      case 'boxOpened':
        this.showReveal(event.tier, event.items, event.gold);
        break;
      case 'bossSighted':
        this.effects.addShake(10);
        this.toast(event.boss.name.toUpperCase(), 'Boss encounter.', 'danger');
        break;
      case 'gameOver':
        // Let the last frame of feedback land before the summary takes over.
        window.setTimeout(() => this.showGameOver(), 700);
        break;
      default:
        break;
    }
  }

  private toast(title: string, body: string, kind: string): void {
    const host = $('toasts');
    // A floor transition can fire several achievements and a sponsor at once;
    // without a cap they blanket the play area.
    while (host.childElementCount >= 3) host.removeChild(host.firstChild!);
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.innerHTML = `<strong>${title}</strong><span>${body}</span>`;
    host.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('leaving');
      window.setTimeout(() => el.remove(), 400);
    }, 5200);
  }

  private showReveal(tier: BoxTier, items: Item[], gold: number): void {
    const overlay = $('reveal');
    const body = $('reveal-body');
    renderBoxReveal(body, tier, items, gold);
    overlay.classList.remove('hidden');
    this.pendingReveal = true;
    body.querySelector('.reveal-close')?.addEventListener('click', () => this.closeReveal());
  }

  private closeReveal(): void {
    $('reveal').classList.add('hidden');
    this.pendingReveal = false;
  }

  // ------------------------------------------------------------- input

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => {
      this.renderer.resize();
      if (this.game) this.sync();
    });

    window.addEventListener('keydown', (e) => this.onKeyDown(e));

    const canvas = this.renderer.canvas;
    canvas.addEventListener('mousemove', (e) => {
      const tile = this.renderer.screenToTile(e.clientX, e.clientY);
      this.hover = tile;
      if (this.targeting) this.targeting.cursor = tile;
      this.updateTooltip(e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseleave', () => {
      this.hover = null;
      $('tooltip').classList.add('hidden');
    });
    canvas.addEventListener('click', (e) => this.onCanvasClick(e));
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cancelTargeting();
    });

    $('skill-bar').addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('[data-skill]');
      if (button?.dataset.skill) this.beginSkill(button.dataset.skill);
    });

    $('panel-body').addEventListener('click', (e) => this.onPanelClick(e));
    $('panel-body').addEventListener('change', (e) => this.onAudioControl(e));
    $('panel-body').addEventListener('input', (e) => this.onAudioControl(e));

    // The browser fills in its voice list asynchronously, so the audio panel
    // has to be able to repopulate itself after it has already been drawn.
    narrator.onVoicesReady(() => {
      audioDirector.adoptDefaultVoice(narrator.currentVoiceName);
      if (this.openPanel === 'audio') this.renderPanel();
    });
    $('panel-close').addEventListener('click', () => this.closePanel());

    document.querySelectorAll<HTMLElement>('[data-open-panel]').forEach((button) => {
      button.addEventListener('click', () => this.togglePanel(button.dataset.openPanel as PanelId));
    });
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (isTypingTarget(e.target)) return;
    if (this.ceremonyActive) return;
    const game = this.game;

    if (this.pendingReveal) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.closeReveal();
      }
      return;
    }

    if (!game || game.over) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.targeting) this.cancelTargeting();
      else if (this.openPanel) this.closePanel();
      return;
    }

    // Panel toggles work whether or not a panel is already open.
    const panelKeys: Record<string, PanelId> = {
      i: 'inventory',
      c: 'character',
      k: 'skills',
      v: 'achievements',
      b: 'shop',
      '?': 'help',
      '/': 'help',
      m: 'audio',
    };
    const panel = panelKeys[e.key];
    if (panel && !(e.key === 'b' && this.targeting)) {
      e.preventDefault();
      this.togglePanel(panel);
      return;
    }

    if (this.openPanel) return;

    // Skill hotkeys.
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      const skillId = game.player.skills[Number(e.key) - 1];
      if (skillId) this.beginSkill(skillId);
      return;
    }

    if (this.targeting) {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.confirmTargeting();
        return;
      }
      const nudge = MOVE_KEYS[e.key];
      if (nudge) {
        e.preventDefault();
        this.targeting.cursor = {
          x: this.targeting.cursor.x + nudge.dx,
          y: this.targeting.cursor.y + nudge.dy,
        };
        this.sync();
        return;
      }
    }

    const direction = MOVE_KEYS[e.key];
    if (direction) {
      e.preventDefault();
      this.act(() => game.playerMove(direction.dx, direction.dy));
      return;
    }

    if (WAIT_KEYS.has(e.key)) {
      e.preventDefault();
      this.act(() => game.playerWait());
      return;
    }

    switch (e.key) {
      case 'g':
        e.preventDefault();
        this.act(() => game.pickUp());
        break;
      case '>':
        e.preventDefault();
        this.act(() => game.descend());
        break;
      default:
        break;
    }
  }

  private onCanvasClick(e: MouseEvent): void {
    const game = this.game;
    if (!game || game.over || this.ceremonyActive) return;
    const tile = this.renderer.screenToTile(e.clientX, e.clientY);

    if (this.targeting) {
      this.targeting.cursor = tile;
      this.confirmTargeting();
      return;
    }

    const distance = chebyshev(tile.x, tile.y, game.player.x, game.player.y);
    if (distance === 0) {
      this.act(() => (game.groundAt(tile.x, tile.y).length > 0 ? game.pickUp() : game.playerWait()));
      return;
    }
    if (distance === 1) {
      this.act(() => game.playerMove(tile.x - game.player.x, tile.y - game.player.y));
      return;
    }

    // Click-to-path: take a single step toward the target so the player never
    // auto-walks into an ambush they cannot react to.
    if (!game.map.isExplored(tile.x, tile.y) || !game.map.walkable(tile.x, tile.y)) return;
    const field = dijkstraMap(game.map, [tile]);
    const step = stepDownhill(
      game.map,
      field,
      game.player.x,
      game.player.y,
      (x, y) => !!game.monsterAt(x, y),
    );
    if (step) this.act(() => game.playerMove(step.x - game.player.x, step.y - game.player.y));
  }

  private beginSkill(skillId: string): void {
    const game = this.game;
    if (!game || game.over) return;
    const skill = getSkill(skillId);
    if (!skill) return;

    if ((game.player.cooldowns[skillId] ?? 0) > 0) {
      game.addLog(`${skill.name} is still on cooldown.`, 'bad');
      this.sync();
      return;
    }
    if (game.player.mp < skill.mpCost) {
      game.addLog(`Not enough mana for ${skill.name}.`, 'bad');
      this.sync();
      return;
    }

    // Self and melee skills resolve immediately; anything with a range needs aim.
    if (skill.targeting === 'self' || skill.targeting === 'melee') {
      this.act(() => game.useSkill(skillId));
      return;
    }
    if (skill.targeting === 'blast' && !skill.range) {
      this.act(() => game.useSkill(skillId));
      return;
    }

    this.targeting = {
      skillId,
      range: skill.range ?? 5,
      radius: skill.radius ?? 0,
      cursor: this.nearestTargetTile() ?? { x: game.player.x, y: game.player.y },
    };
    game.addLog(`Aiming ${skill.name}. Click a target, or Esc to cancel.`, 'system');
    this.sync();
  }

  private nearestTargetTile(): { x: number; y: number } | null {
    const game = this.game;
    if (!game) return null;
    const visible = game.visibleMonsters;
    if (visible.length === 0) return null;
    let best = visible[0];
    let bestDistance = Infinity;
    for (const monster of visible) {
      const distance = chebyshev(monster.x, monster.y, game.player.x, game.player.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = monster;
      }
    }
    return { x: best.x, y: best.y };
  }

  private confirmTargeting(): void {
    const game = this.game;
    const targeting = this.targeting;
    if (!game || !targeting) return;
    const result = game.useSkill(targeting.skillId, targeting.cursor);
    if (!result.ok) {
      game.addLog(result.reason ?? 'That does not work.', 'bad');
      this.sync();
      return;
    }
    this.targeting = null;
    this.afterAction();
  }

  private cancelTargeting(): void {
    if (!this.targeting) return;
    this.targeting = null;
    this.game?.addLog('Cancelled.', 'plain');
    this.sync();
  }

  /** Run a player action and refresh everything that depends on it. */
  private act(action: () => { ok: boolean; reason?: string }): void {
    const game = this.game;
    if (!game || game.over) return;
    const result = action();
    if (!result.ok && result.reason) game.addLog(result.reason, 'bad');
    this.afterAction();
  }

  private afterAction(): void {
    const game = this.game;
    if (!game) return;
    this.sync();
    if (!game.over) saveToStorage(game, window.localStorage);
    void this.checkCeremony();
  }

  /**
   * The floor-three interruption. The sim refuses player actions while a choice
   * is pending, so this is the only thing that can clear it.
   */
  private async checkCeremony(): Promise<void> {
    const game = this.game;
    if (!game || this.ceremonyActive || !game.pendingSpecialization) return;

    this.ceremonyActive = true;
    this.closePanel();
    narrator.stop();

    const config = specializationCeremony(game.player.name, game.pendingSpecialization, {
      kills: game.showrunner.stats.kills,
      depth: game.depth,
      viewers: formatViewers(game.showrunner.viewers),
    });
    const chosen = await this.ceremony.run(config);
    const result = game.chooseSpecialization(chosen);
    if (!result.ok && result.reason) game.addLog(result.reason, 'bad');

    this.ceremonyActive = false;
    this.sync();
    if (!game.over) saveToStorage(game, window.localStorage);
  }

  // ------------------------------------------------------------- panels

  private togglePanel(id: PanelId): void {
    if (this.openPanel === id) {
      this.closePanel();
      return;
    }
    this.cancelTargeting();
    this.openPanel = id;
    $('panel').classList.remove('hidden');
    this.renderPanel();
  }

  private closePanel(): void {
    this.openPanel = null;
    $('panel').classList.add('hidden');
  }

  private renderPanel(): void {
    const game = this.game;
    if (!game || !this.openPanel) return;
    const body = $('panel-body');
    switch (this.openPanel) {
      case 'inventory':
        renderInventory(game, body);
        break;
      case 'character':
        renderCharacter(game, body);
        break;
      case 'skills':
        renderSkills(game, body);
        break;
      case 'achievements':
        renderAchievements(game, body);
        break;
      case 'shop':
        renderShop(game, body);
        break;
      case 'help':
        renderHelp(body);
        break;
      case 'audio':
        renderAudio(
          {
            ...audioDirector.settings,
            cast: castList(),
            voices: narrator.listVoices(),
            speechAvailable: narrator.available,
          },
          body,
        );
        break;
    }
  }

  /** Live-updating audio controls. Applied and persisted immediately. */
  private onAudioControl(e: Event): void {
    const target = e.target as HTMLElement;
    const key = target.dataset?.audio;
    if (!key) return;

    if (target instanceof HTMLInputElement) {
      if (target.type === 'checkbox') {
        audioDirector.unlock();
        audioDirector.update({ [key]: target.checked } as never);
        if (key === 'ambience' && target.checked && this.game) {
          audioDirector.startFloor(this.game.depth);
        }
        if (key === 'voice' && target.checked) {
          narrator.say('Narration restored.', 'system', 'critical');
        }
      } else if (target.type === 'range') {
        audioDirector.update({ [key]: Number(target.value) } as never);
      }
      return;
    }

    if (target instanceof HTMLSelectElement && key === 'voiceName') {
      audioDirector.update({ voiceName: target.value });
      narrator.stop();
      narrator.say('Voice set. This is how the System will sound.', 'system', 'critical');
    }
  }

  private onPanelClick(e: MouseEvent): void {
    const game = this.game;
    if (!game) return;

    const audition = (e.target as HTMLElement).closest<HTMLElement>('[data-audition]');
    if (audition?.dataset.audition) {
      audioDirector.unlock();
      const character = getCharacter(audition.dataset.audition);
      if (character) {
        narrator.stop();
        narrator.say(character.sample, voiceFor(character.id), 'critical', undefined, character.id);
      }
      return;
    }

    if ((e.target as HTMLElement).closest('[data-audio-test]')) {
      audioDirector.unlock();
      narrator.stop();
      narrator.say(
        'Floor three. Retail. Statistically the most popular floor with viewers, and the least popular with crawlers.',
        'system',
        'critical',
      );
      return;
    }

    const button = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]');
    if (!button) return;

    const act = button.dataset.act!;
    const id = button.dataset.id;

    let result: { ok: boolean; reason?: string } = { ok: false };
    switch (act) {
      case 'equip':
        result = game.equipItem(id!);
        break;
      case 'unequip':
        result = game.unequipSlot(button.dataset.slot as EquipSlot);
        break;
      case 'use':
        result = game.useItem(id!);
        break;
      case 'drop':
        result = game.dropItem(id!);
        break;
      case 'buy':
        result = game.buy(id!);
        break;
      case 'sell':
        result = game.sell(id!);
        break;
      case 'spend':
        result = game.spendAttributePoint(button.dataset.attr as Attribute);
        break;
    }

    if (!result.ok && result.reason) game.addLog(result.reason, 'bad');
    this.sync();
    this.renderPanel();
    if (!game.over) saveToStorage(game, window.localStorage);
  }

  // ------------------------------------------------------------- frame

  private sync(): void {
    const game = this.game;
    if (!game) return;
    this.hud.render(game);
    this.messageLog.render(game.log);
    audioDirector.narrateLog(game.log);
    audioDirector.syncAmbience(game);
    if (this.openPanel) this.renderPanel();
    $('shop-button').classList.toggle('available', game.inSafeRoom && game.shop.length > 0);
    $('stairs-hint').classList.toggle('hidden', !game.onStairs);
  }

  private updateTooltip(clientX: number, clientY: number): void {
    const game = this.game;
    const tooltip = $('tooltip');
    if (!game || !this.hover || !game.map.isVisible(this.hover.x, this.hover.y)) {
      tooltip.classList.add('hidden');
      return;
    }

    const monster = game.monsterAt(this.hover.x, this.hover.y);
    const items = game.groundAt(this.hover.x, this.hover.y);
    const parts: string[] = [];

    if (monster) {
      const stats = derive(monster);
      parts.push(
        `<strong style="color:${monster.color}">${monster.name}</strong>`,
        `<span>${monster.hp} / ${monster.maxHp} HP · ${stats.attack} ATK · ${stats.defense} DEF</span>`,
        monster.attackRange > 1 ? `<span>Ranged (${monster.attackRange})</span>` : '',
        monster.statuses.length > 0
          ? `<span>${monster.statuses.map((s) => s.id).join(', ')}</span>`
          : '',
      );
    }
    for (const entry of items) {
      parts.push(
        `<strong style="color:${RARITY_COLORS[entry.item.rarity]}">${entry.item.name}</strong>`,
      );
    }

    const content = parts.filter(Boolean).join('');
    if (!content) {
      tooltip.classList.add('hidden');
      return;
    }
    tooltip.innerHTML = content;
    tooltip.classList.remove('hidden');
    tooltip.style.left = `${clientX + 16}px`;
    tooltip.style.top = `${clientY + 16}px`;
  }

  private frame(timestamp: number): void {
    const dt = Math.min(0.05, (timestamp - this.lastFrame) / 1000 || 0);
    this.lastFrame = timestamp;

    if (this.game && !$('game-root').classList.contains('hidden')) {
      this.effects.update(dt);
      this.renderer.draw(this.game, this.effects, {
        hover: this.hover,
        targeting: this.targeting
          ? {
              x: this.targeting.cursor.x,
              y: this.targeting.cursor.y,
              range: this.targeting.range,
              radius: this.targeting.radius,
            }
          : null,
      });
      this.renderer.drawMinimap($<HTMLCanvasElement>('minimap'), this.game);
    }

    requestAnimationFrame((t) => this.frame(t));
  }
}
