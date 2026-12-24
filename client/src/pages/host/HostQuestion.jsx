import clsx from 'clsx';
import { Keyboard, Palette } from 'lucide-react';
import { CountdownBar, CountdownNumber, CountdownSounds } from '../../components/Countdown.jsx';
import { MultiplierBadge } from '../../components/MultiplierBadge.jsx';
import { QuestionClips, QuestionPicture } from '../../components/QuestionMedia.jsx';
import { Shape } from '../../components/Shape.jsx';
import { dirOf } from '../../lib/direction.js';
import { say, sayWith } from '../../lib/i18n.js';
import { CHOICE_TYPES, TYPE_LABELS, lookOf } from '../../lib/questionTypes.js';

/** Things to put in order, to match or to sort. As large as the room for all of them allows. */
function itemLook(texts, rows = 1) {
  const few = texts.join('').length <= 200;
  const size = rows > 5 ? 'lg:text-2xl low:py-2 low:text-xl' : few ? 'lg:text-3xl low:py-2.5' : 'lg:text-2xl low:py-2.5 low:text-xl';
  return clsx('on-surface rounded-xl bg-raised px-5 py-3 text-center text-xl font-bold break-words shadow-edge dark:ring-1 dark:ring-line-strong/50', size);
}

/** For questions where the phones are the interesting part and the big screen waits. */
const Meanwhile = ({ Icon, children }) => (
  <div className="flex flex-col items-center gap-4 py-10 text-center low:py-6">
    <Icon className="h-20 w-20" strokeWidth={1.75} aria-hidden />
    <p className="text-balance text-2xl font-extrabold">{children}</p>
  </div>
);

/** What the room looks at while players answer. Nothing here may give the answer away. */
function Body({ question: q }) {
  if (CHOICE_TYPES.includes(q.type)) {
    const rows = Math.ceil(q.choices.length / 2);
    const height = q.imageUrl || q.videoUrl ? 'lg:min-h-24 low:min-h-16' : { 1: 'md:min-h-[24vh]', 2: 'md:min-h-[16vh]', 3: 'md:min-h-[11vh]' }[rows];
    const size = q.choices.every((c) => c.text.length <= 40) ? 'lg:!text-4xl' : 'lg:!text-2xl';
    return (
      <div dir={dirOf(q)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {q.choices.map((c, i) => {
          const look = lookOf(q.type, i);
          return (
            <div key={c.id} className={`choice-${look} tile anim-rise flex min-h-16 items-center gap-4 px-5 py-3 !text-xl lg:gap-6 lg:px-8 ${height} ${size}`} style={{ '--delay': `${i * 60}ms` }}>
              <Shape index={look} className="h-8 w-8 lg:h-12 lg:w-12" />
              <span dir="auto" className="min-w-0 flex-1 break-words text-start">{c.text}</span>
            </div>
          );
        })}
      </div>
    );
  }
  if (q.type === 'ordering') {
    const look = itemLook(q.items.map((it) => it.text));
    return <div dir={dirOf(q)} className="flex flex-wrap justify-center gap-3">{q.items.map((it) => <span key={it.id} dir="auto" className={`${look} max-w-full`}>{it.text}</span>)}</div>;
  }
  if (q.type === 'match') {
    const look = itemLook([...q.lefts, ...q.rights].map((it) => it.text), q.lefts.length);
    // The same edges as the board above, which stands between the clock and the count.
    return (
      <div dir={dirOf(q)} className="grid grid-cols-2 gap-3 md:mx-[8.25rem]">
        {[q.lefts, q.rights].map((side, i) => <div key={i} className="min-w-0 space-y-3 low:space-y-2">{side.map((it) => <p key={it.id} dir="auto" className={look}>{it.text}</p>)}</div>)}
      </div>
    );
  }
  if (q.type === 'classify') {
    const look = itemLook(q.classifyItems.map((it) => it.text));
    return (
      <div dir={dirOf(q)} className="space-y-6 low:space-y-4">
        <div className="flex flex-wrap justify-center gap-3">
          {q.categories.map((c, i) => <span key={c.id} className={`choice-${i} tile flex max-w-full items-center gap-3 px-6 py-4 !text-2xl`}><Shape index={i} /><span dir="auto" className="min-w-0 break-words">{c.name}</span></span>)}
        </div>
        <div className="flex flex-wrap justify-center gap-2">{q.classifyItems.map((it) => <span key={it.id} dir="auto" className={`${look} max-w-full`}>{it.text}</span>)}</div>
      </div>
    );
  }
  if (q.type === 'draw') return <Meanwhile Icon={Palette}>{say('Players are drawing. Their drawings appear here with the results.')}</Meanwhile>;
  if (q.type === 'typing') return <Meanwhile Icon={Keyboard}>{say('Players are typing their answers…')}</Meanwhile>;
  return null;
}

export function promptSize({ prompt, imageUrl, videoUrl }) {
  if (prompt.length > 220) return 'text-xl lg:text-2xl';
  if (prompt.length > 100 || imageUrl || videoUrl) return 'text-2xl lg:text-3xl';
  return prompt.length > 60 ? 'text-2xl sm:text-3xl lg:text-4xl' : 'text-2xl sm:text-3xl lg:text-5xl';
}

export function Prompt({ question: q, size = promptSize(q) }) {
  const className = clsx('text-balance break-words text-center font-extrabold !leading-normal', size);
  if (q.type !== 'fillblank') return <h1 dir="auto" className={className}>{q.prompt}</h1>;
  const segments = q.prompt.split(/_{3,}/g);
  return (
    <h1 dir="auto" className={className}>
      {segments.map((s, i) => <span key={i}>{s}{i < segments.length - 1 && <span className="mx-1 inline-block rounded-lg bg-primary-soft px-6 text-primary">?</span>}</span>)}
    </h1>
  );
}

export function HostQuestion({ game }) {
  const { question, opensAt, startedAt, answeredCount, totalParticipants } = game;
  const clock = { startedAt, limitSec: question.timeLimitSec };
  return (
    <div className="flex grow flex-col gap-4 low:gap-3">
      <CountdownSounds {...clock} />
      <CountdownBar {...clock} className="h-3" />
      {/* On a phone the clock and the count share the line above the question. On a big screen they stand beside it,
          and the board takes all the height that the answers leave. */}
      <div className="grid grid-cols-2 items-center gap-3 md:grow md:grid-cols-[7rem_minmax(0,1fr)_7rem] md:gap-5">
        <CountdownNumber {...clock} className="h-14 w-14 text-2xl md:h-28 md:w-28 md:text-6xl low:h-24 low:w-24 low:text-5xl" />
        <p className="text-end font-bold md:order-last md:text-center">{sayWith('{count} of {total} answered', { count: <span className="text-2xl font-black tabular-nums md:block md:text-6xl low:text-5xl">{answeredCount}</span>, total: totalParticipants })}</p>
        <div className="anim-rise card col-span-2 flex flex-col gap-4 border-0 p-5 shadow-float dark:ring-1 dark:ring-line-strong/50 md:col-span-1 md:h-full md:p-7 low:gap-3 low:p-5">
          <div className="flex items-center justify-center gap-2 font-bold text-ink-soft">{say(TYPE_LABELS[question.type])}<MultiplierBadge multiplier={question.multiplier}>{question.roundType === 'mystery' ? say('Mystery points') : undefined}</MultiplierBadge></div>
          <div className={clsx('flex flex-col gap-4 low:gap-3', question.imageUrl || question.videoUrl ? 'grow' : 'my-auto')}>
            <Prompt question={question} />
            {question.imageUrl && <QuestionPicture question={question} opensAt={opensAt} className="h-[30vh] grow" />}
            <QuestionClips question={question} autoPlay />
          </div>
        </div>
      </div>
      <Body question={question} />
    </div>
  );
}
