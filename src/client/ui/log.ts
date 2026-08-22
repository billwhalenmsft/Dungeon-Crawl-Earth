import type { LogEntry } from '../../core/types';
import { speakerName } from '../audio/casting';
import { TONE_COLORS } from '../render/palette';

/** Append-only message log with autoscroll that yields to manual scrolling. */
export class MessageLog {
  private root: HTMLElement;
  private lastRendered = -1;
  private pinned = true;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.addEventListener('scroll', () => {
      const distanceFromBottom =
        this.root.scrollHeight - this.root.scrollTop - this.root.clientHeight;
      this.pinned = distanceFromBottom < 24;
    });
  }

  render(entries: LogEntry[]): void {
    const fresh = entries.filter((e) => e.id > this.lastRendered);
    if (fresh.length === 0) return;

    for (const entry of fresh) {
      const line = document.createElement('div');
      line.className = `log-line log-${entry.tone}`;
      line.style.color = TONE_COLORS[entry.tone];
      // Dialogue is attributed in the log the way a script would do it. The
      // voice does not read the attribution — it just performs the character.
      const name = speakerName(entry.speaker);
      if (name) {
        const label = document.createElement('span');
        label.className = 'log-speaker';
        label.textContent = `${name} — `;
        line.appendChild(label);
        line.appendChild(document.createTextNode(entry.text));
      } else {
        line.textContent = entry.text;
      }
      this.root.appendChild(line);
      this.lastRendered = entry.id;
    }

    // Trim DOM nodes so a long run does not accumulate thousands of elements.
    while (this.root.childElementCount > 300) {
      this.root.removeChild(this.root.firstChild!);
    }

    if (this.pinned) this.root.scrollTop = this.root.scrollHeight;
  }

  reset(): void {
    this.root.innerHTML = '';
    this.lastRendered = -1;
    this.pinned = true;
  }
}
