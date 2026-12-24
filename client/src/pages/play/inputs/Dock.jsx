import { createContext, useContext, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { say } from '../../../lib/i18n.js';

/** What the bar needs from the question it belongs to: the player's power-up `cards` and the reading direction. */
export const DockContext = createContext({});

/** Keeps `draft` pointing at what the player has so far: it is sent for them if the question closes first. */
export function useDraft(draft, getResponse) {
  useEffect(() => {
    draft.current = getResponse;
    return () => { draft.current = null; };
  });
}

/** Whether the page goes on below the screen: an answer nobody knows about is an unfair one. */
function useMoreBelow(end) {
  const [more, setMore] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setMore(!entry.isIntersecting), { rootMargin: '24px' });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [end]);
  return more;
}

/**
 * The bar under the player's thumb: cards on one side, the submit button on the other. It is
 * part of the page and not laid over it, so it can never cover an answer for good. The button
 * that says there is more sits where the lines end, not where they start. On a phone held
 * sideways there is no height to spare: the bar moves up into the empty middle of the header.
 */
export function Dock({ children }) {
  const { cards, dir } = useContext(DockContext);
  const end = useRef(null);
  const more = useMoreBelow(end);
  const filled = cards || children;
  return (
    <>
      <div className={clsx('on-surface pb-safe sticky bottom-0 z-20 -mx-4 mt-auto px-4 sm:mx-0', filled && 'rounded-t-2xl bg-surface pt-3 short:pt-2 flat:fixed flat:inset-x-0 flat:bottom-auto flat:top-0 flat:z-40 flat:mx-auto flat:w-max flat:bg-transparent flat:pb-0')}>
        {more && (
          <div dir={dir} className="pointer-events-none absolute inset-x-4 bottom-full flex justify-end pb-2 sm:inset-x-0 flat:fixed flat:inset-x-4 flat:bottom-0">
            <button type="button" onClick={() => end.current.scrollIntoView({ behavior: 'smooth', block: 'end' })} aria-label={say('More below')}
              className="anim-pop btn-icon pointer-events-auto !rounded-full bg-raised shadow-float dark:ring-2 dark:ring-line-strong"><ChevronDown className="h-7 w-7" strokeWidth={3} aria-hidden /></button>
          </div>
        )}
        {filled && <div className="flex items-center justify-center gap-3">{cards}{children}</div>}
      </div>
      <div ref={end} className="-mt-3" />
    </>
  );
}

export function SubmitButton({ children = say('Submit'), ...props }) {
  return <button type="button" className="btn-primary min-h-12 min-w-0 flex-1 px-2 text-lg" {...props}>{children}</button>;
}

export const Hint = ({ children }) => <p className="text-center font-semibold">{children}</p>;
