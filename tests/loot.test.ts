import { describe, expect, it } from 'vitest';
import { ITEM_DEFS, getItemDef } from '../src/core/data/items';
import { IdGen } from '../src/core/ids';
import { RNG } from '../src/core/rng';
import { makeItem, openBox, rollRarity, rollShopStock } from '../src/core/sim/loot';
import { RARITY_ORDER } from '../src/core/types';

describe('loot generation', () => {
  it('never rolls above the tier ceiling for bronze', () => {
    const rng = new RNG(2);
    for (let i = 0; i < 3000; i++) {
      const rarity = rollRarity(rng, 'bronze');
      expect(RARITY_ORDER.indexOf(rarity)).toBeLessThanOrEqual(RARITY_ORDER.indexOf('rare'));
    }
  });

  it('rolls better on average from better boxes', () => {
    const rng = new RNG(88);
    const average = (tier: 'bronze' | 'platinum') => {
      let total = 0;
      for (let i = 0; i < 3000; i++) total += RARITY_ORDER.indexOf(rollRarity(rng, tier));
      return total / 3000;
    };
    expect(average('platinum')).toBeGreaterThan(average('bronze'));
  });

  it('scales item mods upward with rarity', () => {
    const ids = new IdGen();
    const rng = new RNG(5);
    const def = getItemDef('pipe_wrench')!;
    const common = makeItem(ids, rng, def, 'common');
    const legendary = makeItem(ids, rng, def, 'legendary');
    expect(legendary.mods!.attack!).toBeGreaterThan(common.mods!.attack!);
  });

  it('gives every box at least gold', () => {
    const ids = new IdGen();
    const rng = new RNG(19);
    for (let i = 0; i < 200; i++) {
      const contents = openBox(ids, rng, 'bronze', 1);
      expect(contents.gold).toBeGreaterThan(0);
    }
  });

  it('does not hand out deep-floor gear on floor one', () => {
    const ids = new IdGen();
    const rng = new RNG(21);
    for (let i = 0; i < 300; i++) {
      for (const item of openBox(ids, rng, 'gold', 1).items) {
        const def = getItemDef(item.defId);
        expect(def?.minDepth ?? 1).toBeLessThanOrEqual(2);
      }
    }
  });

  it('gives every generated item a unique id', () => {
    const ids = new IdGen();
    const rng = new RNG(6);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      for (const item of openBox(ids, rng, 'silver', 4).items) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
    }
  });

  it('always stocks a shop with healing and a box', () => {
    const stock = rollShopStock(new IdGen(), new RNG(3), 4, 5);
    expect(stock.some((i) => i.kind === 'consumable')).toBe(true);
    expect(stock.some((i) => i.kind === 'lootbox')).toBe(true);
  });

  it('keeps every item definition well formed', () => {
    for (const def of ITEM_DEFS) {
      expect(def.value).toBeGreaterThan(0);
      if (def.kind === 'consumable') expect(def.effect).toBeDefined();
      else if (def.kind !== 'misc' && def.kind !== 'lootbox') expect(def.slot).toBeDefined();
    }
  });
});
