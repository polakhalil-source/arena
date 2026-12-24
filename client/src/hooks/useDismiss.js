import { useEffect, useRef } from 'react';

/**
 * Closes what floats above the page: on Escape, or on a tap beside it. Waiting for it to lose the
 * focus is not enough, because on an iPhone a tapped button never has it.
 */
export function useDismiss(ref, open, close) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return undefined;
    const onTap = (e) => { if (!ref.current.contains(e.target)) latest.current(); };
    const onKey = (e) => { if (e.key === 'Escape') latest.current(); };
    document.addEventListener('pointerdown', onTap);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onTap);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open]);
}
