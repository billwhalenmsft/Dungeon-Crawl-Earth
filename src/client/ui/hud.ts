import { getSkill } from '../../core/data/skills';
import type { Game } from '../../core/sim/game';
import { formatViewers } from '../../core/sim/showrunner';
import { derive } from '../../core/sim/stats';
import { STATUS_INFO } from '../../core/sim/statuses';
import { xpProgress } from '../../core/sim/actor';
import { UI } from '../render/palette';

export interface HudElements {
  floorName: HTMLElement;
  floorSub: HTMLElement;
  hpBar: HTMLElement;
  hpText: HTMLElement;
  mpBar: HTMLElement;
  mpText: HTMLElement;
  xpBar: HTMLElement;
  levelText: HTMLElement;
  goldText: HTMLElement;
  viewerText: HTMLElement;
  turnText: HTMLElement;
  collapseText: HTMLElement;
  statuses: HTMLElement;
  skillBar: HTMLElement;
  threats: HTMLElement;
}

export class Hud {
  private el: HudElements;

  constructor(el: HudElements) {
    this.el = el;
  }

  render(game: Game): void {
    const player = game.player;
    const stats = derive(player);

    this.el.floorName.textContent = `FLOOR ${game.depth} — ${game.theme.name}`;
    this.el.floorSub.textContent = game.theme.subtitle;

    const hpPct = Math.max(0, player.hp / stats.maxHp);
    this.el.hpBar.style.width = `${hpPct * 100}%`;
    this.el.hpBar.style.background =
      hpPct > 0.5 ? UI.hp : hpPct > 0.25 ? '#e08a3c' : '#ff3b3b';
    this.el.hpText.textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;

    const mpPct = stats.maxMp > 0 ? Math.max(0, player.mp / stats.maxMp) : 0;
    this.el.mpBar.style.width = `${mpPct * 100}%`;
    this.el.mpText.textContent = `${Math.floor(player.mp)} / ${stats.maxMp}`;

    const xp = xpProgress(player);
    this.el.xpBar.style.width = `${xp.pct * 100}%`;
    this.el.levelText.textContent = `LVL ${player.level}`;
    if ((player.unspentPoints ?? 0) > 0) {
      this.el.levelText.textContent += `  (+${player.unspentPoints})`;
      this.el.levelText.classList.add('pulse');
    } else {
      this.el.levelText.classList.remove('pulse');
    }

    this.el.goldText.textContent = `${player.gold}`;
    this.el.viewerText.textContent = formatViewers(game.showrunner.viewers);
    this.el.turnText.textContent = `T${game.turn}`;

    // Collapse readout only appears once it matters, so the HUD stays calm
    // until the floor genuinely starts to go.
    if (game.collapsing) {
      this.el.collapseText.textContent = 'COLLAPSING';
      this.el.collapseText.className = 'collapse-critical';
    } else if (game.collapseTimer <= 120) {
      this.el.collapseText.textContent = `COLLAPSE IN ${game.collapseTimer}`;
      this.el.collapseText.className = 'collapse-warn';
    } else {
      this.el.collapseText.textContent = `${game.collapseTimer} turns`;
      this.el.collapseText.className = 'collapse-ok';
    }

    this.renderStatuses(game);
    this.renderSkills(game);
    this.renderThreats(game);
  }

  private renderStatuses(game: Game): void {
    const host = this.el.statuses;
    host.innerHTML = '';
    for (const status of game.player.statuses) {
      const info = STATUS_INFO[status.id];
      const chip = document.createElement('span');
      chip.className = `status-chip ${info.harmful ? 'harmful' : 'helpful'}`;
      chip.textContent = `${info.name} ${status.duration}`;
      chip.title = info.description;
      host.appendChild(chip);
    }
  }

  private renderSkills(game: Game): void {
    const host = this.el.skillBar;
    host.innerHTML = '';
    game.player.skills.forEach((skillId, index) => {
      const skill = getSkill(skillId);
      if (!skill) return;
      const cooldown = game.player.cooldowns[skillId] ?? 0;
      const affordable = game.player.mp >= skill.mpCost;

      const button = document.createElement('button');
      button.className = 'skill-slot';
      button.dataset.skill = skillId;
      if (cooldown > 0) button.classList.add('on-cooldown');
      if (!affordable) button.classList.add('unaffordable');

      button.innerHTML = `
        <span class="skill-key">${index + 1}</span>
        <span class="skill-name">${skill.name}</span>
        <span class="skill-cost">${skill.mpCost}</span>
        ${cooldown > 0 ? `<span class="skill-cd">${cooldown}</span>` : ''}
      `;
      button.title = `${skill.name}\n${skill.description}\nCost ${skill.mpCost} · Cooldown ${skill.cooldown}`;
      host.appendChild(button);
    });
  }

  private renderThreats(game: Game): void {
    const host = this.el.threats;
    host.innerHTML = '';
    const visible = game.visibleMonsters
      .slice()
      .sort((a, b) => {
        if (a.boss !== b.boss) return a.boss ? -1 : 1;
        const da = Math.abs(a.x - game.player.x) + Math.abs(a.y - game.player.y);
        const db = Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y);
        return da - db;
      })
      .slice(0, 7);

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'threat-empty';
      empty.textContent = 'Nothing in sight.';
      host.appendChild(empty);
      return;
    }

    for (const monster of visible) {
      const row = document.createElement('div');
      row.className = `threat-row${monster.boss ? ' boss' : ''}`;
      const pct = Math.max(0, monster.hp / monster.maxHp);
      row.innerHTML = `
        <span class="threat-glyph" style="color:${monster.color}">${monster.glyph}</span>
        <span class="threat-name">${monster.name}</span>
        <span class="threat-bar"><span style="width:${pct * 100}%"></span></span>
      `;
      host.appendChild(row);
    }
  }
}
