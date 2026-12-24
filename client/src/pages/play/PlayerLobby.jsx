import { Avatar } from '../../components/Avatar.jsx';
import { Waiting } from '../../components/Status.jsx';
import { TeamPill } from '../../components/Team.jsx';
import { say } from '../../lib/i18n.js';
import { counted, teamName } from '../../lib/words.js';

export function PlayerLobby({ game }) {
  const { me, team, summary, hostOnline } = game;
  return (
    <div className="my-auto space-y-6 py-4 text-center">
      <div className="anim-pop">
        <p className="text-5xl font-black tracking-tight">{say("You're in!")}</p>
        <Avatar avatarId={me.avatarId} size={128} className="mb-3 mt-6" />
        <h1 dir="auto" className="break-words text-3xl font-extrabold">{me.nickname}</h1>
        {team && <p className="mt-3"><TeamPill team={team} className="px-4 !text-base">{say('Team {name}', { name: teamName(team) })}</TeamPill></p>}
      </div>
      <div className="space-y-3">
        <p className="text-lg font-semibold">{hostOnline ? say('Waiting for the host to start…') : say('The host stepped away. Hang tight…')}</p>
        <Waiting />
      </div>
      <p className="text-sm font-semibold">{say('{players} in the lobby', { players: counted(summary.count, 'player') })}</p>
    </div>
  );
}
