/** Shown on questions that are worth more than usual. */
export function MultiplierBadge({ multiplier, children = `${multiplier}X points` }) {
  if (!(multiplier > 1)) return null;
  return <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-sm font-extrabold text-ink">{children}</span>;
}
