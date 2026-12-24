import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, Users } from 'lucide-react';
import { CinematicIntro, useIntroPlaying } from '../../components/CinematicIntro.jsx';
import { LanguageButton } from '../../components/LanguageButton.jsx';
import { LogoMark } from '../../components/Layout.jsx';
import { useNextPicture } from '../../components/QuestionMedia.jsx';
import { Reactions } from '../../components/Reactions.jsx';
import { Connecting, ConnectionBanner, MuteButton } from '../../components/RoomStatus.jsx';
import { SlideDisplay } from '../../components/SlideDisplay.jsx';
import { MessageScreen } from '../../components/Status.jsx';
import { ThemeButton } from '../../components/ThemeButton.jsx';
import { useRoomAudio } from '../../hooks/useRoomAudio.js';
import { useSettled } from '../../hooks/useSettled.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { relay, say } from '../../lib/i18n.js';
import { counted } from '../../lib/words.js';
import { askConfirm } from '../../store/ui.js';
import { HostFinal } from './HostFinal.jsx';
import { HostLobby } from './HostLobby.jsx';
import { PlayersPanel } from './HostPlayers.jsx';
import { HostQuestion } from './HostQuestion.jsx';
import { HostResults } from './HostResults.jsx';
import { useHostGame } from './useHostGame.js';

const PlayersButton = ({ count, onClick }) => (
  <button type="button" onClick={onClick} className="btn-ghost gap-1.5 px-2" aria-label={say('Players ({count})', { count })} title={say('Players')}><Users aria-hidden /><span className="tabular-nums">{count}</span></button>
);

/** The host's controls: always at the top, always in the same place, whatever is on screen below. */
function ControlBar({ pin, game, onShowPlayers }) {
  const { phase, question, participants, busy, closing, send } = game;
  const navigate = useNavigate();
  const from = question?.index;
  const onward = question && question.index + 1 >= question.total ? say('See final results') : say('Next question');
  const end = async () => {
    const lobby = phase === 'lobby';
    const about = lobby ? { title: say('Close this game?'), body: say('The PIN stops working, and everybody who has joined is sent out.') } : { title: say('End the game now?'), body: say('Everybody will see the final results.') };
    if (!await askConfirm({ ...about, confirmLabel: say('End game'), danger: true })) return;
    const ended = await send('host:end');
    if (ended && lobby) navigate('/dashboard'); // there are no results to look at
  };
  const next = () => send('host:next', { from });
  const settled = useSettled(`${phase} ${from}`, { atOnce: true }); // the next button comes up right under the finger that pressed the last one
  return (
    <div className="on-surface sticky top-0 z-40 bg-surface">
      <ConnectionBanner />
      <div className="pt-safe mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 lg:gap-x-4 px-4 pb-3">
        <Link to="/dashboard" aria-label={say('Leave to the dashboard')} className="grid min-h-11 min-w-11 place-items-center"><LogoMark /></Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-extrabold">{phase === 'lobby' ? counted(participants.length, 'player') : phase === 'finished' ? say('Final results') : <><span className="hidden lg:inline">{say('Question')} </span>{say('{n} / {total}', { n: question.index + 1, total: question.total })}</>}</p>
          <p className="hint truncate">{say('PIN')} <span className="font-extrabold tracking-wider text-ink">{pin}</span></p>
        </div>
        {['question', 'reveal'].includes(phase) && <PlayersButton count={participants.length} onClick={onShowPlayers} />}
        {phase === 'lobby' && <LanguageButton className="hidden md:inline-grid" />}
        <ThemeButton className="hidden md:inline-grid" />
        <MuteButton />
        <div className={clsx('flex w-full gap-2 sm:w-auto', !settled && 'pointer-events-none')}>
          {phase !== 'finished' && <button type="button" onClick={end} disabled={busy} className="btn-ghost text-wrong">{say('End game')}</button>}
          {phase === 'lobby' && <button type="button" onClick={() => send('host:start')} disabled={busy || !participants.length} className="btn-primary flex-1">{say('Start game')}<ArrowRight className="h-5 w-5" aria-hidden /></button>}
          {phase === 'question' && (question.type === 'slide'
            ? <button type="button" onClick={next} disabled={busy} className="btn-primary flex-1">{onward}<ArrowRight className="h-5 w-5" aria-hidden /></button>
            : <button type="button" onClick={() => send('host:reveal', { from })} disabled={busy || closing} className="btn-secondary flex-1">{closing ? say('Revealing…') : say('Reveal now')}</button>)}
          {phase === 'reveal' && <button type="button" onClick={next} disabled={busy} className="btn-primary flex-1">{onward}<ArrowRight className="h-5 w-5" aria-hidden /></button>}
          {phase === 'finished' && <Link to="/dashboard" className="btn-primary flex-1">{say('Back to dashboard')}</Link>}
        </div>
      </div>
    </div>
  );
}

export function HostRoom() {
  const { pin } = useParams();
  const game = useHostGame(pin);
  const { phase, question, opensAt, startedAt, revealCount } = game;
  const introPlaying = useIntroPlaying(phase === 'question' ? question : null, opensAt);
  const [showPlayers, setShowPlayers] = useState(false);
  const slide = phase === 'question' && question.type === 'slide';
  useWakeLock();
  useRoomAudio(phase);
  useNextPicture(game.nextImage, phase !== 'question' || slide);
  useEffect(() => { window.scrollTo(0, 0); }, [phase, question?.index]); // every new screen starts at its top

  if (phase === 'connecting') return <Connecting />;
  if (phase === 'failed') {
    return <MessageScreen title={say('Could not open the game')} text={relay(game.error)}><Link to="/dashboard" className="btn-primary w-full">{say('Back to dashboard')}</Link></MessageScreen>;
  }
  return (
    <div className="big-screen flex min-h-dvh flex-col">
      <ControlBar pin={pin} game={game} onShowPlayers={() => setShowPlayers(true)} />
      {showPlayers && <PlayersPanel game={game} onClose={() => setShowPlayers(false)} />}
      <Reactions />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-4">
        {phase === 'lobby' && <HostLobby pin={pin} game={game} />}
        {slide && <SlideDisplay slide={question.slideContent} startedAt={startedAt} showTimer />}
        {introPlaying && <CinematicIntro key={opensAt} multiplier={question.multiplier} roundType={question.roundType} opensAt={opensAt} />}
        {phase === 'question' && !slide && !introPlaying && <HostQuestion key={question.index} game={game} />}
        {phase === 'reveal' && <HostResults key={revealCount} game={game} />}
        {phase === 'finished' && <HostFinal game={game} />}
      </main>
    </div>
  );
}
