/* ----------------------------------------------------------------------------
 * Avatar catalog + rarity + identity helpers.
 * Characters are game-avatar icons by max.icons (Flaticon, "MaxIcons Lineal
 * Color" style) — RPG heroes, Greek gods, pirates, monsters and professions —
 * stored locally in /public/avatars and listed in avatar-manifest.json with a
 * hand-curated rarity per character (the dragon is the only mythic).
 * License: Flaticon Free License — attribution to max.icons required and shown
 * in the avatar picker. https://www.flaticon.com/authors/maxicons
 * Legacy ids (emoji "e-…", old generated faces) still render via fallbacks.
 * -------------------------------------------------------------------------- */
import MANIFEST from './avatar-manifest.json';

export const RARITY = {
  common:    { label: 'Common',    color: '#94a3b8', glow: 'none',                       order: 0 },
  rare:      { label: 'Rare',      color: '#38bdf8', glow: '0 0 10px #38bdf855',          order: 1 },
  epic:      { label: 'Epic',      color: '#a855f7', glow: '0 0 14px #a855f777',          order: 2 },
  legendary: { label: 'Legendary', color: '#f59e0b', glow: '0 0 18px #f59e0baa',          order: 3 },
  mythic:    { label: 'Mythic',    color: '#ec4899', glow: '0 0 22px #ec4899cc',          order: 4 },
};

const RARITY_BY_ID = new Map(MANIFEST.map((m) => [m.id, m.rarity]));

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) { h = (h << 5) - h + str.charCodeAt(i); h |= 0; }
  return Math.abs(h);
}

// Rarity: curated for catalog characters, deterministic hash for legacy ids.
export function rarityOf(id = '') {
  if (!id) return 'common';
  const curated = RARITY_BY_ID.get(id);
  if (curated) return curated;
  const isEmoji = id.startsWith('e-');
  const r = hash(id + '|r') % 100;
  if (isEmoji) {
    if (r < 30) return 'rare';
    if (r < 60) return 'epic';
    if (r < 85) return 'legendary';
    return 'mythic';
  }
  if (r < 56) return 'common';
  if (r < 80) return 'rare';
  if (r < 93) return 'epic';
  if (r < 99) return 'legendary';
  return 'mythic';
}

// Higher rarities get the "animated" treatment (float + frame).
export function isAnimated(id = '') {
  const o = RARITY[rarityOf(id)].order;
  return o >= 2;
}

// Catalog: 102 Flaticon game characters, shiny ones first in the picker.
export const AVATARS = MANIFEST
  .map((m) => ({ id: m.id, name: m.name, rarity: m.rarity, animated: RARITY[m.rarity].order >= 2 }))
  .sort((x, y) => RARITY[y.rarity].order - RARITY[x.rarity].order);

// Map any legacy/unknown id onto a catalog character so old sessions render.
export function catalogFileFor(id = '') {
  if (id.startsWith('fi-')) return `/avatars/${id.slice(3)}.png`;
  const m = MANIFEST[hash(id) % MANIFEST.length];
  return `/avatars/${m.id.slice(3)}.png`;
}

export function randomAvatarId(exclude = []) {
  const ex = new Set(exclude);
  const pool = AVATARS.filter((a) => !ex.has(a.id));
  const src = pool.length ? pool : AVATARS;
  return src[Math.floor(Math.random() * src.length)].id;
}

/* ---- Nickname generator ---- */
const ADJ = ['Swift', 'Brave', 'Sly', 'Mighty', 'Cosmic', 'Turbo', 'Neon', 'Shadow', 'Golden',
  'Mega', 'Hyper', 'Lucky', 'Wild', 'Frosty', 'Blazing', 'Silent', 'Royal', 'Epic', 'Sneaky', 'Quantum'];
const NOUN = ['Fox', 'Tiger', 'Falcon', 'Panda', 'Dragon', 'Wolf', 'Ninja', 'Comet', 'Phoenix',
  'Shark', 'Lynx', 'Raptor', 'Viper', 'Hawk', 'Bolt', 'Yeti', 'Otter', 'Griffin', 'Cobra', 'Ace'];

export function randomNickname() {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const n = NOUN[Math.floor(Math.random() * NOUN.length)];
  return `${a}${n}${Math.floor(Math.random() * 90 + 10)}`;
}

/* ---- Basic profanity / spam filter (shared shape with the server) ---- */
const BANNED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot', 'asshole', 'dick', 'pussy', 'slut', 'whore', 'rape', 'nazi'];

export function checkNickname(raw) {
  const name = String(raw || '').trim();
  if (name.length < 2) return { ok: false, reason: 'Too short (min 2 characters)' };
  if (name.length > 20) return { ok: false, reason: 'Too long (max 20 characters)' };
  const low = name.toLowerCase().replace(/[^a-z]/g, '');
  if (BANNED.some((w) => low.includes(w))) return { ok: false, reason: 'Please pick a friendlier name' };
  if (/(.)\1{4,}/.test(name)) return { ok: false, reason: 'Too repetitive' };
  return { ok: true, name };
}
