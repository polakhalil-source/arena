/* ----------------------------------------------------------------------------
 * Avatar catalog + rarity + identity helpers.
 * Characters are game-avatar icons by max.icons (Flaticon, "MaxIcons Lineal
 * Color" style) — RPG heroes, Greek gods, pirates, monsters and professions —
 * stored locally in /public/avatars and listed in avatar-manifest.json with a
 * hand-curated rarity per character (the dragon is the only mythic).
 * License: Flaticon Free License — attribution to max.icons required and shown
 * in the avatar picker. https://www.flaticon.com/authors/maxicons
 * Accounts have a random id instead of a chosen one; it always maps to the same character.
 * -------------------------------------------------------------------------- */
import MANIFEST from './avatar-manifest.json';

// The colour is used for the frame and for the word itself, there lighter in the dark look.
export const RARITY = {
  common:    { label: 'Common',    color: '#64748b', order: 0 },
  rare:      { label: 'Rare',      color: '#0275b1', order: 1 },
  epic:      { label: 'Epic',      color: '#8b2fd6', order: 2 },
  legendary: { label: 'Legendary', color: '#b35c00', order: 3 },
  mythic:    { label: 'Mythic',    color: '#c8186f', order: 4 },
};

const RARITY_BY_ID = new Map(MANIFEST.map((m) => [m.id, m.rarity]));

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) { h = (h << 5) - h + str.charCodeAt(i); h |= 0; }
  return Math.abs(h);
}

// Rarity: curated for catalog characters, a stable pick for account ids.
export function rarityOf(id = '') {
  if (!id) return 'common';
  const curated = RARITY_BY_ID.get(id);
  if (curated) return curated;
  const r = hash(id + '|r') % 100;
  if (r < 56) return 'common';
  if (r < 80) return 'rare';
  if (r < 93) return 'epic';
  if (r < 99) return 'legendary';
  return 'mythic';
}

// Catalog: 102 Flaticon game characters, shiny ones first in the picker.
export const AVATARS = [...MANIFEST]
  .sort((x, y) => RARITY[y.rarity].order - RARITY[x.rarity].order);

/** The portrait for an id. Large ones (256px) are for the few places that show it big. */
export function avatarUrl(id = '', large = false) {
  const known = RARITY_BY_ID.has(id) ? id : MANIFEST[hash(id) % MANIFEST.length].id;
  return `/avatars/${large ? 'lg/' : ''}${known.slice(3)}.webp`;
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
