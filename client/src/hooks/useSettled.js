import { useLayoutEffect, useState } from 'react';

const SETTLE_MS = 700;

/**
 * False for a moment after `what` has changed: a tap that was already on its way was meant for the
 * screen before. `atOnce`: nothing was there before this appeared, so the first screen needs no pause.
 */
export function useSettled(what, { atOnce = false } = {}) {
  const [settled, setSettled] = useState(atOnce ? what : null);
  useLayoutEffect(() => {
    const timer = setTimeout(() => setSettled(what), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [what]);
  return settled === what;
}
