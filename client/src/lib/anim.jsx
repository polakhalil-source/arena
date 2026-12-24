import { useEffect, useLayoutEffect, useRef } from 'react';
import { whole } from './words.js';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t) => 1 - (1 - t) ** 3;

/** A number that counts up to `value`: from `from` when it appears, later from whatever it was showing. Never re-renders React. */
export function CountUp({ value = 0, from: first = value, delayMs = 0, durationMs = 900, className = '' }) {
  const ref = useRef(null);
  const shown = useRef(first);
  const wait = useRef(delayMs);
  useEffect(() => {
    const from = shown.current;
    if (from === value) return undefined;
    let frame = 0;
    const startedAt = performance.now() + wait.current;
    wait.current = 0; // only the first time
    const step = (now) => {
      const t = prefersReducedMotion() ? 1 : Math.max(0, Math.min(1, (now - startedAt) / durationMs));
      shown.current = from + (value - from) * easeOut(t);
      if (ref.current) ref.current.textContent = whole(shown.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);
  return <span ref={ref} className={className}>{whole(shown.current)}</span>;
}

const CONFETTI_COLORS = ['#ffc21a', '#ff5a6e', '#3d9bff', '#4cc94a', '#ffffff', '#ff7ad9'];
/** The shapes of the answers, as paper: a strip, a triangle, a circle and a diamond. `r` is half the size. */
const CONFETTI_SHAPES = [
  (ctx, r) => ctx.rect(-r, -r * 0.6, r * 2, r * 1.2),
  (ctx, r) => { ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.8); ctx.lineTo(-r, r * 0.8); },
  (ctx, r) => ctx.arc(0, 0, r * 0.8, 0, 6.3),
  (ctx, r) => { ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); },
];

/** Drawn on one canvas and gone when it lands: a hundred animated elements would choke a cheap phone. */
export function Confetti({ count = 60 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (prefersReducedMotion()) return undefined;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const { innerWidth: width, innerHeight: height } = window;
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);
    const pieces = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width, y: -20 - Math.random() * height * 0.3,
      vx: (Math.random() - 0.5) * 120, vy: 120 + Math.random() * 160,
      size: 4 + Math.random() * 5, angle: Math.random() * 6, spin: (Math.random() - 0.5) * 10,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], draw: CONFETTI_SHAPES[i % CONFETTI_SHAPES.length],
    }));
    let frame = 0;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);
      let falling = false;
      for (const p of pieces) {
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        if (p.y > height + 20) continue;
        falling = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        p.draw(ctx, p.size);
        ctx.fill();
        ctx.restore();
      }
      if (falling) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [count]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-50 !m-0 h-full w-full" aria-hidden />;
}

/** For lists whose rows can swap places: moves each row from where it was. Rows need a data-key. */
export function useReorderAnimation(items) {
  const ref = useRef(null);
  const tops = useRef(new Map());
  useLayoutEffect(() => {
    const now = new Map();
    for (const row of ref.current?.children || []) {
      if (!row.offsetParent) continue; // left out on this size of screen
      const top = row.offsetTop;
      const before = tops.current.get(row.dataset.key);
      now.set(row.dataset.key, top);
      if (!tops.current.size || before === top || prefersReducedMotion()) continue;
      const from = before === undefined ? { opacity: 0, transform: 'translateY(100%)' } : { opacity: 1, transform: `translateY(${before - top}px)` };
      row.animate([from, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
    }
    tops.current = now;
  }, [items]);
  return ref;
}

/** Inline style for the n-th item of a staggered entrance (.anim-rise and friends). */
export const stagger = (i, stepMs = 60, fromMs = 0) => ({ '--delay': `${fromMs + Math.min(i, 15) * stepMs}ms` });
