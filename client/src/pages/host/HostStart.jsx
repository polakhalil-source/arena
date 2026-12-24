import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, User, Users } from 'lucide-react';
import { Layout } from '../../components/Layout.jsx';
import { Toggle } from '../../components/Toggle.jsx';
import { useStillHere } from '../../hooks/useStillHere.js';
import { api } from '../../lib/api.js';
import { relay, say } from '../../lib/i18n.js';
import { teamName } from '../../lib/words.js';

const TEAMS = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Pink'];
const PICKED = 'border-primary bg-primary-soft ring-1 ring-inset ring-primary';
const OPEN = 'border-line-strong hover:bg-mist';

function ModeOption({ active, onClick, Icon, title, desc }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={clsx('rounded-xl border p-4 text-start transition-colors', active ? PICKED : OPEN)}>
      <Icon className={clsx('mb-2 h-8 w-8', active ? 'text-primary' : 'text-ink-soft')} aria-hidden />
      <span className="block text-lg font-extrabold">{title}</span>
      <span className="hint mt-0.5 block">{desc}</span>
    </button>
  );
}

export function HostStart() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const [teamMode, setTeamMode] = useState(false);
  const [teamCount, setTeamCount] = useState(2);
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [powerupsEnabled, setPowerupsEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const here = useStillHere();
  useEffect(() => { import('./HostRoom.jsx').catch(() => {}); }, []); // the next page, while this one is being filled in

  async function startHosting() {
    setError('');
    setCreating(true);
    try {
      const { session } = await api.post('/sessions', { quizId, settings: { teamMode, teamCount, allowLateJoin, powerupsEnabled } });
      if (here.current) navigate(`/host/room/${session.pin}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  }

  return (
    <Layout>
      <div className="mx-auto w-full max-w-xl px-4 py-6 sm:py-12">
        <h1 className="text-4xl font-black tracking-tight">{say('Host setup')}</h1>
        <p className="mb-6 mt-2 text-ink-soft">{say('Choose how you want to run this game.')}</p>
        <div className="card space-y-6 p-5 sm:p-7">
          <div className="grid grid-cols-2 gap-3">
            <ModeOption active={!teamMode} onClick={() => setTeamMode(false)} Icon={User} title={say('Solo')} desc={say('Everybody plays for themselves.')} />
            <ModeOption active={teamMode} onClick={() => setTeamMode(true)} Icon={Users} title={say('Teams')} desc={say('Players pick their team when they join.')} />
          </div>

          {teamMode && (
            <div>
              <p className="label">{say('Number of teams')}</p>
              <div className="flex gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button key={n} type="button" onClick={() => setTeamCount(n)} aria-pressed={teamCount === n}
                    className={clsx('min-h-12 flex-1 rounded-xl border text-lg font-extrabold transition-colors', teamCount === n ? `${PICKED} text-primary` : OPEN)}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="hint mt-2">{say('Teams: {names}', { names: TEAMS.slice(0, teamCount).map((name) => teamName({ name })).join(' · ') })}</p>
            </div>
          )}

          <div className="space-y-2 border-t border-line pt-4">
            <Toggle checked={allowLateJoin} onChange={setAllowLateJoin} title={say('Allow late join')} desc={say('Players can join after the game starts.')} />
            <Toggle checked={powerupsEnabled} onChange={setPowerupsEnabled} title={say('Power-up cards')}
              desc={say('Every player gets 3 random cards, such as Extra Time, Shield or Freeze.')} />
          </div>

          {error && <div className="notice-error" role="alert">{relay(error)}</div>}
          <div className="sticky bottom-0 -mx-5 -mb-5 flex gap-3 rounded-b-2xl border-t border-line bg-surface px-5 py-4 sm:-mx-7 sm:-mb-7 sm:px-7">
            <Link to="/quizzes" className="btn-secondary flex-1">{say('Cancel')}</Link>
            <button type="button" onClick={startHosting} disabled={creating} aria-busy={creating} className="btn-primary min-h-12 flex-[2] text-lg">{creating ? say('Creating game…') : <>{say('Get PIN')}<ArrowRight className="h-5 w-5" aria-hidden /></>}</button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
