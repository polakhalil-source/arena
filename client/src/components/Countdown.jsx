import { useEffect, useMemo } from 'react';
import clsx from 'clsx';
import { useSecondsLeft } from '../hooks/useSecondsLeft.js';
import { serverNow } from '../lib/clock.js';
import { music } from '../lib/music.js';
import { sound } from '../lib/sound.js';

const URGENT_FROM = 5;
const deadlineOf = ({ startedAt, limitSec }) => startedAt + limitSec * 1000;

/* The countdown is split up so that a tick redraws one number, never the whole question. */

export function CountdownNumber({ className, ...question }) {
  const seconds = useSecondsLeft(deadlineOf(question));
  return (
    <span role="timer" className={clsx('grid shrink-0 place-items-center rounded-full font-black tabular-nums', seconds <= URGENT_FROM ? 'bg-wrong text-white' : 'bg-white text-ink', className)}>
      <span key={seconds} className={clsx('anim-second', seconds > 99 && 'text-[0.7em]')}>{seconds}</span>
    </span>
  );
}

/** The bar drains as one CSS animation; JavaScript only sets where on the timeline it starts. */
export function CountdownBar({ startedAt, limitSec, className = 'h-2' }) {
  const urgent = useSecondsLeft(deadlineOf({ startedAt, limitSec })) <= URGENT_FROM;
  const timing = useMemo(() => {
    const limit = `${limitSec}s`;
    const elapsed = `${Math.round(startedAt - serverNow())}ms`;
    return { animationDuration: limit, animationDelay: elapsed, '--limit': limit, '--elapsed': elapsed };
  }, [startedAt, limitSec]);
  return (
    <div className={clsx('overflow-hidden rounded-full bg-white/25', className)} aria-hidden>
      <div key={startedAt} style={timing} className={clsx('countdown-bar h-full rounded-full', urgent ? 'bg-gold' : 'bg-white')} />
    </div>
  );
}

/** Ticks and rising music for the last seconds. Draws nothing. */
export function CountdownSounds({ startedAt, limitSec }) {
  const seconds = useSecondsLeft(deadlineOf({ startedAt, limitSec }));
  useEffect(() => {
    music.setIntensity(0.3 + 0.6 * (1 - Math.min(1, seconds / limitSec)));
    if (seconds > URGENT_FROM || seconds < 1) return;
    music.setState('countdown');
    const last = seconds <= 3;
    sound.play('tick', { volume: last ? 0.55 : 0.32, rate: last ? 1.15 : 1 });
    if (last) sound.play('heartbeat', { volume: 0.28 });
  }, [seconds, limitSec]);
  return null;
}
