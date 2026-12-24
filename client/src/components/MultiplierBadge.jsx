import { say } from '../lib/i18n.js';

/** Shown on questions that are worth more than usual. */
export function MultiplierBadge({ multiplier, children = say('{n}X points', { n: multiplier }) }) {
  if (!(multiplier > 1)) return null;
  return <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-sm font-extrabold paper">{children}</span>;
}
