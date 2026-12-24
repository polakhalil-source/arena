import clsx from 'clsx';
import { Trophy } from 'lucide-react';
import { Avatar } from '../../components/Avatar.jsx';
import { Boards } from '../../components/Standings.jsx';
import { textOn } from '../../lib/color.js';
import { Confetti, CountUp, stagger } from '../../lib/anim.jsx';
import { say, sayWith } from '../../lib/i18n.js';
import { placeOf, winnersOf } from '../../lib/winners.js';
import { pts, teamName } from '../../lib/words.js';

const STEPS = {
  1: { height: 'h-48 sm:h-60', color: 'bg-gold' },
  2: { height: 'h-36 sm:h-44', color: 'bg-silver' },
  3: { height: 'h-28 sm:h-32', color: 'bg-bronze' },
};
// Second, first, third, as they stand next to each other. The first one arrives last. Level scores share a step.
const ORDER = [{ index: 1, delay: 500 }, { index: 0, delay: 900 }, { index: 2, delay: 200 }];

function Podium({ players }) {
  return (
    <div dir="ltr" className="mx-auto grid w-full max-w-3xl grid-cols-3 items-end gap-2 sm:gap-4">
      {ORDER.map(({ index, delay }) => {
        const p = players[index];
        if (!p) return <div key={index} />;
        const place = placeOf(players, p.score);
        return (
          <div key={index} className="anim-rise min-w-0 text-center" style={{ '--delay': `${delay}ms` }}>
            <Avatar seed={p.avatarSeed} size={place === 1 ? 104 : 76} />
            <p dir="auto" className="mb-2 mt-1 truncate text-lg font-extrabold sm:text-2xl">{p.nickname}</p>
            <div className={`grow-y ${STEPS[place].height} ${STEPS[place].color} flex flex-col items-center gap-2 rounded-t-2xl pt-4 paper`} style={{ '--delay': `${delay + 150}ms` }}>
              <span className="anim-pop grid h-12 w-12 place-items-center rounded-full bg-white text-2xl font-black sm:h-16 sm:w-16 sm:text-4xl" style={{ '--delay': `${delay + 450}ms` }}>{place}</span>
              <span className="text-lg font-black sm:text-2xl"><CountUp from={0} value={p.score} delayMs={delay + 200} /></span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const Names = ({ list }) => list.map((w, i) => <span key={w.id}>{i > 0 && say(' & ')}<bdi>{w.name ? teamName(w) : w.nickname}</bdi></span>);

/** The winning team, or the ones that share the first place, each on a board in its own colour. */
const WinningTeams = ({ teams }) => (
  <div className={clsx('mx-auto grid w-full max-w-4xl grid-cols-1 gap-4', teams.length > 1 && 'sm:grid-cols-2')}>
    {teams.map((t, i) => (
      <div key={t.id} className={clsx('anim-pop rounded-2xl px-6 py-7 text-center shadow-float low:py-4', textOn(t.color))} style={{ ...stagger(i, 150, 150), background: t.color }}>
        <p className="break-words text-5xl font-black tracking-tight sm:text-6xl">{teamName(t)}</p>
        <p className="mt-2 text-3xl font-extrabold"><CountUp from={0} value={t.score} delayMs={400} durationMs={1400} /> {pts(t.score)}</p>
      </div>
    ))}
  </div>
);

export function HostFinal({ game }) {
  const { settings, final: { leaderboard, teamLeaderboard, teamMode } } = game;
  const champions = winnersOf(teamMode ? teamLeaderboard : leaderboard);
  const podium = !teamMode && champions.length > 0;
  return (
    <div className="space-y-6 low:space-y-4">
      <div className="anim-pop flex flex-col items-center gap-3 text-center low:flex-row low:justify-center">
        <Trophy className="h-16 w-16 shrink-0 text-gold low:h-12 low:w-12" strokeWidth={2.25} aria-hidden />
        <h1 className="min-w-0 max-w-full text-balance break-words text-4xl font-black tracking-tight rtl:leading-snug sm:text-5xl">
          {champions.length ? sayWith(champions.length > 1 ? "It's a tie: {names}!" : teamMode ? 'Team {names} wins!' : '{names} wins!', { names: <Names list={champions} /> }) : say('Game Over!')}
        </h1>
      </div>
      {podium && <Podium players={leaderboard} />}
      {teamMode && champions.length > 0 && <WinningTeams teams={champions} />}
      {!(podium && leaderboard.length <= 3) && <Boards players={teamMode ? leaderboard.slice(0, 10) : leaderboard} teamBoard={teamMode ? teamLeaderboard : null} teams={settings.teams || []} fromMs={teamMode ? 500 : 1300} />}
      <Confetti count={130} />
    </div>
  );
}
