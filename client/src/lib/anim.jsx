import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';

/* ----------------------------------------------------------------------------
 * CountUp — GSAP-driven number tween. Animates from previous value to next.
 * -------------------------------------------------------------------------- */
export function CountUp({ value = 0, duration = 0.9, className = '', format = (n) => Math.round(n).toLocaleString() }) {
  const ref = useRef(null);
  const prev = useRef(value);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const obj = { n: prev.current };
    const tween = gsap.to(obj, {
      n: value, duration, ease: 'power2.out',
      onUpdate: () => { node.textContent = format(obj.n); },
    });
    prev.current = value;
    return () => tween.kill();
  }, [value, duration, format]);
  return <span ref={ref} className={className}>{format(value)}</span>;
}

/* ----------------------------------------------------------------------------
 * Confetti — lightweight framer-motion particle burst (no asset needed).
 * Reliable celebration that always works.
 * -------------------------------------------------------------------------- */
const CONFETTI_COLORS = ['#6366f1', '#ec4899', '#f97316', '#10b981', '#eab308', '#3b82f6', '#a855f7'];

export function Confetti({ count = 60, run = true }) {
  const pieces = useRef(
    Array.from({ length: count }).map((_, i) => ({
      id: i,
      x: (Math.random() * 2 - 1) * 50,        // vw spread
      rot: Math.random() * 720 - 360,
      delay: Math.random() * 0.25,
      dur: 1.4 + Math.random() * 1.2,
      size: 6 + Math.random() * 8,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      drift: (Math.random() * 2 - 1) * 30,
    }))
  );
  if (!run) return null;
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-50" aria-hidden>
      {pieces.current.map((p) => (
        <motion.div
          key={p.id}
          initial={{ x: `${p.x}vw`, y: '-10vh', rotate: 0, opacity: 1 }}
          animate={{ x: `${p.x + p.drift}vw`, y: '110vh', rotate: p.rot, opacity: [1, 1, 0.9, 0] }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'easeIn' }}
          style={{
            position: 'absolute', left: '50%', top: 0,
            width: p.size, height: p.size * 0.6, background: p.color,
            borderRadius: 2,
          }}
        />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * LottieBurst — plays an optional Lottie animation as a celebration overlay.
 * Loads /lottie/celebration.json at runtime; if absent or invalid, renders
 * nothing (so the app never breaks). Drop your own JSON there to customize.
 * -------------------------------------------------------------------------- */
export function LottieBurst({ run = true, size = 320 }) {
  const [Comp, setComp] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const mod = await import('lottie-react');
        const res = await fetch('/lottie/celebration.json');
        if (!res.ok) return;
        const json = await res.json();
        if (!alive) return;
        if (json && Array.isArray(json.layers)) {
          setComp(() => mod.default);
          setData(json);
        }
      } catch { /* lottie optional — ignore */ }
    })();
    return () => { alive = false; };
  }, []);

  if (!run || !Comp || !data) return null;
  return (
    <div className="pointer-events-none fixed inset-0 grid place-items-center z-40" aria-hidden>
      <Comp animationData={data} loop={false} autoplay style={{ width: size, height: size }} />
    </div>
  );
}

/* Shared framer-motion variants for staggered answer reveals. */
export const revealContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};
export const revealItem = {
  hidden: { opacity: 0, y: 16, scale: 0.96 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 26 } },
};
