import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { say } from '../lib/i18n.js';
import { counted } from '../lib/words.js';
import { Shape } from './Shape.jsx';
import { LoadFailed } from './Status.jsx';

const COVER = 'relative h-20 overflow-hidden sm:h-24';

/** Every quiz gets its own shapes on its cover, always the same ones. */
function Cover({ quiz }) {
  const pick = [...quiz.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (
    <div className={COVER} style={{ background: quiz.coverColor }} aria-hidden>
      <Shape index={pick} className="absolute -bottom-14 -left-6 h-40 w-40 rotate-12 text-white/20" />
      <Shape index={pick + 1 + (pick % 5)} className="absolute -right-8 -top-10 h-36 w-36 -rotate-12 text-white/15" />
    </div>
  );
}

export function QuizCard({ quiz, children }) {
  return (
    <div className="card flex flex-col overflow-hidden">
      <Cover quiz={quiz} />
      <div className="flex flex-1 flex-col p-4">
        <h3 dir="auto" className="line-clamp-2 break-words text-left rtl:text-right text-lg font-extrabold leading-snug">{quiz.title}</h3>
        {quiz.description && <p dir="auto" className="hint mt-1 line-clamp-2 text-left rtl:text-right">{quiz.description}</p>}
        <p className="hint mb-4 mt-1">{counted(quiz.questionCount, 'question')} · {say(quiz.visibility)} · {counted(quiz.playCount, 'play')}</p>
        <div className="mt-auto flex gap-2">
          <Link to={`/quizzes/${quiz.id}/edit`} className="btn-secondary flex-1 px-3">{say('Edit')}</Link>
          <Link to={`/host/${quiz.id}`} className="btn-primary flex-1 px-3">{say('Host')}</Link>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Stands where a card will be, in its size, so nothing jumps when the list arrives. */
const Placeholder = () => (
  <div className="card animate-pulse overflow-hidden" aria-hidden>
    <div className={`${COVER} bg-line`} />
    <div className="space-y-3 p-4"><div className="h-5 w-3/4 rounded bg-mist" /><div className="h-4 w-1/2 rounded bg-mist" /><div className="h-11 rounded-xl bg-mist" /></div>
  </div>
);

/** Loading, failed, empty, or the list itself. */
export function QuizGrid({ quizzes, error, reload, renderCard, className = 'lg:grid-cols-3' }) {
  if (error && !quizzes) return <LoadFailed error={error} onRetry={reload} />;
  if (quizzes && !quizzes.length) {
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <div className="mb-5 flex gap-2" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className={`choice-${i} grid h-12 w-12 place-items-center rounded-xl text-white shadow-edge`}><Shape index={i} /></span>)}</div>
        <p className="text-balance text-2xl font-extrabold">{say('No quizzes yet. Create your first one!')}</p>
        <p className="mb-6 mt-2 max-w-sm text-ink-soft">{say('Write a few questions, open a game, and the room joins from their phones.')}</p>
        <Link to="/quizzes/new" className="btn-primary min-h-12 px-6 text-lg"><Plus className="h-5 w-5" aria-hidden />{say('New quiz')}</Link>
      </div>
    );
  }
  return (
    <div className={clsx('grid grid-cols-1 gap-4 sm:grid-cols-2', className)}>
      {quizzes ? quizzes.map(renderCard) : <><p className="sr-only" role="status">{say('Loading your quizzes')}</p>{[0, 1, 2].map((i) => <Placeholder key={i} />)}</>}
    </div>
  );
}
