import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Crown, Flame, Scale } from 'lucide-react';
import { CountUp, prefersReducedMotion, stagger, useReorderAnimation } from '../lib/anim.jsx';
import { say } from '../lib/i18n.js';
import { placeOf } from '../lib/winners.js';
import { counted, teamName } from '../lib/words.js';
import { Avatar } from './Avatar.jsx';
import { TeamDot, TeamPill } from './Team.jsx';

const CLIMB_AFTER_MS = 1100; // by then the last row has arrived

/** One line of a ranking: gold for whoever is first, outlined for the player who holds this phone. */
export function RankRow({ rows, row, mine, className, children, ...rest }) {
  const place = placeOf(rows, row.score);
  const first = place === 1 && row.score > 0;
  return (
    <li className={clsx('flex items-center gap-3 rounded-xl px-3 font-bold', first ? 'paper bg-gold' : 'bg-mist', mine && 'ring-2 ring-inset ring-primary', className)} {...rest}>
      <span className="grid h-7 w-6 shrink-0 place-items-center font-black tabular-nums">{first ? <Crown className="h-6 w-6" role="img" aria-label="1" /> : place}</span>
      {children}
    </li>
  );
}

/** Why a big team does not win by being big. Only worth saying when the teams differ in size. */
export function FairScoreNote({ teams }) {
  const sizes = teams.map((t) => t.members).filter(Boolean);
  if (new Set(sizes).size < 2) return null;
  return (
    <p className="hint mb-3 flex gap-2 low:mb-2">
      <Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{say('Teams of different sizes: score = average per player × {size}, the smallest team', { size: Math.min(...sizes) })}</span>
    </p>
  );
}

/**
 * The rows as they were before the question (each says so in `before`), and once the room has had
 * a look at that, as they are now: scores count up and rows trade places.
 */
function useClimb(rows, waitMs) {
  const [settled, setSettled] = useState(() => prefersReducedMotion() || rows.every((r) => (r.before ?? r.score) === r.score));
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), waitMs);
    return () => clearTimeout(timer);
  }, [waitMs]);
  return settled ? rows : rows.map((r) => ({ ...r, score: r.before ?? r.score })).sort((a, b) => b.score - a.score);
}

const LIST = 'relative space-y-2 low:space-y-1.5';

function PlayerList({ players, teams, fromMs, brief }) {
  const rows = useClimb(players, fromMs + CLIMB_AFTER_MS);
  const ref = useReorderAnimation(rows);
  if (!players.length) return <p className="hint">{say('No scores yet.')}</p>;
  return (
    <ol ref={ref} className={clsx(LIST, brief && 'brief-list')}>
      {rows.map((p, i) => {
        const team = teams.find((t) => t.id === p.teamId);
        return (
          <RankRow key={p.id} rows={rows} row={p} data-key={p.id} className="anim-rise py-2 low:py-1.5" style={stagger(i, 60, fromMs)}>
            <Avatar seed={p.avatarSeed} size={36} />
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span dir="auto" className="truncate text-left rtl:text-right text-lg">{p.nickname}</span>
              {team && <TeamPill team={team} className="shrink-0 !px-2 !py-0.5 !text-xs" />}
            </span>
            {p.streak > 1 && <span className="flex shrink-0 items-center gap-0.5 text-sm"><Flame className="h-4 w-4 text-tile-0" role="img" aria-label={say('Right answers in a row:')} />{p.streak}</span>}
            <CountUp value={p.score} className="text-lg font-black tabular-nums" />
          </RankRow>
        );
      })}
    </ol>
  );
}

function TeamList({ teams, fromMs }) {
  const rows = useClimb(teams, fromMs + CLIMB_AFTER_MS);
  const ref = useReorderAnimation(rows);
  return (
    <>
      <FairScoreNote teams={teams} />
      <ol ref={ref} className={LIST}>
        {rows.map((t, i) => (
          <RankRow key={t.id} rows={rows} row={t} data-key={t.id} className="anim-rise py-3 low:py-2" style={stagger(i, 70, fromMs)}>
            <TeamDot team={t} className="h-6 w-6" />
            <span className="min-w-0 flex-1 break-words text-lg">{teamName(t)}</span>
            <span className="hidden text-sm font-semibold sm:inline">{counted(t.members, 'player')}</span>
            <CountUp value={t.score} className="text-xl font-black tabular-nums" />
          </RankRow>
        ))}
      </ol>
    </>
  );
}

const Board = ({ title, order, fromMs, children }) => (
  <section className="anim-rise card p-5 low:px-4 low:py-3" style={stagger(order, 60, fromMs)}><h2 className="mb-3 text-xl font-extrabold low:mb-2">{title}</h2>{children}</section>
);

/**
 * Team standings and top players: side by side as soon as there is room for both.
 * `brief`: they share the screen with the answers, so list only as many players as fit on it.
 */
export function Boards({ players, teamBoard, teams = [], fromMs = 0, brief = false }) {
  const teamMode = teamBoard?.length > 0;
  return (
    <div className={clsx('grid grid-cols-1 items-start gap-4', teamMode && 'md:grid-cols-2')}>
      {teamMode && <Board title={say('Team standings')} order={0} fromMs={fromMs}><TeamList teams={teamBoard} fromMs={fromMs + 100} /></Board>}
      <Board title={teamMode ? say('Top individuals') : say('Leaderboard')} order={1} fromMs={fromMs}><PlayerList players={players} teams={teams} fromMs={fromMs + 100} brief={brief} /></Board>
    </div>
  );
}
