import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';

/**
 * A window in front of everything else. The browser's own <dialog> keeps the focus inside it,
 * closes it on Escape and gives the focus back afterwards. `sheet`: on a phone it comes up from
 * the bottom, under the thumb.
 */
export function Modal({ label, labelledBy, sheet = false, onClose, className, children }) {
  const ref = useRef(null);
  const pressed = useRef(null); // marking text and letting go outside the window is no click beside it
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node.showModal) { // Safari before 15.4
      node.setAttribute('open', '');
      return undefined;
    }
    node.showModal();
    return () => node.close();
  }, []);
  return (
    // The backdrop has fixed colours: older browsers do not hand it the variables of the look.
    <dialog ref={ref} aria-label={label} aria-labelledby={labelledBy} onClose={onClose}
      onPointerDown={(e) => { pressed.current = e.target; }} onClick={(e) => { if (e.target === ref.current && pressed.current === ref.current) onClose(); }}
      className={clsx('card fixed inset-0 z-[110] m-auto h-fit max-h-[80vh] overflow-y-auto overscroll-contain border-0 p-0 shadow-float backdrop:bg-[#2b1a45]/70 dark:backdrop:bg-black/60',
        sheet ? 'anim-rise mb-0 w-full max-w-none rounded-b-none sm:mb-auto sm:rounded-b-2xl' : 'anim-pop w-[calc(100%-2rem)]', className)}>
      {children}
    </dialog>
  );
}
