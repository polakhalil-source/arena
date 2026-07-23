import clsx from 'clsx';
import { RARITY, rarityOf, catalogFileFor } from '../lib/avatars.js';

/* Character art: game-avatar icons by max.icons — Flaticon Free License
 * (attribution required, shown in the avatar picker). Served locally from
 * /public/avatars — no network calls at play time. */
function Face({ id }) {
  return (
    <img src={catalogFileFor(id)} alt="" draggable={false} loading="lazy"
      className="w-full h-full object-contain select-none" style={{ padding: '4%' }} />
  );
}

function EmojiFace({ emoji, size }) {
  return (
    <div className="rounded-full grid place-items-center w-full h-full"
      style={{ background: 'radial-gradient(circle at 30% 30%, #334155, #0f172a)', fontSize: size * 0.6 }}>
      <span style={{ lineHeight: 1 }}>{emoji}</span>
    </div>
  );
}

export function Avatar({ seed, avatarId, size = 40, className, rarity, frame = true, animated }) {
  const id = avatarId || seed || 'guest';
  const rar = rarity || rarityOf(id);
  const meta = RARITY[rar] || RARITY.common;
  const showFrame = frame && size >= 32 && rar !== 'common';
  const showParticles = showFrame && (rar === 'legendary' || rar === 'mythic') && size >= 40;
  const doAnimate = (animated ?? meta.order >= 2) && size >= 32;
  const isEmoji = id.startsWith('e-');

  return (
    <div
      className={clsx('relative inline-block', doAnimate && 'avatar-float', className)}
      style={{ width: size, height: size }}
    >
      <div
        className={clsx('w-full h-full rounded-full overflow-hidden', rar === 'mythic' && showFrame && 'avatar-mythic')}
        style={showFrame
          ? { boxShadow: meta.glow, border: `2px solid ${meta.color}` }
          : { border: '2px solid rgba(255,255,255,0.1)' }}
      >
        {isEmoji ? <EmojiFace emoji={id.slice(2)} size={size} /> : <Face id={id} />}
      </div>
      {showParticles && (
        <>
          <span className="avatar-particle" style={{ background: meta.color, top: -2, left: '50%' }} />
          <span className="avatar-particle" style={{ background: meta.color, bottom: 0, right: -2, animationDelay: '0.7s' }} />
          <span className="avatar-particle" style={{ background: meta.color, top: '40%', left: -3, animationDelay: '1.3s' }} />
        </>
      )}
    </div>
  );
}
