import type { LogTone, Rarity } from '../../core/types';

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#9aa0aa',
  uncommon: '#5fd08a',
  rare: '#54a8f0',
  epic: '#b573f0',
  legendary: '#f0a63c',
  celestial: '#ff6fa8',
};

export const TONE_COLORS: Record<LogTone, string> = {
  plain: '#a8adb8',
  good: '#7fd8a0',
  bad: '#e08a7a',
  system: '#6fb8e8',
  loot: '#f0c060',
  achievement: '#f5d76e',
  danger: '#ff6b6b',
  sponsor: '#c78ff0',
};

export const UI = {
  bg: '#0b0d12',
  panel: '#12151d',
  border: '#242a36',
  text: '#d6dae2',
  dim: '#6b7280',
  accent: '#f0a63c',
  hp: '#e05252',
  hpBg: '#3a1a1a',
  mp: '#4a90e2',
  mpBg: '#16233a',
  xp: '#7fd8a0',
};

/** Blend a hex colour toward black by `amount` (0 = unchanged, 1 = black). */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * (1 - amount));
  const g = Math.round(((n >> 8) & 255) * (1 - amount));
  const b = Math.round((n & 255) * (1 - amount));
  return `rgb(${r},${g},${b})`;
}

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
