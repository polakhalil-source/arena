import { useEffect, useState } from 'react';

const FIRST_RETRY_MS = 2000;

/** Counts up for as long as something has failed: after two seconds, then after four, eight, and at once when the connection is back. */
export function useRetry(failed) {
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!failed) return undefined;
    const again = () => setTries((n) => n + 1);
    const timer = setTimeout(again, FIRST_RETRY_MS * 2 ** tries);
    window.addEventListener('online', again);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', again);
    };
  }, [failed, tries]);
  return tries;
}
