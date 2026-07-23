import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Layout } from '../../components/Layout.jsx';
import { api } from '../../lib/api.js';

export function HostStart() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const [teamMode, setTeamMode] = useState(false);
  const [teamCount, setTeamCount] = useState(2);
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [powerupsEnabled, setPowerupsEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function startHosting() {
    setError('');
    setCreating(true);
    try {
      const { data } = await api.post('/sessions', {
        quizId,
        settings: { teamMode, teamCount, allowLateJoin, powerupsEnabled },
      });
      navigate(`/host/room/${data.session.pin}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create session');
      setCreating(false);
    }
  }

  return (
    <Layout>
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="card p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold">Host setup</h1>
            <p className="text-sm text-white/60 mt-1">Choose how you want to run this game.</p>
          </div>

          <div className="space-y-3">
            <ModeOption
              active={!teamMode}
              onClick={() => setTeamMode(false)}
              title="Solo"
              desc="Each player competes individually for the top of the leaderboard."
            />
            <ModeOption
              active={teamMode}
              onClick={() => setTeamMode(true)}
              title="Teams"
              desc="Players pick their own team when joining. Team scores aggregate."
            />
          </div>

          {teamMode && (
            <div>
              <label className="label">Number of teams</label>
              <div className="flex gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    onClick={() => setTeamCount(n)}
                    className={`flex-1 py-3 rounded-xl font-bold transition ${
                      teamCount === n ? 'bg-brand-500 text-white' : 'bg-ink-700 text-white/70 hover:bg-ink-600'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-white/40 mt-2">
                Teams: {['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Pink'].slice(0, teamCount).join(' · ')}
              </p>
            </div>
          )}

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={allowLateJoin}
              onChange={(e) => setAllowLateJoin(e.target.checked)}
              className="mt-1 rounded"
            />
            <div>
              <p className="font-semibold">Allow late join</p>
              <p className="text-xs text-white/50">Players can join after the game starts.</p>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={powerupsEnabled}
              onChange={(e) => setPowerupsEnabled(e.target.checked)}
              className="mt-1 rounded"
            />
            <div>
              <p className="font-semibold">🎴 Enable Power-Up Cards</p>
              <p className="text-xs text-white/50">Players get 3 random power cards (Extra Time, 50/50, Shield, Heist, Freeze, Double-or-Nothing).</p>
            </div>
          </label>

          {error && <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>}

          <div className="flex gap-3">
            <button onClick={() => navigate('/quizzes')} className="btn-ghost flex-1">Cancel</button>
            <button onClick={startHosting} disabled={creating} className="btn-primary flex-1">
              {creating ? 'Creating game…' : 'Get PIN →'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function ModeOption({ active, onClick, title, desc }) {
  return (
    <button
      onClick={onClick}
      type="button"
      className={`w-full text-left p-4 rounded-xl border-2 transition ${
        active ? 'border-brand-400 bg-brand-500/10' : 'border-white/10 hover:border-white/20 bg-white/5'
      }`}
    >
      <div className="font-bold">{title}</div>
      <div className="text-sm text-white/60 mt-1">{desc}</div>
    </button>
  );
}
