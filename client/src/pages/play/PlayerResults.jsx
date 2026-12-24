import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeftRight, ChartColumn, Check, Coins, Crown, Dices, Flag, Flame, Hand, Palette, Star, StarHalf, TimerOff, Trophy, X, Zap } from 'lucide-react';
import { Avatar } from '../../components/Avatar.jsx';
import { Region, RegionImage } from '../../components/RegionImage.jsx';
import { Shape } from '../../components/Shape.jsx';
import { FairScoreNote, RankRow } from '../../components/Standings.jsx';
import { Waiting } from '../../components/Status.jsx';
import { Strokes } from '../../components/Strokes.jsx';
import { TeamDot, TeamPill } from '../../components/Team.jsx';
import { Confetti, CountUp } from '../../lib/anim.jsx';
import { dirOf } from '../../lib/direction.js';
import { pageDir, say, sayWith } from '../../lib/i18n.js';
import { lookOf } from '../../lib/questionTypes.js';
import { winnersOf } from '../../lib/winners.js';
import { counted, gain, pts, teamName, whole } from '../../lib/words.js';

const Solution = ({ title, dir, children }) => (
  <div className="mx-auto max-w-md">
    <h2 className="mb-2 font-bold">{title}</h2>
    <div dir={dir} className="text-start">{children}</div>
  </div>
);

/** One part of an answer, marked as right or wrong. `right` is undefined for somebody who did not answer. */
function Part({ right, as: Tag = 'div', children }) {
  const Icon = right ? Check : X;
  return (
    <Tag className={clsx('flex items-center gap-2.5 rounded-xl px-3 py-2 font-semibold', right === undefined ? 'bg-mist' : right ? 'bg-correct-soft' : 'bg-wrong-soft')}>
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {right !== undefined && <Icon className={clsx('h-5 w-5 shrink-0', right ? 'text-correct' : 'text-wrong')} strokeWidth={3.5} role="img" aria-label={right ? say('You got this right') : say('You got this wrong')} />}
    </Tag>
  );
}

const Numbered = ({ number, children }) => (
  <span className="flex gap-2.5"><span className="w-4 font-black">{number}</span><span dir="auto" className="min-w-0 flex-1 break-words">{children}</span></span>
);

/** The right answer, shown the way this kind of question asks for it. */
function CorrectAnswer({ reveal, question, drawing }) {
  const { type, yourResponse: yours } = reveal;
  const dir = question ? dirOf(question) : pageDir();
  if (['mcq', 'truefalse', 'multi'].includes(type) && !(reveal.correct && reveal.partial === 1)) {
    const right = (question?.choices || []).map((c, i) => ({ ...c, look: lookOf(type, i) })).filter((c) => reveal.correctChoiceIds.includes(c.id));
    return (
      <Solution dir={dir} title={right.length > 1 ? say('Correct answers:') : say('Correct answer:')}>
        <div className="space-y-2">
          {right.map((c) => <p key={c.id} className={`choice-${c.look} tile flex items-center gap-3 px-4 py-3`}><Shape index={c.look} /><span dir="auto" className="min-w-0 flex-1 break-words">{c.text}</span></p>)}
        </div>
      </Solution>
    );
  }
  if (type === 'typing' && !reveal.correct) {
    return (
      <Solution title={reveal.acceptedAnswers.length > 1 ? say('Accepted answers:') : say('Accepted answer:')}>
        <div className="space-y-2">
          <Part right><bdi>{reveal.acceptedAnswers.join(' · ')}</bdi></Part>
          {yours?.text && <Part right={false}>{sayWith('You typed {answer}', { answer: <bdi>{yours.text}</bdi> })}</Part>}
        </div>
      </Solution>
    );
  }
  if (type === 'ordering') {
    return (
      <Solution dir={dir} title={say('Correct order:')}>
        <ol className="space-y-1.5">
          {reveal.correctOrder.map((it, i) => (
            <Part key={it.id} as="li" right={yours ? yours.hits.includes(it.id) : undefined}>
              <Numbered number={i + 1}>{it.text}{it.subtitle && <span className="hint block">{it.subtitle}</span>}</Numbered>
            </Part>
          ))}
        </ol>
      </Solution>
    );
  }
  if (type === 'match') {
    return (
      <Solution dir={dir} title={say('Correct pairs:')}>
        <div className="space-y-1.5">
          {reveal.correctPairs.map((p) => (
            <Part key={p.id} right={yours ? yours.hits.includes(p.id) : undefined}>
              <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <span dir="auto" className="break-words">{p.left}</span><ArrowLeftRight className="h-4 w-4 text-ink-soft" aria-hidden /><span dir="auto" className="break-words">{p.right}</span>
              </span>
            </Part>
          ))}
        </div>
      </Solution>
    );
  }
  if (type === 'fillblank') {
    return (
      <Solution dir={dir} title={reveal.blanks.length > 1 ? say('Correct answers:') : say('Correct answer:')}>
        <ol className="space-y-1.5">
          {reveal.blanks.map((b, i) => {
            const right = yours ? Boolean(yours.blankResults?.[i]) : undefined;
            return (
              <Part key={b.id} as="li" right={right}>
                <Numbered number={i + 1}>
                  {b.acceptedAnswers[0]}
                  {right === false && yours.blanks?.[i] && <span dir={pageDir()} className="hint block text-start">{sayWith('You wrote {answer}', { answer: <bdi>{yours.blanks[i]}</bdi> })}</span>}
                </Numbered>
              </Part>
            );
          })}
        </ol>
      </Solution>
    );
  }
  if (type === 'hotspot') {
    return (
      <Solution title={reveal.hotspots.length === 1 ? say('The correct spot:') : say('The correct spots:')}>
        <RegionImage src={question.imageUrl} maxHeight="40vh">
          {reveal.hotspots.map((h, i) => <Region key={h.id} region={h} label={h.label || i + 1} />)}
          {(yours?.clicks || []).map((c, i) => <span key={i} className="absolute -ml-2.5 -mt-2.5 h-5 w-5 rounded-full bg-wrong ring-[3px] ring-white" style={{ left: `${c.x}%`, top: `${c.y}%` }} />)}
        </RegionImage>
      </Solution>
    );
  }
  if (type === 'classify') {
    return (
      <Solution dir={dir} title={say('Correct sorting:')}>
        <div className="space-y-3">
          {reveal.categories.map((c, i) => (
            <div key={c.id} className="space-y-1.5">
              <h3 className={`choice-${i} tile flex items-center gap-2 px-3 py-1.5`}><Shape index={i} className="h-4 w-4" /><span dir="auto" className="min-w-0 flex-1 break-words">{c.name}</span></h3>
              {reveal.classifyItems.filter((it) => it.categoryId === c.id).map((it) => <Part key={it.id} right={yours ? yours.hits.includes(it.id) : undefined}><span dir="auto" className="block">{it.text}</span></Part>)}
            </div>
          ))}
        </div>
      </Solution>
    );
  }
  if (type === 'draw' && drawing) {
    return <Solution title={say("Your drawing. Everybody's are on the big screen!")}><Strokes strokes={drawing} className="rounded-xl border border-line" /></Solution>;
  }
  return null;
}

const HalfStar = (props) => <span className="grid [&>*]:[grid-area:1/1]"><Star {...props} /><StarHalf {...props} fill="currentColor" /></span>;

/** What to say about an answer, and which colour the whole room takes (see [data-tone] in index.css). */
function verdict({ answered, missed, correct, partial, isPoll, isDraw }) {
  if (missed) return { Icon: Hand, title: say('You missed this one'), tone: '' };
  if (!answered) return { Icon: TimerOff, title: say('Time ran out'), tone: '' };
  if (isDraw) return { Icon: Palette, title: say('Drawing submitted!'), tone: '' };
  if (isPoll) return { Icon: ChartColumn, title: say('Thanks for voting!'), tone: '' };
  if (partial > 0 && partial < 1) return { Icon: HalfStar, title: say('Partly right ({percent}%)', { percent: Math.round(partial * 100) }), tone: 'partly' };
  if (correct) return { Icon: Check, title: say('Correct!'), tone: 'correct' };
  return { Icon: X, title: say('Not quite'), tone: 'wrong' };
}
export const toneOf = (reveal) => verdict(reveal).tone;

const championsOf = ({ room, final }) => winnersOf(room.teamMode ? final.teamLeaderboard : final.leaderboard);
const hasWon = (game) => championsOf(game).some((c) => c.id === (game.room.teamMode ? game.team?.id : game.me.id));

/** The news of each new screen in one sentence, for whoever listens to the phone instead of looking at it. */
export function spoken(game, answering) {
  const { phase, question, reveal, final } = game;
  if (answering) return say('Question {n} of {total}: {text}', { n: question.index + 1, total: question.total, text: question.prompt.replace(/_{3,}/g, say('blank')) });
  if (phase === 'question' && question.type === 'slide') return question.slideContent.text;
  if (phase === 'reveal') return say('{verdict} {points}, place {place}', { verdict: verdict(reveal).title, points: counted(reveal.pointsEarned, 'point'), place: reveal.placement });
  if (phase === 'finished') return say(hasWon(game) ? 'You won! Place {place} of {total}' : 'The game is over. Place {place} of {total}', { place: final.you.place, total: final.you.of });
  return '';
}

const Disc = ({ Icon }) => <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-white text-stage flat:h-16 flat:w-16"><Icon className="h-14 w-14 flat:h-10 flat:w-10" strokeWidth={3} aria-hidden /></span>;

const Stat = ({ label, children }) => (
  <div className="px-2 py-3"><div className="flex items-center justify-center gap-1 text-2xl font-black tabular-nums">{children}</div><div className="hint font-semibold">{label}</div></div>
);

export function PlayerReveal({ game }) {
  const { reveal, question, answer, hostOnline } = game;
  const { Icon, title } = verdict(reveal);
  const perfect = reveal.correct && reveal.partial === 1 && !reveal.isDraw;
  const solution = CorrectAnswer({ reveal, question, drawing: answer?.response?.strokes });
  const last = question && question.index + 1 >= question.total;
  return (
    <div className="my-auto space-y-4 py-2 text-center">
      <div className="anim-pop">
        <Disc Icon={Icon} />
        <h1 className="mt-3 text-balance text-5xl font-black tracking-tight rtl:leading-snug">{title}</h1>
      </div>
      {reveal.pointsEarned > 0 && <p className="anim-pop mx-auto w-fit rounded-full bg-black/25 px-6 py-1.5 text-3xl font-black tabular-nums" style={{ '--delay': '150ms' }}>{gain(reveal.pointsEarned)} {pts(reveal.pointsEarned)}</p>}
      {(question?.multiplier > 1 || reveal.doubled || reveal.isFastest) && (
        <div className="flex flex-wrap justify-center gap-2">
          {question?.multiplier > 1 && <span className="pill">{question.roundType === 'mystery' && <Dices className="h-4 w-4" aria-hidden />}{say('{n}X points', { n: question.multiplier })}</span>}
          {reveal.doubled && <span className="pill"><Dices className="h-4 w-4" aria-hidden />{reveal.pointsEarned > 0 ? say('Double or Nothing: twice the points') : say('Double or Nothing: no points')}</span>}
          {reveal.isFastest && <span className="pill paper !bg-gold"><Zap className="h-4 w-4" aria-hidden />{say('Fastest correct answer!')}</span>}
        </div>
      )}
      <div className="anim-rise card divide-y divide-line" style={{ '--delay': '100ms' }}>
        <div className="grid grid-cols-3 divide-x divide-line rtl:divide-x-reverse">
          <Stat label={say('Score')}><CountUp from={reveal.totalScore - reveal.pointsEarned} value={reveal.totalScore} delayMs={400} /></Stat>
          <Stat label={say('Place')}>{say('#{place}', { place: reveal.placement })}</Stat>
          <Stat label={say('Streak')}><Flame className={clsx('h-6 w-6', reveal.streak ? 'text-tile-0' : 'text-line-strong')} aria-hidden />{reveal.streak}</Stat>
        </div>
        {solution && <div className="p-4">{solution}</div>}
      </div>
      <div className="space-y-3 pt-1">
        <p className="font-semibold">{!hostOnline ? say('The host stepped away. Hang tight…') : last ? say('Waiting for the final results…') : say('Waiting for the next question…')}</p>
        <Waiting />
      </div>
      {perfect && <Confetti key={reveal.questionIndex} count={40} />}
    </div>
  );
}

function Winners({ champions, teamMode, iWon }) {
  if (!champions.length) return null;
  if (iWon && !teamMode) return <p className="flex items-center justify-center gap-2 text-xl font-bold"><Crown aria-hidden />{say('Champion of the arena')}</p>;
  return (
    <div className="space-y-3 text-lg font-semibold">
      <p className="flex flex-wrap items-center justify-center gap-2">
        {champions.map((c) => (teamMode ? <TeamPill key={c.id} team={c} className="px-4 !text-lg">{say('Team {name}', { name: teamName(c) })}</TeamPill> : <bdi key={c.id} className="min-w-0 break-words text-xl font-extrabold">{c.nickname}</bdi>))}
      </p>
      <p className="text-balance">{iWon ? (champions.length > 1 ? say('share the crown!') : say('takes the crown!')) : say('won this one. Better luck next time!')}</p>
    </div>
  );
}

export function PlayerFinal({ game }) {
  const { me, team, room, final: { leaderboard, teamLeaderboard, you }, reward } = game;
  const iWon = hasWon(game);
  const Icon = iWon ? Trophy : Flag;
  return (
    <div className="space-y-4 text-center">
      <div className={clsx('anim-pop space-y-4 rounded-3xl px-2 py-8 flat:space-y-2 flat:py-3', iWon && 'paper bg-gold shadow-float')}>
        <span className={clsx('mx-auto grid h-28 w-28 place-items-center rounded-full bg-white paper flat:h-16 flat:w-16', iWon ? 'text-partly' : 'text-brand')}><Icon className="h-16 w-16 flat:h-10 flat:w-10" strokeWidth={2.25} aria-hidden /></span>
        <h1 className="text-balance text-5xl font-black tracking-tight rtl:leading-snug">{iWon ? say('YOU WON!') : say('Game Over!')}</h1>
        <Winners champions={championsOf(game)} teamMode={room.teamMode} iWon={iWon} />
      </div>
      <div className="card grid grid-cols-2 divide-x divide-line rtl:divide-x-reverse">
        <Stat label={say('Score')}>{whole(you.score)}</Stat>
        <Stat label={say('Place')}>{say('#{place} of {total}', { place: you.place, total: you.of })}</Stat>
        {reward && <p className="col-span-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-line !border-x-0 p-3 font-bold"><span>{say('{xp} XP', { xp: gain(reward.xp) })}</span><span className="flex items-center gap-1">{gain(reward.coins)}<Coins className="h-5 w-5 text-tile-2" role="img" aria-label={say('coins')} /></span><span className="hint">{say('Now level {level}', { level: reward.level })}</span></p>}
      </div>
      {room.teamMode && (
        <section className="card p-4 text-start">
          <h2 className="mb-3 text-xl font-extrabold">{say('Team standings')}</h2>
          <FairScoreNote teams={teamLeaderboard} />
          <ol className="space-y-2">
            {teamLeaderboard.map((t) => (
              <RankRow key={t.id} rows={teamLeaderboard} row={t} mine={t.id === team?.id} className="py-2.5">
                <TeamDot team={t} className="h-5 w-5" />
                <span className="min-w-0 flex-1 break-words">{teamName(t)}</span>
                <span className="font-black tabular-nums">{whole(t.score)}</span>
              </RankRow>
            ))}
          </ol>
        </section>
      )}
      <section className="card p-4 text-start">
        <h2 className="mb-3 text-xl font-extrabold">{room.teamMode ? say('Top individuals') : say('Leaderboard')}</h2>
        <ol className="space-y-2">
          {leaderboard.map((p) => {
            const t = room.teams.find((x) => x.id === p.teamId);
            return (
              <RankRow key={p.id} rows={leaderboard} row={p} mine={p.id === me.id} className="py-2">
                <Avatar seed={p.avatarSeed} size={36} />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-left rtl:text-right">{p.nickname}</span>
                  {t && <span className="flex items-center gap-1.5 text-sm font-semibold"><TeamDot team={t} className="h-3 w-3" />{teamName(t)}</span>}
                </span>
                <span className="font-black tabular-nums">{whole(p.score)}</span>
              </RankRow>
            );
          })}
        </ol>
      </section>
      <Link to="/join" className="btn-secondary min-h-12 w-full text-lg">{say('Join another game')}</Link>
      {(iWon || you.place <= 3) && <Confetti count={iWon ? 110 : 50} />}
    </div>
  );
}
