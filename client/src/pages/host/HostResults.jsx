import { Fragment, useState } from 'react';
import clsx from 'clsx';
import { ArrowLeftRight, Check, Dices, X, Zap } from 'lucide-react';
import { Avatar } from '../../components/Avatar.jsx';
import { MultiplierBadge } from '../../components/MultiplierBadge.jsx';
import { Picture } from '../../components/QuestionMedia.jsx';
import { Region, RegionImage } from '../../components/RegionImage.jsx';
import { Shape } from '../../components/Shape.jsx';
import { Boards } from '../../components/Standings.jsx';
import { Strokes } from '../../components/Strokes.jsx';
import { TeamDot, TeamPill } from '../../components/Team.jsx';
import { Confetti, stagger } from '../../lib/anim.jsx';
import { dirOf } from '../../lib/direction.js';
import { pageDir, say } from '../../lib/i18n.js';
import { CHOICE_TYPES, lookOf } from '../../lib/questionTypes.js';
import { sound } from '../../lib/sound.js';
import { Prompt, promptSize } from './HostQuestion.jsx';

const RIGHT = 'rounded-xl bg-correct-soft p-3 font-bold';
const Number = ({ children }) => <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-correct text-sm font-black text-white">{children}</span>;
const Caption = ({ children }) => <p className="text-center font-semibold text-ink-soft">{children}</p>;

function Faces({ list = [], max = 8 }) {
  if (!list.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center ps-1.5">
      {list.slice(0, max).map((a, i) => <span key={i} title={a.nickname} className="anim-pop -ms-1.5" style={stagger(i, 40, 300)}><Avatar seed={a.avatarSeed} size={32} /></span>)}
      {list.length > max && <span className="ms-2 text-sm font-extrabold"><bdi dir="ltr">+{list.length - max}</bdi></span>}
    </div>
  );
}

// On a wide screen things share one row if they can: that leaves room for the standings below them.
const COLUMNS = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-3', 6: 'lg:grid-cols-3' };

function Choices({ question, reveal }) {
  const { breakdown, answerers, correctChoiceIds = [], isPoll } = reveal;
  const counts = question.choices.map((c) => breakdown[c.id] || 0);
  const most = Math.max(1, ...counts);
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const oneRow = question.choices.every((c) => c.text.length <= 60) && !(isPoll && question.choices.length === 4) && COLUMNS[question.choices.length]; // a poll shows percentages too: four of those are too much for one row
  return (
    <>
      {isPoll && <Caption>{say('Poll results. No right or wrong!')}</Caption>}
      <div dir={dirOf(question)} className={clsx('grid grid-cols-1 gap-3 sm:grid-cols-2', oneRow)}>
        {question.choices.map((c, i) => {
          const right = correctChoiceIds.includes(c.id);
          const look = lookOf(question.type, i);
          const lit = right || isPoll; // the others give up their colour, so the eye goes to the right answer
          return (
            <div key={c.id} style={stagger(i, 80)} className={clsx('anim-rise rounded-xl p-4 text-lg font-bold leading-snug low:py-3', lit ? `choice-${look} text-white` : 'bg-mist')}>
              <div className="flex items-start gap-2.5">
                {right ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white paper text-correct"><Check className="h-5 w-5" strokeWidth={4} role="img" aria-label={say('Correct answer')} /></span> : <Shape index={look} className={clsx('mt-0.5 h-6 w-6', !lit && `choice-ink-${look}`)} />}
                <span dir="auto" className="min-w-0 flex-1 break-words">{c.text}</span>
                <span className="shrink-0 text-2xl font-black leading-none tabular-nums">{counts[i]}{isPoll && ` · ${Math.round((counts[i] / total) * 100)}%`}</span>
              </div>
              {/* Bars grow from nothing; the widest one is the most popular answer. */}
              <div className={clsx('mt-3 h-2.5 overflow-hidden rounded-full', lit ? 'bg-black/25' : 'bg-line dark:bg-page')}>
                <div className={clsx('grow-x h-full rounded-full', lit ? 'bg-white' : `choice-${look}`)} style={{ width: `${(counts[i] / most) * 100}%`, '--delay': '300ms' }} />
              </div>
              <Faces list={answerers?.[c.id]} />
            </div>
          );
        })}
      </div>
    </>
  );
}

const MARKS = [
  { correct: true, Icon: Check, label: 'Mark as correct', on: 'bg-correct text-white' },
  { correct: false, Icon: X, label: 'Mark as wrong', on: 'bg-wrong text-white' },
];

/** What people typed, each with the means to overrule the grading: a list of accepted answers never has everything. */
function TypedAnswers({ rows, onGrade }) {
  if (!rows.length) return <Caption>{say('No answers submitted.')}</Caption>;
  return (
    <div className={clsx('mx-auto grid grid-cols-1 gap-2', rows.length > 3 ? 'max-w-xl lg:max-w-none lg:grid-cols-2' : 'max-w-xl')}>
      <div className="col-span-full"><Caption>{say('Not graded the way you see it? Change it here, scores follow at once.')}</Caption></div>
      {rows.map((row, i) => (
        <div key={row.text} style={stagger(i, 60)} className={clsx('anim-rise flex items-center gap-2 rounded-xl px-3 py-2', row.correct ? 'bg-correct-soft' : 'bg-wrong-soft')}>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2 text-lg font-bold"><span dir="auto" className="min-w-0 break-words">{row.text}</span><span className="pe-1 tabular-nums">{row.count}</span></div>
            <Faces list={row.avatars} />
          </div>
          {MARKS.map(({ correct, Icon, label, on }) => (
            <button key={label} type="button" aria-label={`${say(label)}: ${row.text}`} aria-pressed={row.correct === correct} onClick={() => row.correct !== correct && onGrade(row.text, correct)}
              className={clsx('btn-icon', row.correct === correct ? on : 'bg-raised')}><Icon strokeWidth={3} aria-hidden /></button>
          ))}
        </div>
      ))}
    </div>
  );
}

const Typed = ({ reveal, onGrade }) => (
  <>
    <p className={`${RIGHT} mx-auto w-fit max-w-full break-words px-5 text-center text-xl`}><span className="hint font-semibold">{say('Accepted:')} </span><bdi>{reveal.acceptedAnswers.join(' · ')}</bdi></p>
    <TypedAnswers rows={reveal.breakdown.typed} onGrade={onGrade} />
  </>
);

/** Each blank with its answer; what people wrote in it opens on request, so the standings stay in view. */
function Blanks({ question, reveal, onGrade }) {
  return (
    <div dir={dirOf(question)} className={clsx('mx-auto grid w-full max-w-xl grid-cols-1 items-start gap-3', reveal.blanks.length > 1 && 'lg:max-w-none lg:grid-cols-2')}>
      {reveal.blanks.map((b, i) => {
        const rows = reveal.breakdown.blanks[i];
        return (
          <div key={b.id} style={stagger(i, 80)} className="anim-rise min-w-0">
            <p className={`${RIGHT} flex items-center gap-3 text-lg`}><Number>{i + 1}</Number><span dir="auto" className="min-w-0 flex-1 break-words">{b.acceptedAnswers.join(' · ')}</span></p>
            {rows.length > 0 && (
              <details dir={pageDir()}>
                <summary className="cursor-pointer rounded-lg px-3 py-3 text-sm font-bold text-primary">{say('What people wrote ({count})', { count: rows.length })}</summary>
                <TypedAnswers rows={rows} onGrade={(text, correct) => onGrade(text, correct, i)} />
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

const Stat = ({ label, value }) => <div className="p-3 low:flex low:items-baseline low:justify-center low:gap-2 low:p-2"><div className="text-2xl font-black tabular-nums sm:text-3xl low:text-xl">{value}</div><div className="hint font-semibold">{label}</div></div>;

function PartialStats({ stats }) {
  return (
    <div className="mx-auto grid w-full max-w-lg grid-cols-3 divide-x divide-line rtl:divide-x-reverse self-start rounded-xl border border-line text-center">
      <Stat label={say('Submitted')} value={stats.submittedCount} />
      <Stat label={say('Perfect')} value={stats.perfectCount} />
      <Stat label={say('Average')} value={`${Math.round(stats.averagePartial * 100)}%`} />
    </div>
  );
}

function Solution({ question, reveal }) {
  switch (reveal.type) {
    case 'ordering':
      return (
        <ol dir={dirOf(question)} className="mx-auto grid w-full max-w-xl grid-cols-1 gap-2 lg:max-w-none lg:grid-cols-2">
          {reveal.correctOrder.map((it, i) => <li key={it.id} style={stagger(i, 80)} className={`${RIGHT} anim-rise flex items-center gap-3 text-lg`}><Number>{i + 1}</Number><span dir="auto" className="min-w-0 flex-1 break-words">{it.text}{it.subtitle && <span className="hint block">{it.subtitle}</span>}</span></li>)}
        </ol>
      );
    case 'match':
      return (
        <div dir={dirOf(question)} className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {reveal.correctPairs.map((p, i) => <div key={p.id} style={stagger(i, 80)} className={`${RIGHT} anim-rise grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 break-words text-center text-lg`}><span dir="auto">{p.left}</span><ArrowLeftRight className="h-5 w-5 text-correct" aria-hidden /><span dir="auto">{p.right}</span></div>)}
        </div>
      );
    case 'hotspot':
      return (
        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <RegionImage src={question.imageUrl} maxHeight="30vh">{reveal.hotspots.map((h, i) => <Region key={h.id} region={h} label={`${i + 1}${h.label ? ` ${h.label}` : ''}`} className="anim-pop border-correct bg-correct/30" />)}</RegionImage>
        </div>
      );
    case 'classify':
      return (
        <div dir={dirOf(question)} className={clsx('grid grid-cols-1 items-start gap-3 sm:grid-cols-2', COLUMNS[reveal.categories.length])}>
          {reveal.categories.map((c, i) => (
            <div key={c.id} style={stagger(i, 80)} className="anim-rise overflow-hidden rounded-xl bg-mist">
              <h3 className={`choice-${i} flex items-center gap-2.5 px-4 py-2.5 text-lg font-extrabold text-white`}><Shape index={i} className="h-5 w-5" /><span dir="auto" className="min-w-0 flex-1 break-words">{c.name}</span></h3>
              <div className="flex flex-wrap gap-2 p-3">{reveal.classifyItems.filter((it) => it.categoryId === c.id).map((it) => <span key={it.id} dir="auto" className="max-w-full break-words rounded-lg bg-raised px-3 py-1.5 font-bold">{it.text}</span>)}</div>
            </div>
          ))}
        </div>
      );
    default: return null;
  }
}

const DRAWINGS_AT_ONCE = 12;

function Gallery({ reveal, teams }) {
  const [shown, setShown] = useState(DRAWINGS_AT_ONCE);
  const { drawings, breakdown: { draw } } = reveal;
  return (
    <>
      <Caption>{say('{count} of {total} players submitted a drawing', { count: draw.submittedCount, total: draw.totalParticipants })}</Caption>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {drawings.slice(0, shown).map((d, i) => (
          <figure key={d.participantId} style={stagger(i % DRAWINGS_AT_ONCE, 60)} className="anim-rise overflow-hidden rounded-xl border border-line">
            <Strokes strokes={d.strokes} />
            <figcaption className="flex items-center gap-2 bg-mist p-2">
              <Avatar seed={d.avatarSeed} size={32} />
              <span dir="auto" className="min-w-0 flex-1 truncate text-left rtl:text-right font-bold">{d.nickname}</span>
              {teams.filter((t) => t.id === d.teamId).map((t) => <Fragment key={t.id}><TeamDot team={t} className="h-4 w-4 sm:hidden" /><TeamPill team={t} className="hidden shrink-0 !px-2 !py-0.5 !text-xs sm:inline-block" /></Fragment>)}
            </figcaption>
          </figure>
        ))}
      </div>
      {drawings.length > shown && <button type="button" onClick={() => setShown(shown + DRAWINGS_AT_ONCE)} className="btn-secondary mx-auto flex">{say('Show more ({count})', { count: drawings.length - shown })}</button>}
    </>
  );
}

export function HostResults({ game }) {
  const { question, reveal, settings, send } = game;
  const teams = settings.teams || [];
  const { type, fastest, breakdown } = reveal;
  const grade = (text, correct, blank) => { sound.play('pop', { volume: 0.4 }); send('host:grade', { text, correct, blank }); };
  return (
    <div className="space-y-4 low:space-y-3">
      {/* A picture with spots on it stands beside the rest on a wide screen, or it would push the standings off it. */}
      <div className={clsx('anim-rise card space-y-5 border-0 p-5 shadow-float dark:ring-1 dark:ring-line-strong/50 md:p-7 low:p-4', type === 'hotspot' ? 'lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-4 lg:space-y-0' : 'low:space-y-3')}>
        <div className="space-y-5 lg:col-start-2 lg:self-end low:space-y-3">
          {(fastest || question.multiplier > 1) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {question.multiplier > 1 && <span className="anim-pop" style={{ '--delay': '300ms' }}><MultiplierBadge multiplier={question.multiplier}>{question.roundType === 'mystery' ? <><Dices className="h-4 w-4" aria-hidden />{say('It was {n}X points!', { n: question.multiplier })}</> : undefined}</MultiplierBadge></span>}
              {fastest && <span className="anim-pop flex max-w-full items-center gap-2 rounded-full bg-gold-soft px-3 py-1 font-bold" style={{ '--delay': '400ms' }}><Zap className="h-5 w-5 shrink-0" aria-hidden />{say('Fastest:')} <Avatar seed={fastest.avatarSeed} size={28} /><bdi>{fastest.nickname}</bdi> {say('{seconds}s', { seconds: (fastest.responseMs / 1000).toFixed(1) })}</span>}
            </div>
          )}
          <div className="flex flex-col items-center justify-center gap-4 low:flex-row low:gap-6">
            {question.imageUrl && type !== 'hotspot' && type !== 'draw' && <Picture src={question.imageUrl} className="max-h-[38vh] rounded-xl bg-white object-contain low:max-h-36 low:max-w-[40%]" />}
            <Prompt question={question} size={clsx(promptSize(question), 'min-w-0 max-w-full low:!text-2xl')} />
          </div>
        </div>
        {CHOICE_TYPES.includes(type) && <Choices question={question} reveal={reveal} />}
        {type === 'typing' && <Typed reveal={reveal} onGrade={grade} />}
        {type === 'fillblank' && <Blanks question={question} reveal={reveal} onGrade={grade} />}
        {type === 'draw' && <Gallery reveal={reveal} teams={teams} />}
        <Solution question={question} reveal={reveal} />
        {breakdown.partial && <PartialStats stats={breakdown.partial} />}
      </div>
      <Boards players={reveal.leaderboard.slice(0, 10)} teamBoard={settings.teamMode ? reveal.teamLeaderboard : null} teams={teams} fromMs={200} brief />
      {!reveal.isPoll && <Confetti count={40} />}
    </div>
  );
}
