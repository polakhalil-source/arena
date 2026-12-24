import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Smartphone } from 'lucide-react';
import QR from 'qrcode';
import { Waiting } from '../../components/Status.jsx';
import { textOn } from '../../lib/color.js';
import { say, sayWith } from '../../lib/i18n.js';
import { counted, teamName } from '../../lib/words.js';
import { PlayerTile, usePlayerActions } from './HostPlayers.jsx';

/** Drawn on this machine, so joining does not depend on somebody else's service being up. */
function JoinCode({ url }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let current = true;
    QR.toString(url, { type: 'svg', margin: 0, color: { dark: '#2b1a45' } }).then((s) => { if (current) setSvg(s); });
    return () => { current = false; };
  }, [url]);
  return (
    <div className="mx-auto w-fit space-y-2 text-center">
      {/* Cameras need the white edge around it, which a light card has by itself. On an upright tablet it takes its room from the code, or it would reach the PIN. */}
      <div className="h-48 w-48 bg-white dark:box-content dark:rounded-xl dark:p-5 dark:md:box-border dark:lg:box-content sm:h-64 sm:w-64 low:h-52 low:w-52" role="img" aria-label={say('QR code to join')} dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="flex items-center justify-center gap-1.5 font-bold"><Smartphone className="h-5 w-5" aria-hidden />{say('Scan to join')}</p>
    </div>
  );
}

function TeamCard({ team, members, onDrop, onOpen }) {
  const [over, setOver] = useState(false);
  return (
    <div onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); onDrop(e.dataTransfer.getData('text/plain'), team.id); }}
      className={clsx('card overflow-hidden border-0 transition-shadow', over ? 'ring-4 ring-gold' : 'dark:ring-1 dark:ring-line-strong/50')}>
      <div className={clsx('flex items-baseline justify-between gap-3 px-4 py-2.5', textOn(team.color))} style={{ background: team.color }}>
        <h3 className="min-w-0 break-words text-xl font-extrabold">{teamName(team)}</h3>
        <span className="shrink-0 text-sm font-bold">{counted(members.length, 'player')}</span>
      </div>
      {members.length
        ? <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1 p-2">{members.map((p) => <PlayerTile key={p.id} player={p} draggable onOpen={onOpen} />)}</div>
        : <p className="hint px-4 py-7 text-center font-semibold">{over ? say('Drop here!') : say('Nobody yet')}</p>}
    </div>
  );
}

export function HostLobby({ pin, game }) {
  const { quiz, settings, participants, editPlayer } = game;
  const teams = settings.teamMode ? settings.teams : [];
  const openPlayer = usePlayerActions(game);

  function move(participantId, teamId) {
    const player = participants.find((p) => p.id === participantId);
    if (player && player.teamId !== teamId) editPlayer('host:assignTeam', player, { teamId });
  }

  return (
    <div className="flex flex-1 flex-col gap-6 low:gap-4">
      <section className="card grid grid-cols-1 items-center gap-6 border-0 p-6 text-center shadow-float dark:ring-1 dark:ring-line-strong/50 md:grid-cols-[minmax(0,1fr)_auto] md:gap-10 md:p-8 md:text-start low:p-6">
        <div className="min-w-0">
          <p className="text-lg font-semibold sm:text-2xl xl:text-4xl">{sayWith('Join at {address}', { address: <span dir="ltr" className="break-words font-extrabold">{window.location.host}/join</span> })}</p>
          <p className="mt-4 font-bold text-ink-soft sm:text-lg">{say('Game PIN')}</p>
          <p className="anim-pop origin-left rtl:origin-right text-[min(4.5rem,17.3vw)] font-black leading-none tracking-tight sm:text-8xl lg:text-9xl"><bdi dir="ltr">{pin.slice(0, 3)}<span className="ms-[0.18em]">{pin.slice(3)}</span></bdi></p>
          <h1 dir="auto" className="mt-5 break-words text-xl font-extrabold md:text-left md:rtl:text-right">{quiz.title}</h1>
          <p className="hint">{counted(quiz.questionCount, 'question')}{teams.length > 0 && ` · ${counted(teams.length, 'team')}`}</p>
        </div>
        <JoinCode url={`${window.location.origin}/join?pin=${pin}`} />
      </section>

      <section className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
          <h2 className="text-2xl font-black">{say('{players} in the lobby', { players: counted(participants.length, 'player') })}</h2>
          {participants.length > 0 && <p className="text-sm font-semibold">{say(teams.length > 0 ? 'Tap a player to rename or remove them, or to change their team. With a mouse you can also drag them between teams.' : 'Tap a player to rename or remove them.')}</p>}
        </div>
        {teams.length > 0 ? (
          <div className={clsx('grid grid-cols-1 items-start gap-4 sm:grid-cols-2', { 3: 'xl:grid-cols-3', 4: 'xl:grid-cols-4', 5: 'xl:grid-cols-3', 6: 'xl:grid-cols-3' }[teams.length])}>
            {teams.map((t) => <TeamCard key={t.id} team={t} members={participants.filter((p) => p.teamId === t.id)} onDrop={move} onOpen={openPlayer} />)}
          </div>
        ) : participants.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7 xl:grid-cols-10">
            {participants.map((p) => <PlayerTile key={p.id} player={p} onOpen={openPlayer} />)}
          </div>
        ) : <div className="my-auto space-y-4 py-8 text-center"><p className="text-3xl font-black">{say('Waiting for players to join…')}</p><Waiting /></div>}
      </section>
    </div>
  );
}
