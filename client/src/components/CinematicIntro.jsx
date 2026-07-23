import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import { music } from '../lib/music.js';
import { sound } from '../lib/sound.js';

/**
 * CinematicIntro — pre-question overlay for multiplier>1 questions.
 * Slam-in multiplier, spinning light rays, shockwave rings, staggered label,
 * floating embers and a 3-2-1 countdown. Theme follows the multiplier:
 * 2X gold · 3X purple/pink · 4X+ fire · mystery cyan (number hidden as "?").
 */
export function CinematicIntro({ multiplier = 1, roundType = '', onComplete }) {
  const [phase, setPhase] = useState('in'); // in → out
  const [showText, setShowText] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const shakeControls = useAnimationControls();
  const isMystery = roundType === 'mystery';

  const theme = isMystery
    ? { a: '#22d3ee', b: '#6366f1', text: 'linear-gradient(135deg, #a5f3fc, #818cf8)' }
    : multiplier === 2
      ? { a: '#fbbf24', b: '#f97316', text: 'linear-gradient(135deg, #fde68a, #f59e0b)' }
      : multiplier === 3
        ? { a: '#a855f7', b: '#ec4899', text: 'linear-gradient(135deg, #c4b5fd, #ec4899)' }
        : { a: '#f87171', b: '#fb923c', text: 'linear-gradient(135deg, #fecaca, #f97316)' };

  const big = isMystery ? '?' : `${multiplier}X`;
  const label = isMystery
    ? 'MYSTERY MULTIPLIER!'
    : multiplier === 2 ? 'DOUBLE POINTS!' : multiplier === 3 ? 'TRIPLE POINTS!' : `${multiplier}X POINTS!`;

  // floating embers, generated once
  const embers = useRef(Array.from({ length: 16 }).map((_, i) => ({
    id: i,
    x: 4 + Math.random() * 92,
    s: 3 + Math.random() * 5,
    delay: Math.random() * 1.6,
    dur: 2 + Math.random() * 1.6,
    rise: 240 + Math.random() * 260,
    c: i % 2 ? null : 'b', // alternate the two theme colors
  })));

  // Keep the latest onComplete in a ref: the parent re-renders every ~150ms
  // (its timer tick) and passes a fresh callback identity each time. If the
  // callback were an effect dependency, the timeline would reset forever and
  // the intro would never dismiss.
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (multiplier <= 1) return undefined;
    setPhase('in'); setShowText(false); setCountdown(null);
    music.setIntensity(Math.min(1, (multiplier - 1) * 0.5 + 0.3));
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));

    at(50, () => sound.play('whoosh', { volume: 0.5 }));
    at(300, () => {
      sound.play('pop', { volume: 0.9 });
      shakeControls.start({
        x: [0, -10, 10, -7, 7, -3, 0],
        y: [0, 4, -4, 3, -2, 0, 0],
        transition: { duration: 0.45, ease: 'easeOut' },
      });
    });
    at(750, () => setShowText(true));
    at(1600, () => { setCountdown(3); sound.play('tick', { volume: 0.45 }); });
    at(2050, () => { setCountdown(2); sound.play('tick', { volume: 0.5 }); });
    at(2500, () => { setCountdown(1); sound.play('tick', { volume: 0.55, rate: 1.15 }); });
    at(2950, () => setPhase('out'));
    at(3250, () => { music.setIntensity(0.5); onCompleteRef.current?.(); });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiplier, roundType]);

  if (multiplier <= 1) return null;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden"
      style={{ background: 'rgba(3,5,15,0.92)' }}
      initial={{ opacity: 0 }}
      animate={phase === 'out' ? { opacity: 0, scale: 1.04 } : { opacity: 1, scale: 1 }}
      transition={{ duration: phase === 'out' ? 0.3 : 0.15 }}
      aria-hidden
    >
      {/* center glow */}
      <motion.div className="absolute inset-0 pointer-events-none"
        style={{ background: `radial-gradient(circle at 50% 46%, ${theme.a}2e 0%, ${theme.b}14 32%, transparent 65%)` }}
        initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.8, 1] }} transition={{ duration: 1.6 }} />

      {/* spinning light rays */}
      <motion.div className="absolute pointer-events-none"
        style={{
          width: '160vmax', height: '160vmax', left: '50%', top: '50%', x: '-50%', y: '-50%',
          background: `repeating-conic-gradient(from 0deg, ${theme.a}17 0deg 9deg, transparent 9deg 24deg, ${theme.b}12 24deg 33deg, transparent 33deg 48deg)`,
          maskImage: 'radial-gradient(circle, black 0%, transparent 62%)',
          WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 62%)',
        }}
        initial={{ opacity: 0, rotate: -20 }}
        animate={{ opacity: 1, rotate: 340 }}
        transition={{ opacity: { duration: 0.5, delay: 0.15 }, rotate: { duration: 18, repeat: Infinity, ease: 'linear' } }} />

      {/* floating embers */}
      {embers.current.map((p) => (
        <motion.span key={p.id} className="absolute rounded-full pointer-events-none"
          style={{ left: `${p.x}%`, bottom: '-3%', width: p.s, height: p.s, background: p.c ? theme.b : theme.a, boxShadow: `0 0 8px ${p.c ? theme.b : theme.a}` }}
          initial={{ opacity: 0, y: 0 }}
          animate={{ opacity: [0, 0.9, 0], y: -p.rise }}
          transition={{ delay: p.delay, duration: p.dur, repeat: Infinity, ease: 'easeOut' }} />
      ))}

      {/* shockwave rings on the slam */}
      {[0, 1, 2].map((i) => (
        <motion.div key={i} className="absolute rounded-full pointer-events-none"
          style={{ left: '50%', top: '50%', x: '-50%', y: '-50%', width: 90, height: 90, border: `2px solid ${i === 1 ? theme.b : theme.a}` }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 7 + i * 2.5, opacity: [0, 0.7, 0] }}
          transition={{ delay: 0.32 + i * 0.13, duration: 0.9, ease: 'easeOut' }} />
      ))}

      {/* shake container */}
      <motion.div animate={shakeControls} className="relative z-10 text-center px-4">
        {/* giant multiplier slam */}
        <motion.div
          initial={{ scale: 3.2, opacity: 0, rotate: -6 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ delay: 0.3, type: 'spring', stiffness: 340, damping: 19 }}
        >
          <motion.div
            animate={{ scale: [1, 1.045, 1] }}
            transition={{ delay: 0.9, duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            className="font-black leading-none text-transparent bg-clip-text select-none"
            style={{ fontSize: 'clamp(7rem, 24vw, 13rem)', backgroundImage: theme.text, filter: `drop-shadow(0 0 26px ${theme.a}66)` }}
          >
            {big}{isMystery && <span className="align-top" style={{ fontSize: '0.35em' }}> 🎲</span>}
          </motion.div>
        </motion.div>

        {/* label, letter by letter */}
        {showText && (
          <motion.div className="flex justify-center flex-wrap mt-2"
            initial="hidden" animate="show"
            variants={{ show: { transition: { staggerChildren: 0.035 } } }}>
            {label.split('').map((ch, i) => (
              <motion.span key={i}
                variants={{
                  hidden: { opacity: 0, y: 26, rotate: -10, scale: 0.7 },
                  show: { opacity: 1, y: 0, rotate: 0, scale: 1, transition: { type: 'spring', stiffness: 520, damping: 24 } },
                }}
                className="text-3xl sm:text-5xl font-black text-white tracking-wide"
                style={{ textShadow: `0 0 18px ${theme.a}99` }}>
                {ch === ' ' ? ' ' : ch}
              </motion.span>
            ))}
          </motion.div>
        )}

        {/* countdown */}
        <div className="relative h-28 mt-6 grid place-items-center">
          <AnimatePresence mode="popLayout">
            {countdown > 0 && (
              <motion.div key={`cd-${countdown}`} className="relative grid place-items-center">
                <motion.span
                  initial={{ scale: 1.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.5, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="text-7xl font-black text-white tabular-nums"
                  style={{ textShadow: `0 0 22px ${theme.b}aa` }}>
                  {countdown}
                </motion.span>
                <motion.span className="absolute rounded-full"
                  style={{ width: 84, height: 84, border: `2px solid ${theme.a}` }}
                  initial={{ scale: 0.5, opacity: 0.8 }}
                  animate={{ scale: 2, opacity: 0 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}
