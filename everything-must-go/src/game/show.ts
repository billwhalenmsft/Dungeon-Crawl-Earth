import list from '../assets/notices.json';
import { pick, rand } from '../engine/math';
import { makeItem, type Item } from './data';

/** Management has noticed something. */
export interface Notice { id: string; tier: number; name: string; text: string }
export const NOTICES = new Map((list as Notice[]).map((n) => [n.id, n]));
/** Popularity is kept as a small number and shown as a large one. */
export const fans = (p: number) => 40 * Math.max(0, p) ** 1.62;
export const big = (n: number) => { n = Math.max(0, n); for (const [d, u] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as [number, string][]) if (n >= d) { const v = n / d; return (v < 10 ? v.toFixed(1) : Math.round(v).toString()) + u; } return String(Math.round(n)); };
export const crowd = (p: number) => big(fans(p));

export const TIER = ['Cardboard', 'Tin', 'Brass', 'Velvet', 'Do Not Open'], TIERC = ['#c79a62', '#a9b8c4', '#f0b93a', '#d0508c', '#5ff0c8'];
export interface Prize { icon: string; name: string; sub: string; c: string; item?: Item; coins?: number; scrap?: number; snacks?: number; perk?: number; hat?: boolean }
export function unbox(tier: number, lvl: number, luck: number): Prize[] {
  const o: Prize[] = [], item = (min: number) => { const i = makeItem(lvl, luck + tier * 0.25, { min }); o.push({ icon: i.slot === 'melee' ? 'sword' : i.slot === 'ranged' ? 'gun' : i.slot === 'body' ? 'shield' : 'ring', name: i.name, sub: i.note ?? '', c: ['#cfc4ae', '#7fd08a', '#62b6f0', '#c98af0', '#ffb43a'][i.rar], item: i }); };
  const coins = (n: number) => o.push({ icon: 'coin', name: `${n} coins`, sub: pick(['Still warm', 'From the fountain at the shopping centre', 'Slightly bitten', 'Technically evidence']), c: '#ffd23f', coins: n }), snack = (n: number) => o.push({ icon: 'bread', name: n > 1 ? `${n} snacks` : 'A snack', sub: pick(['Best before the end of the world', 'May contain nuts, or a nut', 'It was somebody’s birthday', 'Egg. Probably egg']), c: '#f0c890', snacks: n }), perk = () => o.push({ icon: 'star', name: 'A perk', sub: 'Choose one when you have a moment', c: '#5ff0c8', perk: 1 }), hat = () => o.push({ icon: 'star', name: 'A hat', sub: 'It is not for you', c: '#ff8fb8', hat: true });
  if (tier === 0) { Math.random() < 0.5 ? item(0) : Math.random() < 0.5 ? snack(1) : o.push({ icon: 'gear', name: '3 scrap', sub: 'It was spoons', c: '#a9b8c4', scrap: 3 }); coins((6 + rand(10)) | 0); } else if (tier === 1) { item(1); coins((14 + rand(14)) | 0); if (Math.random() < 0.5) snack(1); } else if (tier === 2) { item(2); snack(1); coins((30 + rand(25)) | 0); if (Math.random() < 0.4) hat(); } else if (tier === 3) { item(3); if (Math.random() < 0.6) perk(); else item(1); coins((60 + rand(40)) | 0); if (Math.random() < 0.6) hat(); } else { item(4); perk(); hat(); snack(3); coins(200); }
  return o;
}
/** Nuisances have names. It is on their badge. */
export const NAMES: Record<string, string[]> = { mite: ['Fragile Dave', 'Gary, This Side Up', 'Mrs Cardboard', 'Big Parcel'], moth: ['Half-Price Helen', 'Reduced to Clear', 'Mister Barcode'], trolley: ['Clive, One Bad Wheel', 'The Duchess of Aisle Nine', 'Pound Coin Pete'], dummy: ['Autumn Casuals', 'Darren from Menswear', 'She Who Models'] };
export const RANK = (lvl: number) => (lvl > 7 ? 'Major nuisance' : 'Minor nuisance');

export type Mood = 'funny' | 'heart' | 'bold';
/** Down With Auntie. Three questions, three ways to answer each. */
export const QUESTIONS: [string, [Mood, string][]][] = [
  ['vl_q1', [['funny', 'Arguing with a parking meter. I was winning'], ['heart', 'Making tea for two. I still have the other mug'], ['bold', 'Something more important than this show']]],
  ['vl_q2', [['funny', 'The goose has a plan. I carry the bags'], ['heart', 'Get to the bottom, and get everybody else there too'], ['bold', 'Find whoever dug this place, and bill them']]],
  ['vl_q3', [['funny', 'Hungry, mostly'], ['heart', 'I count them. I do not sleep much'], ['bold', 'Ask me again when I reach the audience']]],
  ['vl_q4', [['funny', 'The font. Please change the font'], ['heart', 'Are you all right in there? You sound lonely'], ['bold', 'Watch the stairs. One day they will go up']]],
  ['vl_q5', [['funny', 'The spare key was under the frog'], ['heart', 'I am coming home. Leave the light on'], ['bold', 'Look away for the next bit']]],
  ['vl_q6', [['funny', 'She has asked me the same thing about me'], ['heart', 'Never. She is the best person I have met down here'], ['bold', 'I would eat the front row first']]],
];
