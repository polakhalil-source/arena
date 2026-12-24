import { useEffect, useState } from 'react';
import { serverNow } from '../lib/clock.js';

const secondsUntil = (deadline) => Math.max(0, Math.ceil((deadline - serverNow()) / 1000));

/** Whole seconds until a server time. Wakes up once per second, exactly when the number changes. */
export function useSecondsLeft(deadline) {
  const [seconds, setSeconds] = useState(() => secondsUntil(deadline));
  useEffect(() => {
    let timer = null;
    const update = () => {
      const left = deadline - serverNow();
      setSeconds(secondsUntil(deadline));
      if (left > 0) timer = setTimeout(update, (left % 1000) + 20);
    };
    update();
    return () => clearTimeout(timer);
  }, [deadline]);
  return seconds;
}
