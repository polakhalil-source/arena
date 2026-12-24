import { memo } from 'react';
import clsx from 'clsx';
import { RARITY, rarityOf, avatarUrl } from '../lib/avatars.js';

const PARTICLES = [
  { top: -2, left: '50%' },
  { bottom: 0, right: -2, animationDelay: '0.7s' },
  { top: '40%', left: -3, animationDelay: '1.3s' },
];

/* Character art: game-avatar icons by max.icons, Flaticon Free License
 * (attribution required, shown in the avatar picker). Served locally from /public/avatars.
 * Only large portraits move: a lobby full of animated ones keeps a phone's graphics chip busy. */
export const Avatar = memo(function Avatar({ seed, avatarId, size = 40, className, lazy = false }) {
  const id = avatarId || seed || 'guest';
  const { color, order } = RARITY[rarityOf(id)];
  const large = size >= 64;
  const frame = Math.max(2, Math.round(size / 26));
  const side = `${size / 16}rem`; // grows along with the text on the host's big screen
  return (
    <span className={clsx('relative inline-block shrink-0 align-middle', large && order >= 2 && 'avatar-float', className)} style={{ width: side, height: side }}>
      <span className="block h-full w-full overflow-hidden rounded-full bg-white" style={{ border: `${frame}px solid ${color}` }}>
        <img src={avatarUrl(id, large)} alt="" width={size} height={size} draggable={false}
          loading={lazy ? 'lazy' : 'eager'} decoding="async" className="h-full w-full select-none object-contain p-[4%]" />
      </span>
      {large && order >= 3 && PARTICLES.map((style, i) => (
        <span key={i} className="avatar-particle" style={{ background: color, ...style }} />
      ))}
    </span>
  );
});
