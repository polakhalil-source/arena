// What stands on a page that has nothing to show yet, or cannot show it.
import { LoaderCircle, RotateCw } from 'lucide-react';
import { relay, say } from '../lib/i18n.js';
import { usePagesLoading } from '../lib/pages.js';

/** `className` says how much room it fills: the whole screen, unless something else is on it already. */
export const Loading = ({ className = 'min-h-dvh' }) => (
  <div className={`grid place-items-center ${className}`} role="status"><LoaderCircle className="h-10 w-10 animate-spin" role="img" aria-label={say('Loading')} /></div>
);

/** The page before stays up until the next one is here. On a slow connection, this says that the tap was heard. */
export function PageLoading() {
  const count = usePagesLoading((s) => s.count);
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
      <div className="anim-fade card p-3 shadow-float" style={{ '--delay': '400ms' }}><Loading className="" /></div>
    </div>
  );
}

export const LoadFailed = ({ error, onRetry }) => (
  <div className="card space-y-4 px-6 py-14 text-center" role="alert">
    <p className="text-balance text-xl font-bold">{relay(error)}</p>
    <button type="button" onClick={onRetry} className="btn-secondary"><RotateCw className="h-5 w-5" aria-hidden />{say('Try again')}</button>
  </div>
);

/** A screen with one message on it: what happened, and below it what to do next. */
export const MessageScreen = ({ title, text, children, ...rest }) => (
  <div className="grid min-h-dvh place-items-center px-4 text-center" {...rest}>
    <div className="anim-pop card w-full max-w-md space-y-4 p-8 shadow-float">
      <h1 className="text-balance text-3xl font-black">{title}</h1>
      <p className="text-ink-soft">{text}</p>
      {children}
    </div>
  </div>
);

/** Three dots that take turns: this screen is awake and waiting. */
export const Waiting = () => (
  <span className="flex justify-center gap-2" aria-hidden>
    {[0, 1, 2].map((i) => <span key={i} className="waiting-dot h-2.5 w-2.5 rounded-full bg-white" style={{ animationDelay: `${i * 160}ms` }} />)}
  </span>
);
