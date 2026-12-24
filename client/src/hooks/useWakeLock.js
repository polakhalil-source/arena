import { useEffect } from 'react';

/** Keeps the screen on. A phone that locks itself while waiting for the host drops out of the game. */
export function useWakeLock() {
  useEffect(() => {
    if (!navigator.wakeLock) return undefined;
    let lock = null;
    let over = false;
    const hold = async () => {
      if (over || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (over) lock.release();
      } catch { /* low battery mode, or the browser wants a tap first */ }
    };
    hold();
    document.addEventListener('visibilitychange', hold); // the browser drops it whenever the page is hidden
    window.addEventListener('pointerdown', hold);
    return () => {
      over = true;
      lock?.release().catch(() => {});
      document.removeEventListener('visibilitychange', hold);
      window.removeEventListener('pointerdown', hold);
    };
  }, []);
}
