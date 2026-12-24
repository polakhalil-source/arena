import { useSecondsLeft } from '../hooks/useSecondsLeft.js';
import { say } from '../lib/i18n.js';
import { Picture } from './QuestionMedia.jsx';

function AutoAdvance({ startedAt, seconds }) {
  const left = useSecondsLeft(startedAt + seconds * 1000);
  return <p className="pill tabular-nums">{say('Next in {left}s', { left })}</p>;
}

/** An announcement between questions, with the stage to itself. The server moves on by itself if it has a timer. */
export function SlideDisplay({ slide, startedAt, showTimer = false }) {
  const { text = '', imageUrl = '', autoplayDurationSec = 0 } = slide || {};
  const size = text.length > 120 ? 'text-3xl md:text-4xl' : text.length > 50 ? 'text-4xl md:text-5xl' : 'text-5xl md:text-7xl';
  return (
    <div className="mx-auto my-auto grid w-full max-w-4xl grid-cols-1 justify-items-center gap-6 py-6 text-center">
      {imageUrl && <Picture src={imageUrl} note={!text.trim()} className="anim-pop max-h-[45vh] rounded-2xl object-contain shadow-float" />}
      {text && <p dir="auto" className={`anim-rise max-w-full text-balance break-words font-black !leading-snug ${size}`}>{text}</p>}
      {showTimer && autoplayDurationSec > 0 && <AutoAdvance startedAt={startedAt} seconds={autoplayDurationSec} />}
    </div>
  );
}
