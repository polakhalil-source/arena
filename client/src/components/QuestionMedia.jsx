import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { EyeOff } from 'lucide-react';
import { useRetry } from '../hooks/useRetry.js';
import { serverNow } from '../lib/clock.js';
import { say } from '../lib/i18n.js';
import { music } from '../lib/music.js';

const LONGEST_WAIT_MS = 8000;

/**
 * The picture of a question, as large as the box it is given. The box is there from the start:
 * a picture that arrives late and pushes the answers down makes people tap the wrong one.
 * In a memory question it goes away after a few seconds, counted from when this screen really
 * had it to show, so that a slow connection does not use them up. `children` lie on the picture.
 * `hug` is for a picture that is there already: the box is no higher than it needs to be.
 */
export function QuestionPicture({ question: { type, imageUrl, flashDurationSec }, opensAt, hug, className, children }) {
  const flashMs = type === 'hotspot' ? 0 : flashDurationSec * 1000;
  const [failed, setFailed] = useState(false);
  const tries = useRetry(failed);
  const [shape, setShape] = useState(null); // width / height, once it is known
  const [loadedAt, setLoadedAt] = useState(Infinity);
  const [hidden, setHidden] = useState(() => flashMs > 0 && serverNow() >= opensAt + LONGEST_WAIT_MS + flashMs);
  const hideAt = Math.min(Math.max(opensAt, loadedAt), opensAt + LONGEST_WAIT_MS) + flashMs;
  useEffect(() => {
    if (!flashMs) return undefined;
    const timer = setTimeout(() => setHidden(true), Math.max(0, hideAt - serverNow()));
    return () => clearTimeout(timer);
  }, [flashMs, hideAt]);

  function onLoad({ currentTarget: { naturalWidth, naturalHeight } }) {
    setShape(naturalWidth / naturalHeight || 1);
    setLoadedAt(serverNow());
    setFailed(false);
  }

  return (
    <div className={clsx('relative w-full [container-type:size]', className)} style={hug && shape ? { aspectRatio: shape } : undefined}>
      {hidden ? <p className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-mist p-2 text-center font-semibold text-ink-soft"><EyeOff className="h-8 w-8 flat:h-6 flat:w-6" aria-hidden /><span>{say('Picture hidden')}<span className="hidden sm:inline flat:hidden">. {say('What do you remember?')}</span></span></p>
        : (
          <>
            {failed && <p className="hint absolute inset-0 grid place-items-center text-center">{say('The picture could not be loaded.')}</p>}
            <div className={clsx('absolute inset-0 m-auto transition-opacity duration-200', !shape && 'opacity-0')} style={shape && { width: `min(100cqw, ${shape.toFixed(3)} * 100cqh)`, aspectRatio: shape }}>
              {/* White, for drawings and maps without a background of their own: their lines are usually dark. */}
              <img key={tries} src={imageUrl} alt="" className="h-full w-full rounded-xl bg-white object-contain" onLoad={onLoad} onError={() => setFailed(true)} />
              {shape && children}
            </div>
          </>
        )}
    </div>
  );
}

/** A picture that is not part of an open question: a slide's, or the one above the results. */
export function Picture({ src, className, note }) {
  const [failed, setFailed] = useState(false);
  const tries = useRetry(failed);
  return (
    <>
      <img key={tries} src={src} alt="" className={className} hidden={failed} onLoad={() => setFailed(false)} onError={() => setFailed(true)} />
      {failed && note && <p className="text-xl font-semibold">{say('The picture could not be loaded.')}</p>}
    </>
  );
}

/** A clip has the room to itself: the music steps back while one is playing with sound. */
const stepBack = ({ currentTarget: clip }) => music.hush(!clip.paused && !clip.ended && !clip.muted);
const CLIP_EVENTS = { onPlay: stepBack, onPause: stepBack, onEnded: stepBack, onVolumeChange: stepBack };

/** `as`: 'audio' or 'video'. */
function Clip({ as: Tag, preload, className, ...rest }) {
  const [failed, setFailed] = useState(false);
  const tries = useRetry(failed);
  return (
    <>
      <Tag key={tries} controls preload={tries ? 'auto' : preload} className={className} hidden={failed} onLoadedMetadata={() => setFailed(false)} onError={() => setFailed(true)} {...CLIP_EVENTS} {...rest} />
      {failed && <p className="hint text-center">{say(Tag === 'audio' ? 'The sound could not be loaded.' : 'The video could not be loaded.')}</p>}
    </>
  );
}

/** The question's own sound and video. They start by themselves on the host's screen only, where the video takes the room that is left: sixty phones playing a clip slightly out of step is just noise. */
export function QuestionClips({ question: { audioUrl, videoUrl }, autoPlay = false }) {
  useEffect(() => () => music.hush(false), []);
  return (
    <>
      {audioUrl && <Clip as="audio" src={audioUrl} autoPlay={autoPlay} preload={autoPlay ? 'auto' : 'none'} className="w-full" />}
      {videoUrl && (
        <div className={autoPlay ? 'relative h-[30vh] grow md:h-auto md:min-h-[24vh]' : undefined}>
          <Clip as="video" src={videoUrl} autoPlay={autoPlay} muted={autoPlay} playsInline preload={autoPlay ? 'auto' : 'metadata'}
            className={clsx('rounded-xl', autoPlay ? 'absolute inset-0 m-auto h-full max-w-full' : 'mx-auto max-h-[40vh] w-full')} />
        </div>
      )}
    </>
  );
}

let fetched = null; // held on to, so that the browser does not throw it away before it is shown

/** While everybody looks at the results, the next picture is already on its way. */
export function useNextPicture(url, idle) {
  useEffect(() => {
    if (!url || !idle) return;
    fetched = new Image();
    fetched.src = url;
  }, [url, idle]);
}
