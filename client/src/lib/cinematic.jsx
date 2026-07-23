import { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';

/* FlashOverlay — full-screen color flash keyed by `trigger`. */
export function FlashOverlay({ trigger = 0, color = 'rgba(16,185,129,0.35)' }) {
  if (!trigger) return null;
  return (
    <motion.div
      key={trigger}
      className="fixed inset-0 pointer-events-none z-40"
      style={{ background: color }}
      initial={{ opacity: 0.55 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      aria-hidden
    />
  );
}

/* Shake — cinematic camera shake on its children when `trigger` changes. */
export function Shake({ trigger = 0, intensity = 8, children, className = '' }) {
  const controls = useAnimationControls();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    controls.start({
      x: [0, -intensity, intensity, -intensity * 0.6, intensity * 0.6, 0],
      y: [0, intensity * 0.5, -intensity * 0.5, intensity * 0.3, 0, 0],
      transition: { duration: 0.4 },
    });
  }, [trigger]); // eslint-disable-line react-hooks/exhaustive-deps
  return <motion.div animate={controls} className={className}>{children}</motion.div>;
}

/* FloatingEmojis — live emote reactions floating up the screen. */
export function FloatingEmojis({ items = [] }) {
  return (
    <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden" aria-hidden>
      {items.map((it) => (
        <motion.div
          key={it.id}
          initial={{ opacity: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: [0, 1, 1, 0], y: -220, scale: [0.5, 1.3, 1, 1], x: [0, it.drift || 0] }}
          transition={{ duration: 2.4, ease: 'easeOut' }}
          style={{ position: 'absolute', left: `${it.x}%`, bottom: '12%' }}
          className="text-center"
        >
          <div className="text-4xl drop-shadow-lg">{it.emoji}</div>
          {it.nickname && <div className="text-[10px] text-white/70 font-semibold -mt-1">{it.nickname}</div>}
        </motion.div>
      ))}
    </div>
  );
}

const DEFAULT_EMOTES = ['😂', '😮', '😎', '🔥', '👏', '❤️', '🎉', '💀'];

/* EmoteBar — quick reaction bar for players. */
export function EmoteBar({ onReact, emotes = DEFAULT_EMOTES }) {
  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 flex gap-1 bg-ink-800/90 backdrop-blur rounded-full px-2 py-1.5 ring-1 ring-white/10 shadow-xl">
      {emotes.map((e) => (
        <button key={e} onClick={() => onReact(e)}
          className="w-9 h-9 grid place-items-center text-xl rounded-full hover:bg-white/10 active:scale-90 transition">
          {e}
        </button>
      ))}
    </div>
  );
}
export function FloatingScore({ amount = 0, trigger = 0 }) {
  if (!trigger || !amount) return null;
  return (
    <motion.div
      key={trigger}
      className="fixed left-1/2 top-1/3 -translate-x-1/2 pointer-events-none z-40 text-4xl font-extrabold text-emerald-300 drop-shadow-[0_0_12px_rgba(16,185,129,0.8)]"
      initial={{ opacity: 0, y: 0, scale: 0.6 }}
      animate={{ opacity: [0, 1, 1, 0], y: -120, scale: [0.6, 1.2, 1, 1] }}
      transition={{ duration: 1.3, ease: 'easeOut' }}
      aria-hidden
    >
      +{amount.toLocaleString()}
    </motion.div>
  );
}
