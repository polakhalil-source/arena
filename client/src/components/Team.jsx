import clsx from 'clsx';
import { textOn } from '../lib/color.js';

export const TeamPill = ({ team, className, children = team.name }) => (
  <span className={clsx('inline-block rounded-full px-3 py-1 text-sm font-bold ring-1 ring-inset ring-black/15', textOn(team.color), className)} style={{ background: team.color }}>{children}</span>
);

export const TeamDot = ({ team, className = 'h-4 w-4' }) => (
  <span className={clsx('inline-block shrink-0 rounded ring-1 ring-black/15', className)} style={{ background: team.color }} title={team.name} />
);
