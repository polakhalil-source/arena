import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/auth.js';

export function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    api
      .get('/quizzes')
      .then((res) => {
        if (active) setQuizzes(res.data.quizzes);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const stats = user?.stats || {};
  const accuracy = stats.totalAnswers ? Math.round((stats.correctAnswers / stats.totalAnswers) * 100) : 0;

  return (
    <Layout>
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar seed={user?.avatarSeed} size={64} />
            <div>
              <h1 className="text-3xl font-extrabold">Hey, {user?.displayName || user?.username} 👋</h1>
              <p className="text-white/60">Level {user?.level} · {user?.xp} XP · {user?.coins ?? 0} 🪙</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Link to="/quizzes/new" className="btn-primary">+ New quiz</Link>
            <Link to="/join" className="btn-secondary">Join game</Link>
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <StatCard label="Games played" value={stats.gamesPlayed || 0} />
          <StatCard label="Games won" value={stats.gamesWon || 0} />
          <StatCard label="Accuracy" value={`${accuracy}%`} />
          <StatCard label="My quizzes" value={quizzes.length} />
        </div>

        <div className="card p-5">
          <h2 className="font-bold mb-3">Quick join</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pin.trim()) navigate(`/join?pin=${encodeURIComponent(pin.trim())}`);
            }}
            className="flex gap-2 max-w-md"
          >
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter PIN"
              inputMode="numeric"
              className="input text-center text-xl font-bold tracking-widest"
            />
            <button className="btn-primary">Go</button>
          </form>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold">Your quizzes</h2>
            <Link to="/quizzes" className="text-sm text-brand-400 hover:text-brand-300">View all →</Link>
          </div>
          {loading ? (
            <div className="card p-8 text-center text-white/50">Loading…</div>
          ) : quizzes.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="text-white/70 mb-4">No quizzes yet. Create your first one!</p>
              <Link to="/quizzes/new" className="btn-primary">+ Create quiz</Link>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {quizzes.slice(0, 6).map((q) => (
                <QuizCard key={q.id} quiz={q} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="card p-5">
      <div className="text-3xl font-extrabold">{value}</div>
      <div className="text-sm text-white/60 mt-1">{label}</div>
    </div>
  );
}

function QuizCard({ quiz }) {
  return (
    <div className="card overflow-hidden hover:ring-1 hover:ring-brand-400/40 transition">
      <div className="h-20" style={{ background: `linear-gradient(135deg, ${quiz.coverColor}, #312e81)` }} />
      <div className="p-4">
        <h3 className="font-bold truncate">{quiz.title}</h3>
        <p className="text-sm text-white/50 mt-1">
          {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'} · {quiz.visibility}
        </p>
        <div className="flex gap-2 mt-3">
          <Link to={`/quizzes/${quiz.id}/edit`} className="btn-secondary text-sm flex-1">Edit</Link>
          <Link to={`/host/${quiz.id}`} className="btn-primary text-sm flex-1">Host</Link>
        </div>
      </div>
    </div>
  );
}
