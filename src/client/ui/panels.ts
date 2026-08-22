import { ACHIEVEMENTS } from '../../core/data/achievements';
import { CLASSES } from '../../core/data/classes';
import { getSkill } from '../../core/data/skills';
import { getSpecialization } from '../../core/data/specializations';
import type { Game } from '../../core/sim/game';
import { formatViewers } from '../../core/sim/showrunner';
import { derive } from '../../core/sim/stats';
import { xpProgress } from '../../core/sim/actor';
import {
  ATTRIBUTES,
  ATTRIBUTE_NAMES,
  EQUIP_SLOTS,
  SLOT_NAMES,
  type Attribute,
  type Item,
} from '../../core/types';
import { RARITY_COLORS } from '../render/palette';

export type PanelId =
  | 'inventory'
  | 'character'
  | 'skills'
  | 'achievements'
  | 'shop'
  | 'help'
  | 'audio';

export interface PanelCallbacks {
  equip: (itemId: string) => void;
  use: (itemId: string) => void;
  drop: (itemId: string) => void;
  buy: (itemId: string) => void;
  sell: (itemId: string) => void;
  spendPoint: (attr: Attribute) => void;
  close: () => void;
}

function modLine(item: Item): string {
  if (!item.mods) return '';
  const parts: string[] = [];
  const m = item.mods;
  if (m.attack) parts.push(`${m.attack > 0 ? '+' : ''}${m.attack} ATK`);
  if (m.defense) parts.push(`${m.defense > 0 ? '+' : ''}${m.defense} DEF`);
  if (m.maxHp) parts.push(`${m.maxHp > 0 ? '+' : ''}${m.maxHp} HP`);
  if (m.maxMp) parts.push(`${m.maxMp > 0 ? '+' : ''}${m.maxMp} SIG`);
  if (m.speed) parts.push(`${m.speed > 0 ? '+' : ''}${m.speed} SPD`);
  if (m.crit) parts.push(`+${Math.round(m.crit * 100)}% crit`);
  if (m.dodge) parts.push(`+${Math.round(m.dodge * 100)}% dodge`);
  for (const [attr, value] of Object.entries(m.attrs ?? {})) {
    if (value) parts.push(`${value > 0 ? '+' : ''}${value} ${attr.toUpperCase()}`);
  }
  return parts.join(' · ');
}

function describeEffect(item: Item): string {
  if (!item.effect) return '';
  switch (item.effect.type) {
    case 'heal':
      return `Restores ${item.effect.amount} health.`;
    case 'restoreMp':
      return `Restores ${item.effect.amount} signal.`;
    case 'cure':
      return 'Clears all harmful conditions.';
    case 'buff':
      return `Grants ${item.effect.status} for ${item.effect.duration} turns.`;
    case 'damageAll':
      return `Deals ${item.effect.amount} damage within ${item.effect.radius} tiles.`;
    case 'teleport':
      return 'Moves you somewhere else on this floor.';
  }
}

function itemRow(item: Item, actions: string, equipped = false): string {
  const detail = modLine(item) || describeEffect(item);
  return `
    <div class="item-row${equipped ? ' equipped' : ''}">
      <span class="item-glyph" style="color:${RARITY_COLORS[item.rarity]}">${item.glyph}</span>
      <span class="item-main">
        <span class="item-name" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</span>
        ${detail ? `<span class="item-detail">${detail}</span>` : ''}
        ${item.flavor ? `<span class="item-flavor">${item.flavor}</span>` : ''}
      </span>
      <span class="item-actions">${actions}</span>
    </div>`;
}

export function renderInventory(game: Game, host: HTMLElement): void {
  const player = game.player;

  const equipped = EQUIP_SLOTS.map((slot) => {
    const item = player.equipment[slot];
    if (!item) {
      return `<div class="item-row empty"><span class="item-glyph">·</span>
        <span class="item-main"><span class="item-name dim">${SLOT_NAMES[slot]} — empty</span></span></div>`;
    }
    return itemRow(item, `<button data-act="unequip" data-slot="${slot}">Remove</button>`, true);
  }).join('');

  const sorted = player.inventory.slice().sort((a, b) => {
    const order = { lootbox: 0, consumable: 1, weapon: 2, armor: 3, trinket: 4, misc: 5 };
    return (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.name.localeCompare(b.name);
  });

  const carried =
    sorted.length === 0
      ? '<div class="panel-empty">You are carrying nothing.</div>'
      : sorted
          .map((item) => {
            const actions: string[] = [];
            if (item.slot) actions.push(`<button data-act="equip" data-id="${item.id}">Equip</button>`);
            if (item.kind === 'consumable') actions.push(`<button data-act="use" data-id="${item.id}">Use</button>`);
            if (item.kind === 'lootbox') actions.push(`<button data-act="use" data-id="${item.id}" class="primary">Open</button>`);
            if (game.inSafeRoom) actions.push(`<button data-act="sell" data-id="${item.id}">Sell ${Math.max(1, Math.round(item.value * 0.45))}g</button>`);
            actions.push(`<button data-act="drop" data-id="${item.id}" class="subtle">Drop</button>`);
            return itemRow(item, actions.join(''));
          })
          .join('');

  host.innerHTML = `
    <h2>Inventory <span class="panel-sub">${player.gold} gold</span></h2>
    <h3>Equipped</h3>
    <div class="item-list">${equipped}</div>
    <h3>Carried</h3>
    <div class="item-list">${carried}</div>
  `;
}

export function renderCharacter(game: Game, host: HTMLElement): void {
  const player = game.player;
  const stats = derive(player);
  const xp = xpProgress(player);
  const cls = CLASSES.find((c) => c.id === player.defId);
  const spec = player.specialization ? getSpecialization(player.specialization) : undefined;
  const points = player.unspentPoints ?? 0;

  const attrRows = ATTRIBUTES.map((attr) => {
    const base = player.attrs[attr];
    const total = stats.attrs[attr];
    const bonus = total - base;
    return `
      <div class="attr-row">
        <span class="attr-name">${ATTRIBUTE_NAMES[attr]}</span>
        <span class="attr-value">${total}${bonus ? ` <span class="dim">(${base}${bonus > 0 ? '+' : ''}${bonus})</span>` : ''}</span>
        ${points > 0 ? `<button data-act="spend" data-attr="${attr}">+</button>` : ''}
      </div>`;
  }).join('');

  host.innerHTML = `
    <h2>${player.name} <span class="panel-sub">${spec ? spec.name : (cls?.name ?? '')} · Level ${player.level}</span></h2>
    ${spec ? `<p class="panel-note">${cls?.name} — ${spec.tagline}</p>` : cls ? `<p class="panel-note">${cls.tagline}</p>` : ''}
    ${spec ? '' : '<p class="panel-note dim">Class selection happens on floor three.</p>'}
    <div class="stat-grid">
      <div><label>Health</label><span>${Math.ceil(player.hp)} / ${stats.maxHp}</span></div>
      <div><label>Signal</label><span>${Math.floor(player.mp)} / ${stats.maxMp}</span></div>
      <div><label>Attack</label><span>${stats.attack}</span></div>
      <div><label>Defense</label><span>${stats.defense}</span></div>
      <div><label>Speed</label><span>${stats.speed}</span></div>
      <div><label>Crit</label><span>${Math.round(stats.crit * 100)}%</span></div>
      <div><label>Dodge</label><span>${Math.round(stats.dodge * 100)}%</span></div>
      <div><label>Sight</label><span>${stats.sightRadius}</span></div>
      <div><label>XP</label><span>${xp.current} / ${xp.needed}</span></div>
      <div><label>Gold</label><span>${player.gold}</span></div>
      <div><label>Viewers</label><span>${formatViewers(game.showrunner.viewers)}</span></div>
      <div><label>Kills</label><span>${game.showrunner.stats.kills}</span></div>
    </div>
    <h3>Attributes ${points > 0 ? `<span class="points-left">${points} point${points === 1 ? '' : 's'} to spend</span>` : ''}</h3>
    <div class="attr-list">${attrRows}</div>
  `;
}

export function renderSkills(game: Game, host: HTMLElement): void {
  const rows = game.player.skills
    .map((id, index) => {
      const skill = getSkill(id);
      if (!skill) return '';
      const cooldown = game.player.cooldowns[id] ?? 0;
      return `
        <div class="skill-row${cooldown > 0 ? ' on-cooldown' : ''}">
          <span class="skill-index">${index + 1}</span>
          <span class="skill-body">
            <span class="skill-title">${skill.name}</span>
            <span class="skill-desc">${skill.description}</span>
            <span class="skill-meta">${skill.mpCost} signal · ${skill.cooldown} turn cooldown · ${skill.targeting}${skill.range ? ` (range ${skill.range})` : ''}${cooldown > 0 ? ` · READY IN ${cooldown}` : ''}</span>
          </span>
        </div>`;
    })
    .join('');

  const cls = CLASSES.find((c) => c.id === game.player.defId);
  const upcoming = (cls?.skillProgression ?? [])
    .filter((s) => s.level > game.player.level)
    .map((s) => {
      const skill = getSkill(s.skillId);
      return skill ? `<li>Level ${s.level} — <strong>${skill.name}</strong>: ${skill.description}</li>` : '';
    })
    .join('');

  host.innerHTML = `
    <h2>Skills <span class="panel-sub">press 1–${game.player.skills.length} to use</span></h2>
    <div class="skill-list">${rows}</div>
    ${upcoming ? `<h3>Still to come</h3><ul class="upcoming">${upcoming}</ul>` : ''}
  `;
}

export function renderAchievements(game: Game, host: HTMLElement): void {
  const rows = ACHIEVEMENTS.map((def) => {
    const unlocked = game.showrunner.unlocked.has(def.id);
    const hidden = def.hidden && !unlocked;
    return `
      <div class="ach-row${unlocked ? ' unlocked' : ''}">
        <span class="ach-mark">${unlocked ? '★' : hidden ? '?' : '☆'}</span>
        <span class="ach-body">
          <span class="ach-name">${hidden ? 'Hidden Achievement' : def.name}</span>
          <span class="ach-desc">${hidden ? 'Do something the producers did not anticipate.' : def.description}</span>
        </span>
      </div>`;
  }).join('');

  host.innerHTML = `
    <h2>Achievements <span class="panel-sub">${game.showrunner.unlocked.size} / ${ACHIEVEMENTS.length}</span></h2>
    <p class="panel-note">Achievements are broadcast live. Each one pays out.</p>
    <div class="ach-list">${rows}</div>
  `;
}

export function renderShop(game: Game, host: HTMLElement): void {
  if (!game.inSafeRoom) {
    host.innerHTML = `<h2>Trade</h2><div class="panel-empty">You need to be standing in a safe room.</div>`;
    return;
  }

  const stock =
    game.shop.length === 0
      ? '<div class="panel-empty">Cleaned out. Nothing left to sell you.</div>'
      : game.shop
          .map((item) => {
            const cost = Math.round(item.value * 1.6);
            const affordable = game.player.gold >= cost;
            return itemRow(
              item,
              `<button data-act="buy" data-id="${item.id}" ${affordable ? '' : 'disabled'}>${cost}g</button>`,
            );
          })
          .join('');

  const sellable =
    game.player.inventory.length === 0
      ? '<div class="panel-empty">Nothing to sell.</div>'
      : game.player.inventory
          .map((item) =>
            itemRow(
              item,
              `<button data-act="sell" data-id="${item.id}">Sell ${Math.max(1, Math.round(item.value * 0.45))}g</button>`,
            ),
          )
          .join('');

  host.innerHTML = `
    <h2>Safe Room <span class="panel-sub">${game.player.gold} gold</span></h2>
    <p class="panel-note">Nothing spawns in here. Whatever is running this stall does not explain itself.</p>
    <h3>For sale</h3>
    <div class="item-list">${stock}</div>
    <h3>Your goods</h3>
    <div class="item-list">${sellable}</div>
  `;
}

export function renderHelp(host: HTMLElement): void {
  host.innerHTML = `
    <h2>How to crawl</h2>
    <h3>Moving</h3>
    <table class="keys">
      <tr><td>Arrows / WASD</td><td>Move or attack in that direction</td></tr>
      <tr><td>Y U B N</td><td>Move diagonally</td></tr>
      <tr><td>. or Space</td><td>Wait one turn</td></tr>
      <tr><td>&gt;</td><td>Take the stairs down</td></tr>
      <tr><td>Click a tile</td><td>Step toward it</td></tr>
    </table>
    <h3>Doing things</h3>
    <table class="keys">
      <tr><td>1 – 9</td><td>Use a skill (aim with the mouse, Esc cancels)</td></tr>
      <tr><td>g</td><td>Pick up what you are standing on</td></tr>
      <tr><td>i</td><td>Inventory</td></tr>
      <tr><td>c</td><td>Character sheet</td></tr>
      <tr><td>k</td><td>Skills</td></tr>
      <tr><td>v</td><td>Achievements</td></tr>
      <tr><td>b</td><td>Trade (safe rooms only)</td></tr>
      <tr><td>m</td><td>Audio — the System's voice, effects, atmosphere</td></tr>
      <tr><td>?</td><td>This screen</td></tr>
      <tr><td>Esc</td><td>Close panel / cancel targeting</td></tr>
    </table>
    <h3>The System</h3>
    <p class="panel-note">
      The narration is read aloud by your browser's speech engine. Press
      <kbd>m</kbd> to change the voice, adjust it, or switch it off — nothing is
      downloaded and nothing leaves your machine.
    </p>
    <h3>Staying alive</h3>
    <ul class="tips">
      <li><strong>The floor is on a timer.</strong> When it runs out the floor comes down on top of you. Clearing a floor is worth real XP, so descending is progress, not retreat.</li>
      <li><strong>Fight in doorways.</strong> Corridors mean one enemy at a time. Open rooms mean all of them at once.</li>
      <li><strong>Levelling fully heals you.</strong> Sometimes the safest move is one more kill.</li>
      <li><strong>Viewers are loot.</strong> Critical hits, showy skills and near-death moments raise your audience, and a bigger audience rolls better boxes.</li>
      <li><strong>Safe rooms have no spawns.</strong> Sell junk, buy healing, take a breath.</li>
      <li><strong>Floor three is class selection.</strong> The System interrupts your descent and makes your class permanent. It restores you completely, so arriving hurt is survivable — but the choice is final.</li>
    </ul>
  `;
}

export interface CastRow {
  id: string;
  name: string;
  billing: string;
  voiceNote: string;
}

export interface AudioPanelState {
  cast: CastRow[];
  voice: boolean;
  sfx: boolean;
  ambience: boolean;
  voiceName: string | null;
  sfxVolume: number;
  ambienceVolume: number;
  voiceVolume: number;
  voices: { name: string; lang: string }[];
  speechAvailable: boolean;
}

export function renderAudio(state: AudioPanelState, host: HTMLElement): void {
  const voiceOptions = state.voices
    .map(
      (v) =>
        `<option value="${v.name}"${v.name === state.voiceName ? ' selected' : ''}>${v.name} (${v.lang})</option>`,
    )
    .join('');

  host.innerHTML = `
    <h2>Audio <span class="panel-sub">the System, and everything else</span></h2>
    <p class="panel-note">
      The System's narration uses your browser's built-in speech engine; the
      rest of the cast is pre-recorded and ships with the game. Nothing is sent
      anywhere at runtime.
    </p>

    <h3>The System's voice</h3>
    ${
      state.speechAvailable
        ? `
      <div class="audio-row">
        <label class="audio-toggle">
          <input type="checkbox" data-audio="voice" ${state.voice ? 'checked' : ''} />
          <span>Narration</span>
        </label>
        <input type="range" min="0" max="1" step="0.05" value="${state.voiceVolume}" data-audio="voiceVolume" />
      </div>
      <div class="audio-row">
        <label class="audio-label">Voice</label>
        <select data-audio="voiceName" class="audio-select" ${state.voices.length === 0 ? 'disabled' : ''}>
          ${voiceOptions || '<option value="">Browser default</option>'}
        </select>
        <button data-audio-test="1">Test</button>
      </div>
      ${
        state.voices.length === 0
          ? `<p class="panel-note dim">
               No speech voices are installed on this device, so the System may
               stay silent. On most systems you can add them through your
               operating system's speech or accessibility settings.
             </p>`
          : ''
      }`
        : `<div class="panel-empty">Your browser does not offer speech synthesis, so the System will stay silent. Everything else still works.</div>`
    }

    ${
      state.speechAvailable
        ? `
    <h3>The cast</h3>
    <p class="panel-note">
      The characters are recorded performances — each one a different neural
      voice, shipped with the game. Only the System speaks through your
      browser's engine, because the System is a machine and should sound like
      whichever machine it is currently possessing.
    </p>
    <div class="cast-list">
      ${state.cast
        .map(
          (c) => `
        <div class="cast-row">
          <span class="cast-body">
            <span class="cast-name">${c.name}</span>
            <span class="cast-billing">${c.billing}</span>
            <span class="cast-note">${c.voiceNote}</span>
          </span>
          <button data-audition="${c.id}">Audition</button>
        </div>`,
        )
        .join('')}
    </div>`
        : ''
    }

    <h3>Sound</h3>
    <div class="audio-row">
      <label class="audio-toggle">
        <input type="checkbox" data-audio="sfx" ${state.sfx ? 'checked' : ''} />
        <span>Effects</span>
      </label>
      <input type="range" min="0" max="1" step="0.05" value="${state.sfxVolume}" data-audio="sfxVolume" />
    </div>
    <div class="audio-row">
      <label class="audio-toggle">
        <input type="checkbox" data-audio="ambience" ${state.ambience ? 'checked' : ''} />
        <span>Atmosphere</span>
      </label>
      <input type="range" min="0" max="1" step="0.05" value="${state.ambienceVolume}" data-audio="ambienceVolume" />
    </div>
    <p class="panel-note dim">
      All sound is generated in the browser — there are no audio files in this game.
    </p>
  `;
}

export function renderBoxReveal(
  host: HTMLElement,
  tier: string,
  items: Item[],
  gold: number,
): void {
  const rows = items
    .map(
      (item) => `
      <div class="reveal-item rarity-${item.rarity}">
        <span class="reveal-glyph" style="color:${RARITY_COLORS[item.rarity]}">${item.glyph}</span>
        <span class="reveal-body">
          <span class="reveal-name" style="color:${RARITY_COLORS[item.rarity]}">${item.name}</span>
          <span class="reveal-rarity">${item.rarity}</span>
          <span class="reveal-detail">${modLine(item) || describeEffect(item)}</span>
        </span>
      </div>`,
    )
    .join('');

  host.innerHTML = `
    <div class="reveal-header">${tier.toUpperCase()} LOOT BOX</div>
    <div class="reveal-list">${rows || '<div class="panel-empty">Empty. Somebody is getting a strongly worded message.</div>'}</div>
    <div class="reveal-gold">+${gold} gold</div>
    <button class="reveal-close primary">Continue</button>
  `;
}
