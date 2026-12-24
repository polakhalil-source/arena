import { useEffect, useMemo, useRef, useState } from 'react';
import { serverNow } from '../lib/clock.js';
import { say } from '../lib/i18n.js';
import { music } from '../lib/music.js';
import { sound } from '../lib/sound.js';
import { Shape } from './Shape.jsx';

/* The 2X / 3X opening: rays, a slammed-in number, shock rings, letters and a 3-2-1.
 * Everything visible is CSS on one shared timeline (keyframes in index.css), so it plays the
 * same on a slow phone as on the host's laptop. The server starts the clock when it ends. */
const INTRO_MS = 3250;
const COUNT = [[3, 1600], [2, 2050], [1, 2500]];

const THEMES = {
  mystery: { bg: '#0a7f86', ray: '#13a3ab', text: 'text-white' },
  2: { bg: '#ffb300', ray: '#ffd24d', text: 'paper' },
  3: { bg: '#b5179e', ray: '#d43cbe', text: 'text-white' },
  more: { bg: '#d61f37', ray: '#f04a5f', text: 'text-white' },
};
const JOINED = /[\u0600-\u06FF]/; // Arabic letters hold on to each other: such a word comes in one piece
const LABELS = { 2: 'DOUBLE POINTS!', 3: 'TRIPLE POINTS!' };

/** True while the intro of this question is still playing. */
export function useIntroPlaying(question, opensAt) {
  const plays = question?.multiplier > 1 && question.type !== 'slide';
  const [over, setOver] = useState(null); // the opensAt of the last intro that ended
  useEffect(() => {
    if (!plays) return undefined;
    const timer = setTimeout(() => setOver(opensAt), Math.max(0, opensAt - serverNow()));
    return () => clearTimeout(timer);
  }, [plays, opensAt]);
  return plays && over !== opensAt && opensAt > serverNow();
}

/** Rays are drawn once, small, and stretched: a full-size rotating gradient costs a phone about 40 MB. */
function Rays({ theme, delay }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const c = 128;
    ctx.clearRect(0, 0, c * 2, c * 2);
    for (let i = 0; i < 16; i += 1) {
      const from = (i / 16) * Math.PI * 2;
      const fade = ctx.createRadialGradient(c, c, 0, c, c, c * 0.95);
      fade.addColorStop(0, theme.ray);
      fade.addColorStop(1, `${theme.ray}00`);
      ctx.fillStyle = fade;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c, from, from + 0.2);
      ctx.fill();
    }
  }, [theme]);
  return (
    <canvas ref={ref} width={256} height={256} className="absolute left-1/2 top-[46%] -ml-[75vmax] -mt-[75vmax] h-[150vmax] w-[150vmax] max-w-none"
      style={{ animation: `intro-spin ${INTRO_MS}ms linear ${delay} both` }} />
  );
}

export function CinematicIntro({ multiplier = 2, roundType = '', opensAt }) {
  const mystery = roundType === 'mystery';
  const theme = mystery ? THEMES.mystery : THEMES[multiplier] || THEMES.more;
  const label = mystery ? say('MYSTERY MULTIPLIER!') : LABELS[multiplier] ? say(LABELS[multiplier]) : say('{n}X POINTS!', { n: multiplier });
  // Somebody who reconnects halfway through joins the timeline where it is.
  const elapsed = useMemo(() => Math.max(0, INTRO_MS - (opensAt - serverNow())), [opensAt]);
  const at = (ms) => `${Math.round(ms - elapsed)}ms`;
  const embers = useMemo(() => Array.from({ length: 10 }, (_, i) => ({
    left: `${5 + Math.random() * 90}%`, size: 14 + Math.random() * 18,
    delay: Math.random() * 1200, duration: 1500 + Math.random() * 1200, rise: `${-240 - Math.random() * 260}px`,
  })), []);

  useEffect(() => {
    music.setIntensity(Math.min(1, 0.3 + (multiplier - 1) * 0.5));
    const cues = [[50, 'whoosh', 0.5], [300, 'pop', 0.9], ...COUNT.map(([n, ms]) => [ms, 'tick', 0.6 - n * 0.05])];
    const timers = cues.filter(([ms]) => ms > elapsed).map(([ms, name, volume]) => setTimeout(() => sound.play(name, { volume }), ms - elapsed));
    return () => timers.forEach(clearTimeout);
  }, [multiplier, elapsed]);

  return (
    <div role="status" aria-label={label} style={{ '--skip': `${-elapsed}ms`, background: theme.bg, animation: `intro-out 300ms ease-in ${at(2950)} forwards` }}
      className={`intro-stage fixed inset-0 z-[100] grid place-items-center overflow-hidden ${theme.text}`}>
      <Rays theme={theme} delay={at(0)} />
      {embers.map((e, i) => (
        <span key={i} className="absolute bottom-0 text-white/60"
          style={{ left: e.left, width: e.size, '--rise': e.rise, animation: `intro-ember ${e.duration}ms ease-out ${at(e.delay)} infinite both` }}><Shape index={i} className="h-full w-full" /></span>
      ))}
      {[7, 9.5, 12].map((grow, i) => (
        <span key={grow} className="absolute h-24 w-24 rounded-full border-2 border-white"
          style={{ '--grow': grow, animation: `intro-ring 900ms ease-out ${at(320 + i * 130)} both` }} />
      ))}
      <div className="relative px-4 text-center" aria-hidden>
        <div className="select-none font-black leading-none tracking-tighter [text-shadow:0_0.05em_0_rgb(0_0_0/0.2)]"
          style={{ fontSize: 'min(clamp(9rem, 30vw, 17rem), 40vh)', animation: `intro-slam 450ms ease-out ${at(300)} both` }}>
          {mystery ? '?' : `${multiplier}X`}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-x-[0.3em] text-3xl font-black tracking-wide sm:text-5xl">
          {label.split(' ').map((word, w, words) => {
            const before = words.slice(0, w).join(' ').length;
            return (
              <span key={word} className="flex">
                {(JOINED.test(word) ? [word] : [...word]).map((letter, i) => <span key={i} style={{ animation: `intro-letter 300ms ease-out ${at(750 + (before + i) * 35)} both` }}>{letter}</span>)}
              </span>
            );
          })}
        </div>
        <div className="relative mt-6 h-24">
          {COUNT.map(([n, ms]) => (
            <span key={n} className="absolute inset-0 text-7xl font-black" style={{ animation: `intro-count 450ms ease-out ${at(ms)} both` }}>{n}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
