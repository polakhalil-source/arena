import { useState } from 'react';
import clsx from 'clsx';
import { Lock, Maximize2, Minimize2, Send, Snowflake, WifiOff } from 'lucide-react';
import { PowerCards } from '../../components/PowerCards.jsx';
import { QuestionClips, QuestionPicture } from '../../components/QuestionMedia.jsx';
import { useSecondsLeft } from '../../hooks/useSecondsLeft.js';
import { useSettled } from '../../hooks/useSettled.js';
import { serverNow } from '../../lib/clock.js';
import { dirOf } from '../../lib/direction.js';
import { say, sayWith } from '../../lib/i18n.js';
import { useConnection } from '../../lib/socket.js';
import { Dock, DockContext } from './inputs/Dock.jsx';
import { MultiChoice, SingleChoice } from './inputs/ChoiceInputs.jsx';
import { FillBlankInput, TypingInput } from './inputs/TextInputs.jsx';
import { ClassifyInput, MatchInput, OrderingInput } from './inputs/SortInputs.jsx';
import { DrawingInput, HotspotInput } from './inputs/PictureInputs.jsx';

const INPUTS = {
  mcq: SingleChoice, truefalse: SingleChoice, poll: SingleChoice, multi: MultiChoice, typing: TypingInput, fillblank: FillBlankInput,
  ordering: OrderingInput, match: MatchInput, classify: ClassifyInput, hotspot: HotspotInput, draw: DrawingInput,
};

/** The question on its board. A sentence with blanks brings a board of its own (FillBlankInput). */
function Prompt({ question, opensAt }) {
  const [large, setLarge] = useState(false);
  const { prompt, type, imageUrl, audioUrl, videoUrl } = question;
  const picture = imageUrl && type !== 'hotspot';
  const clip = audioUrl || videoUrl;
  if (type === 'fillblank' && !picture && !clip) return null;
  // On a phone the picture stands beside the question, or it would push answers off the screen. A tap makes it large.
  const foldable = picture && !clip && !['truefalse', 'fillblank'].includes(type);
  const beside = foldable && !large;
  const Size = large ? Minimize2 : Maximize2;
  return (
    <div className={clsx('card p-4 short:p-3 flat:py-2', beside ? 'grid grid-cols-[2fr_3fr] items-center gap-3 sm:block sm:space-y-3 flat:grid flat:grid-cols-[1fr_3fr] flat:space-y-0' : 'space-y-3 short:space-y-2')}>
      {picture && (
        <QuestionPicture question={question} opensAt={opensAt} hug={large} className={beside ? 'h-28 short:h-24 sm:h-[26vh] flat:h-20' : foldable ? 'max-h-[40vh] sm:h-[26vh] flat:h-[60vh] flat:max-h-none' : 'h-[26vh] short:h-[22vh]'}>
          {foldable && (
            <button type="button" onClick={() => setLarge(!large)} aria-label={large ? say('Make the picture smaller') : say('Make the picture larger')} className="absolute inset-0 grid place-items-end rounded-xl p-1 sm:hidden flat:grid">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-raised"><Size className="h-4 w-4" aria-hidden /></span>
            </button>
          )}
        </QuestionPicture>
      )}
      <QuestionClips question={question} />
      {type !== 'fillblank' && (
        <h1 dir="auto" className={clsx('text-balance break-words text-center font-extrabold !leading-normal', prompt.length > 160 ? 'text-lg' : prompt.length > 80 || picture ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl short:text-xl', 'flat:text-lg')}>{prompt}</h1>
      )}
    </div>
  );
}

const textOf = (question, response) => {
  const names = (ids) => question.choices?.filter((c) => ids.includes(c.id)).map((c) => c.text).join('، ');
  return response?.text || response?.blanks?.join('، ') || (response?.choiceId && names([response.choiceId])) || (response?.choiceIds && names(response.choiceIds)) || '';
};

function Answered({ question, answer }) {
  const online = useConnection((s) => s.online);
  const text = textOf(question, answer.response);
  const Icon = answer.sent ? Lock : online ? Send : WifiOff;
  return (
    <div className="anim-pop my-auto space-y-4 py-6 text-center" role="status">
      <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-white paper text-brand"><Icon className="h-11 w-11" strokeWidth={2.5} aria-hidden /></span>
      <h1 className="text-balance text-4xl font-black tracking-tight rtl:leading-snug">{answer.sent ? say('Answer locked in') : online ? say('Sending your answer…') : say('Saved on your phone')}</h1>
      {text && <p dir="auto" className="card mx-auto w-fit max-w-full break-words px-5 py-3 text-xl font-bold">{text}</p>}
      <p className="text-lg font-semibold">{answer.sent || online ? say('Hang tight, waiting for the results.') : say('It will be sent the moment you are back online.')}</p>
    </div>
  );
}

function Frozen({ frozen }) {
  const [deadline] = useState(() => serverNow() + (frozen.until - Date.now()));
  const seconds = useSecondsLeft(deadline);
  return (
    <div className="anim-fade fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-primary/95 text-center" role="alert">
      <Snowflake className="h-24 w-24" aria-hidden />
      <p className="text-5xl font-black tracking-tight">{say('Frozen!')}</p>
      {frozen.from && <p className="text-xl font-bold">{sayWith('by {name}', { name: <bdi>{frozen.from}</bdi> })}</p>}
      <p className="grid h-20 w-20 place-items-center rounded-full bg-white text-4xl font-black tabular-nums paper">{seconds}</p>
    </div>
  );
}

export function PlayerQuestion({ game }) {
  const { question, opensAt, answer, hiddenChoiceIds, powerups, shields, doubleNext, cards, frozen, submit, draft, playCard } = game;
  const settled = useSettled(question.index); // the answers come up where the reactions were a moment ago
  if (answer) return <Answered question={question} answer={answer} />;
  const Input = INPUTS[question.type];
  const hand = powerups.length || shields || doubleNext ? <PowerCards powerups={powerups} defs={cards} shields={shields} doubleNext={doubleNext} onPlay={playCard} /> : null;
  return (
    <DockContext.Provider value={{ cards: hand, dir: dirOf(question) }}>
      <Prompt question={question} opensAt={opensAt} />
      <div className={clsx('contents', !settled && 'pointer-events-none [&_input]:pointer-events-auto')}>
        {Input ? <Input question={question} hiddenChoiceIds={hiddenChoiceIds} onSubmit={submit} draft={draft} /> : <Dock />}
      </div>
      {frozen && <Frozen frozen={frozen} />}
    </DockContext.Provider>
  );
}
