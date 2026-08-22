import { CLASSES } from '../../core/data/classes';
import { getSkill } from '../../core/data/skills';
import { getSpecialization } from '../../core/data/specializations';
import { playSfx } from '../audio/sfx';
import { narrator } from '../audio/voice';
import { Cinematic, type CinematicLine } from './cinematic';

export interface CeremonyOption {
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** What the System says when this option is highlighted. */
  pitch: string;
  /** Small stat lines shown on the card. */
  bullets: string[];
}

export interface CeremonyConfig {
  kind: 'opening' | 'specialization';
  title: string;
  /** Lines the System reads before the options appear. */
  preamble: CinematicLine[];
  options: CeremonyOption[];
  /** Lines read after a choice is confirmed. `{name}` is substituted. */
  confirm: CinematicLine[];
}

/**
 * The class-selection set piece.
 *
 * Used twice: once at the start for the provisional class, and again on floor
 * three when the System makes it permanent. Both are the same beat — the System
 * addresses you, options are dealt out one at a time, hovering one makes it
 * read the pitch, and choosing is final.
 */
export class Ceremony {
  private root: HTMLElement;
  private cinematic: Cinematic | null = null;
  private resolved = false;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  async run(config: CeremonyConfig): Promise<string> {
    this.resolved = false;
    this.root.classList.remove('hidden');
    this.root.innerHTML = `
      <div class="ceremony-frame">
        <div class="ceremony-scanline"></div>
        <div class="ceremony-title">${config.title}</div>
        <div class="ceremony-script" id="ceremony-script"></div>
        <div class="ceremony-options" id="ceremony-options"></div>
        <button class="ceremony-skip" id="ceremony-skip">skip ▸</button>
      </div>`;

    const script = this.root.querySelector<HTMLElement>('#ceremony-script')!;
    const optionHost = this.root.querySelector<HTMLElement>('#ceremony-options')!;
    const skipButton = this.root.querySelector<HTMLElement>('#ceremony-skip')!;

    this.cinematic = new Cinematic(script);
    const onSkip = (): void => this.cinematic?.skip();
    skipButton.addEventListener('click', onSkip);
    const keySkip = (e: KeyboardEvent): void => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', keySkip);

    await this.cinematic.play(config.preamble);
    // Someone who skipped the intro does not want to sit through the outro
    // either, so carry the intent across into the confirmation.
    const skippedPreamble = this.cinematic.skipped;

    const chosen = await this.presentOptions(optionHost, config);

    optionHost.innerHTML = '';
    playSfx('levelUp');

    const option = config.options.find((o) => o.id === chosen);
    const confirmPlayback = this.cinematic.play(
      config.confirm.map((line) => ({
        ...line,
        text: line.text.replace('{name}', option?.name ?? ''),
      })),
    );
    if (skippedPreamble) this.cinematic.skip();
    await confirmPlayback;
    if (skippedPreamble) await new Promise((r) => window.setTimeout(r, 500));

    window.removeEventListener('keydown', keySkip);
    narrator.stop();
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
    return chosen;
  }

  private presentOptions(host: HTMLElement, config: CeremonyConfig): Promise<string> {
    return new Promise((resolve) => {
      config.options.forEach((option, index) => {
        const card = document.createElement('button');
        card.className = 'ceremony-card';
        card.style.animationDelay = `${index * 260}ms`;
        card.dataset.id = option.id;
        card.innerHTML = `
          <span class="cc-name">${option.name}</span>
          <span class="cc-tagline">${option.tagline}</span>
          <span class="cc-desc">${option.description}</span>
          <span class="cc-bullets">${option.bullets.map((b) => `<em>${b}</em>`).join('')}</span>
          <span class="cc-choose">SELECT</span>`;

        // Hovering makes the System pitch it. Ambient priority, so sweeping the
        // mouse across the cards cannot queue up a backlog of narration.
        card.addEventListener('mouseenter', () => {
          playSfx('ui');
          narrator.say(option.pitch, 'ceremony', 'ambient');
        });

        card.addEventListener('click', () => {
          if (this.resolved) return;
          this.resolved = true;
          narrator.stop();
          playSfx('select');
          host.querySelectorAll('.ceremony-card').forEach((el) => {
            el.classList.toggle('picked', el === card);
            el.classList.toggle('discarded', el !== card);
          });
          window.setTimeout(() => resolve(option.id), 620);
        });

        host.appendChild(card);
      });
      host.classList.add('dealt');
    });
  }

  cancel(): void {
    this.cinematic?.cancel();
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }
}

// ------------------------------------------------------------------ configs

export function openingCeremony(playerName: string): CeremonyConfig {
  return {
    kind: 'opening',
    title: 'DUNGEON CRAWLER WORLD: EARTH',
    preamble: [
      { text: 'Connection established.', className: 'cine-dim', hold: 300 },
      {
        text: `Good evening. At 09:14 local time, every structure on your planet was collapsed into the World Dungeon. You are standing in what is underneath it.`,
        hold: 500,
      },
      {
        text: `This crawl is operated by the Borant Corporation and broadcast live to the galaxy. Your audience is large, distant, and paying. There is no appeal process.`,
        hold: 500,
      },
      {
        text: `${playerName}. Before you descend, the tutorial requires a provisional class. Choose carefully, or do not. It rates about the same either way.`,
        hold: 300,
      },
    ],
    options: CLASSES.map((cls) => ({
      id: cls.id,
      name: cls.name,
      tagline: cls.tagline,
      description: cls.description,
      pitch: `${cls.name}. ${cls.tagline} ${cls.description}`,
      bullets: [
        ...Object.entries(cls.attrs)
          .filter(([, v]) => v >= 7)
          .map(([k, v]) => `${k.toUpperCase()} ${v}`),
        `${cls.hpPerLevel} HP / level`,
        ...cls.startingSkills.map((id) => getSkill(id)?.name ?? id),
      ],
    })),
    confirm: [
      { text: 'Provisional class registered: {name}.', className: 'cine-accent', hold: 400 },
      {
        text: 'Descending. Try to be interesting. The ones who are not tend to be brief.',
        hold: 500,
      },
    ],
  };
}

export function specializationCeremony(
  playerName: string,
  optionIds: string[],
  stats: { kills: number; depth: number; viewers: string },
): CeremonyConfig {
  const specs = optionIds.map(getSpecialization).filter(Boolean);
  return {
    kind: 'specialization',
    title: 'CLASS SELECTION — PERMANENT',
    preamble: [
      { text: 'Interrupting your descent.', className: 'cine-dim', hold: 260 },
      {
        text: `${playerName}. You have cleared the second floor, which makes this mandatory. ${stats.kills} confirmed kills. An audience of ${stats.viewers}. You have been provisional long enough.`,
        hold: 460,
      },
      {
        text: 'Production has reviewed the footage and prepared two designations. Both are permanent. Neither can be revised, appealed, or discussed afterwards.',
        hold: 420,
      },
      { text: 'Choose.', className: 'cine-accent', hold: 260 },
    ],
    options: specs.map((spec) => ({
      id: spec!.id,
      name: spec!.name,
      tagline: spec!.tagline,
      description: spec!.description,
      pitch: spec!.pitch,
      bullets: [
        `+${spec!.hpBonus} max health`,
        `+${spec!.mpBonus} max mana`,
        ...Object.entries(spec!.attrs).map(([k, v]) => `+${v} ${k.toUpperCase()}`),
        getSkill(spec!.skillId)?.name ?? spec!.skillId,
      ],
    })),
    confirm: [
      { text: 'Designation confirmed. {name}.', className: 'cine-accent', hold: 420 },
      {
        text: 'Your file has been updated. Your odds have been recalculated. Several of Borant’s sponsors have moved money.',
        hold: 420,
      },
      { text: 'Welcome to the Over City. Return to the floor.', hold: 300 },
    ],
  };
}
