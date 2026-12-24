import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { CinematicIntro, useIntroPlaying } from '../../components/CinematicIntro.jsx';
import { CountdownBar, CountdownNumber, CountdownSounds } from '../../components/Countdown.jsx';
import { LanguageButton } from '../../components/LanguageButton.jsx';
import { useNextPicture } from '../../components/QuestionMedia.jsx';
import { EmoteBar, Reactions } from '../../components/Reactions.jsx';
import { Connecting, ConnectionBanner, MuteButton } from '../../components/RoomStatus.jsx';
import { SlideDisplay } from '../../components/SlideDisplay.jsx';
import { MessageScreen } from '../../components/Status.jsx';
import { ThemeButton } from '../../components/ThemeButton.jsx';
import { TeamPill } from '../../components/Team.jsx';
import { useRoomAudio } from '../../hooks/useRoomAudio.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { relay, say } from '../../lib/i18n.js';
import { paintBrowserBar } from '../../lib/theme.js';
import { PlayerLobby } from './PlayerLobby.jsx';
import { PlayerQuestion } from './PlayerQuestion.jsx';
import { PlayerFinal, PlayerReveal, spoken, toneOf } from './PlayerResults.jsx';
import { usePlayerGame } from './usePlayerGame.js';

/** The game is over for this phone, one way or another: say why, and what to do next. */
function Outside({ phase, error, pin }) {
  if (phase === 'replaced') {
    return <MessageScreen role="alert" title={say('Playing somewhere else')} text={relay(error)}><button type="button" onClick={() => window.location.reload()} className="btn-primary w-full">{say('Play here instead')}</button></MessageScreen>;
  }
  if (phase === 'kicked') return <MessageScreen role="alert" title={say("You've been removed")} text={relay(error)}><Link to="/join" className="btn-primary w-full">{say('Join another game')}</Link></MessageScreen>;
  const fixable = ['NICK_TAKEN', 'NICK_INVALID'].includes(error.code);
  return (
    <MessageScreen title={say('Could not join')} text={relay(error.message)}>
      <Link to={fixable ? `/join?pin=${pin}` : '/join'} className="btn-primary w-full">{fixable ? say('Choose again') : say('Join another game')}</Link>
    </MessageScreen>
  );
}

/** Turns the whole room green, red or brown (partly right) with a result, down to the bar of the browser. */
function useTone(tone) {
  useEffect(() => {
    if (!tone) return undefined;
    const root = document.documentElement;
    root.dataset.tone = tone;
    paintBrowserBar();
    return () => {
      delete root.dataset.tone;
      paintBrowserBar();
    };
  }, [tone]);
}

export function PlayRoom() {
  const { pin } = useParams();
  const game = usePlayerGame(pin);
  const { phase, question, opensAt, startedAt, room, team, answer } = game;
  const introPlaying = useIntroPlaying(phase === 'question' ? question : null, opensAt);
  const slide = phase === 'question' && question.type === 'slide';
  useWakeLock();
  useRoomAudio(phase, { quietInBackground: true });
  useNextPicture(game.nextImage, phase !== 'question' || slide);
  const tone = phase === 'reveal' ? toneOf(game.reveal) : '';
  useTone(tone);
  // Every new screen starts at its top, however far down the last one was read.
  useEffect(() => { window.scrollTo(0, 0); }, [phase, question?.index]);
  useEffect(() => {
    document.documentElement.classList.add('in-room');
    return () => document.documentElement.classList.remove('in-room');
  }, []);

  if (phase === 'connecting') return <Connecting />;
  if (['failed', 'kicked', 'replaced'].includes(phase)) return <Outside phase={phase} error={game.error} pin={pin} />;

  const answering = phase === 'question' && !slide && !introPlaying;
  const limitSec = question?.timeLimitSec;
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <p className="sr-only" role="status">{spoken(game, answering)}</p>
      {/* The plain colour of the room fades away in front of the new one. */}
      {tone && <div className="anim-clear fixed inset-0 z-[-1] bg-stage-plain" aria-hidden />}
      <div className="stage-bar sticky top-0 z-40 transition-colors duration-300">
        <ConnectionBanner />
        <header className="pt-safe mx-auto flex w-full max-w-2xl items-center gap-2 px-4 pb-2 short:pb-1">
          {question && phase !== 'finished'
            ? <span className="pill tabular-nums">{say('{n} / {total}', { n: question.index + 1, total: question.total })}</span>
            : <span dir="auto" className="min-w-0 truncate font-bold">{room.quizTitle}</span>}
          {team && phase !== 'lobby' && <TeamPill team={team} className={clsx('max-w-[40%] shrink-0 truncate', answering && 'flat:hidden')} />}
          <span className="flex-1" />
          {answering && <CountdownNumber startedAt={startedAt} limitSec={limitSec} className="h-12 min-w-12 px-1 text-2xl short:h-11 short:min-w-11" />}
          {phase === 'lobby' && <LanguageButton />}
          {!answering && <ThemeButton />}
          <MuteButton />
        </header>
        {answering && <div className="mx-auto max-w-2xl px-4 pb-3 short:pb-2"><CountdownBar startedAt={startedAt} limitSec={limitSec} /></div>}
      </div>

      <Reactions myId={game.me.id} />
      {answering && !answer && <CountdownSounds startedAt={startedAt} limitSec={limitSec} />}

      <div className={clsx('mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 px-4 flat:pb-3', tone === 'wrong' && 'anim-shake')}>
        {phase === 'lobby' && <PlayerLobby game={game} />}
        {slide && <SlideDisplay slide={question.slideContent} startedAt={startedAt} />}
        {introPlaying && <CinematicIntro key={opensAt} multiplier={question.multiplier} roundType={question.roundType} opensAt={opensAt} />}
        {answering && <PlayerQuestion key={question.index} game={game} />}
        {phase === 'reveal' && <PlayerReveal game={game} />}
        {phase === 'finished' && <PlayerFinal game={game} />}
        {/* The page fades out behind the bar: on a card of its own colour it would have no edge. */}
        {!(answering && !answer) && <div className="pb-safe pointer-events-none sticky bottom-0 z-30 mx-[calc(50%-50vw)] mt-auto bg-stage px-4 pt-8 transition-colors duration-300 [mask-image:linear-gradient(transparent,#000_2rem)]"><EmoteBar onReact={game.react} /></div>}
      </div>
    </div>
  );
}
