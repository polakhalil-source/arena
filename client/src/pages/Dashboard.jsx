import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Coins, Plus } from 'lucide-react';
import { Avatar } from '../components/Avatar.jsx';
import { Layout } from '../components/Layout.jsx';
import { PinForm } from '../components/PinForm.jsx';
import { QuizCard, QuizGrid } from '../components/QuizCards.jsx';
import { useQuizzes } from '../hooks/useQuizzes.js';
import { api, refreshUser } from '../lib/api.js';
import { currentHosting, forgetHosting } from '../lib/hosting.js';
import { say, sayWith } from '../lib/i18n.js';
import { whole } from '../lib/words.js';
import { useAuthStore } from '../store/auth.js';

const SHOWN = 6;

/** The way back for a host whose tab was closed while the room is still full of players. */
function RunningGame() {
  const [game, setGame] = useState(null);
  useEffect(() => {
    const hosting = currentHosting();
    if (!hosting) return;
    api.get(`/sessions/by-pin/${hosting.pin}`)
      .then(() => setGame(hosting))
      .catch((err) => { if (err.status === 404 || err.status === 410) forgetHosting(); });
  }, []);
  if (!game) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 paper rounded-2xl bg-gold p-5">
      <div className="min-w-0">
        <h2 className="text-xl font-extrabold">{say('You have a game open')}</h2>
        <p className="truncate font-semibold">{say('PIN')} {game.pin} · <bdi>{game.title}</bdi></p>
      </div>
      <Link to={`/host/room/${game.pin}`} className="btn-primary">{say('Return to the game')}</Link>
    </div>
  );
}

const Stat = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="text-xl font-extrabold tabular-nums">{value}</dd></div>
);

export function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const list = useQuizzes();
  useEffect(() => { refreshUser(); }, []); // a game may just have ended
  const stats = user?.stats || {};
  const accuracy = stats.totalAnswers ? Math.round((stats.correctAnswers / stats.totalAnswers) * 100) : 0;

  return (
    <Layout>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:space-y-8 sm:py-10">
        <RunningGame />
        <div className="flex items-center gap-4">
          <Avatar seed={user?.avatarSeed} size={76} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-3xl font-black leading-tight tracking-tight sm:text-4xl">{sayWith('Hey, {name}', { name: <bdi>{user?.displayName || user?.username}</bdi> })}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-ink-soft">{say('Level {level} · {xp} XP', { level: user?.level, xp: whole(user?.xp) })} · {whole(user?.coins)} <Coins className="h-4 w-4" role="img" aria-label={say('coins')} /></p>
          </div>
        </div>

        {/* On a phone: the way into a game, the quizzes, the numbers. With room to spare the first and the last form a column of their own. */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_1fr] lg:gap-8">
          <section className="rounded-2xl bg-brand p-5 text-white [--focus:#fff] lg:col-start-2 lg:row-start-1">
            <h2 className="mb-3 text-xl font-extrabold">{say('Join a game')}</h2>
            <PinForm className="lg:flex-col" button="btn-secondary paper [--focus:theme(colors.white)]" />
          </section>

          <section className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-extrabold">{say('My quizzes')}</h2>
              {list.quizzes?.length > 0 && <Link to="/quizzes/new" className="btn-secondary hidden sm:inline-flex"><Plus className="h-5 w-5" aria-hidden />{say('New quiz')}</Link>}
            </div>
            <QuizGrid {...list} quizzes={list.quizzes?.slice(0, SHOWN)} className="lg:grid-cols-2" renderCard={(q) => <QuizCard key={q.id} quiz={q} />} />
            {list.quizzes?.length > SHOWN && <Link to="/quizzes" className="btn-ghost mt-4 w-full">{say('View all {count}', { count: list.quizzes.length })}<ArrowRight className="h-5 w-5" aria-hidden /></Link>}
          </section>

          <section className="card p-5 lg:col-start-2 lg:row-start-2">
            <h2 className="mb-1 text-xl font-extrabold">{say('Your games')}</h2>
            <dl className="divide-y divide-line">
              <Stat label={say('Games played')} value={whole(stats.gamesPlayed)} />
              <Stat label={say('Games won')} value={whole(stats.gamesWon)} />
              <Stat label={say('Right answers')} value={`${accuracy}%`} />
            </dl>
          </section>
        </div>
      </div>
    </Layout>
  );
}
