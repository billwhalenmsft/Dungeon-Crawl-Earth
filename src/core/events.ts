import type { Actor, BoxTier, Item, Rarity } from './types';

/**
 * Everything narratable that happens in the sim is emitted here. The
 * Showrunner, the achievement tracker and the renderer all subscribe rather
 * than reaching into the sim, which keeps the flavour layer swappable.
 */
export type GameEvent =
  | { type: 'turn'; turn: number }
  | { type: 'move'; actor: Actor; from: { x: number; y: number } }
  | { type: 'attack'; attacker: Actor; target: Actor; damage: number; crit: boolean; killed: boolean }
  | { type: 'miss'; attacker: Actor; target: Actor }
  | { type: 'damage'; target: Actor; amount: number; source: string }
  | { type: 'heal'; target: Actor; amount: number }
  | { type: 'kill'; killer: Actor; victim: Actor }
  | { type: 'death'; victim: Actor }
  | { type: 'levelUp'; actor: Actor; level: number }
  | { type: 'skill'; actor: Actor; skillId: string; targets: Actor[] }
  | { type: 'pickup'; actor: Actor; item: Item }
  | { type: 'drop'; actor: Actor; item: Item }
  | { type: 'equip'; actor: Actor; item: Item }
  | { type: 'unequip'; actor: Actor; item: Item }
  | { type: 'consume'; actor: Actor; item: Item }
  | { type: 'boxOpened'; actor: Actor; tier: BoxTier; items: Item[]; gold: number }
  | { type: 'descend'; depth: number }
  | { type: 'floorCleared'; depth: number; turnsTaken: number }
  | { type: 'collapseWarning'; turnsLeft: number }
  | { type: 'collapse' }
  | { type: 'status'; target: Actor; statusId: string; applied: boolean }
  | { type: 'achievement'; id: string; name: string; description: string }
  | { type: 'sponsor'; id: string; name: string; offer: string }
  | { type: 'viewers'; total: number; delta: number }
  | { type: 'gold'; actor: Actor; amount: number }
  | { type: 'purchase'; actor: Actor; item: Item; cost: number }
  | { type: 'rarityFound'; rarity: Rarity; item: Item }
  | { type: 'bossSighted'; boss: Actor }
  | { type: 'specializationOffered'; options: string[] }
  | { type: 'specializationChosen'; id: string; name: string }
  | { type: 'gameOver'; victory: boolean; depth: number };

export type EventHandler = (event: GameEvent) => void;

export class EventBus {
  private handlers: EventHandler[] = [];

  on(handler: EventHandler): () => void {
    this.handlers.push(handler);
    return () => {
      const i = this.handlers.indexOf(handler);
      if (i >= 0) this.handlers.splice(i, 1);
    };
  }

  emit(event: GameEvent): void {
    // Copy so a handler unsubscribing mid-dispatch cannot skip a sibling.
    for (const handler of this.handlers.slice()) handler(event);
  }

  clear(): void {
    this.handlers = [];
  }
}
