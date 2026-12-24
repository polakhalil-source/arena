import clsx from 'clsx';
import { WifiOff } from 'lucide-react';
import { Avatar } from '../../components/Avatar.jsx';
import { Modal } from '../../components/Modal.jsx';
import { TeamPill } from '../../components/Team.jsx';
import { say } from '../../lib/i18n.js';
import { teamName } from '../../lib/words.js';
import { askChoice, askConfirm, askText } from '../../store/ui.js';

/** What the host can do with one player. Teams are fixed once points are on the board. */
export function usePlayerActions({ phase, settings, send, editPlayer }) {
  const teams = phase === 'lobby' && settings.teamMode ? settings.teams : [];
  return async function openPlayer(player) {
    const { id, nickname, teamId } = player;
    const action = await askChoice({
      title: nickname,
      actions: [
        ...teams.filter((t) => t.id !== teamId).map((t) => ({ value: `team:${t.id}`, label: say('Move to {team}', { team: teamName(t) }), color: t.color })),
        { value: 'rename', label: say('Rename') },
        { value: 'kick', label: say('Remove from the game'), danger: true },
      ],
    });
    if (action?.startsWith('team:')) editPlayer('host:assignTeam', player, { teamId: action.slice(5) });
    if (action === 'rename') {
      const name = await askText({ title: say('New name for {name}', { name: nickname }), value: nickname, maxLength: 20 });
      if (name && name !== nickname) editPlayer('host:rename', player, { nickname: name });
    }
    if (action === 'kick' && await askConfirm({ title: say('Remove {name}?', { name: nickname }), body: say('They will have to join again to play.'), confirmLabel: say('Remove'), danger: true })) send('host:kick', { participantId: id });
  };
}

/** One player. Tapping opens the actions; with a mouse the tile can also be dragged onto a team. */
export function PlayerTile({ player, team, draggable, onOpen }) {
  const { id, nickname, avatarSeed, avatarId, disconnected } = player;
  return (
    <button type="button" onClick={() => onOpen(player)} draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; }}
      className={clsx('player-tile anim-pop flex min-w-0 flex-col items-center rounded-xl p-2 text-center font-bold transition-colors', draggable && 'cursor-grab active:cursor-grabbing')}>
      <Avatar seed={avatarSeed} avatarId={avatarId} size={56} className={clsx('pointer-events-none', disconnected && 'opacity-40')} />
      <span dir="auto" className="mt-1 line-clamp-2 max-w-full break-words leading-tight">{nickname}</span>
      {team && <TeamPill team={team} className="max-w-full truncate !px-2 !py-0 !text-xs" />}
      {disconnected && <span className="flex items-center justify-center gap-1 text-xs"><WifiOff className="h-3.5 w-3.5" aria-hidden />{say('offline')}</span>}
    </button>
  );
}

/** Everybody in the game, for dealing with a bad name or a dead phone once the lobby is gone. */
export function PlayersPanel({ game, onClose }) {
  const { participants, settings } = game;
  const openPlayer = usePlayerActions(game);
  return (
    <Modal sheet label={say('Players')} onClose={onClose} className="sm:max-w-2xl">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-extrabold">{say('Players ({count})', { count: participants.length })}</h2>
          <p className="hint">{say('Tap a player to rename or remove them.')}</p>
        </div>
        <button type="button" onClick={onClose} className="btn-secondary">{say('Close')}</button>
      </div>
      <div className="pb-safe grid grid-cols-3 gap-2 px-3 pt-3 sm:grid-cols-6">
        {participants.map((p) => <PlayerTile key={p.id} player={p} team={settings.teams?.find((t) => t.id === p.teamId)} onOpen={openPlayer} />)}
      </div>
    </Modal>
  );
}
