import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/Layout.jsx';
import { api } from '../../lib/api.js';

export function QuizList() {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    const { data } = await api.get('/quizzes');
    setQuizzes(data.quizzes);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function remove(id) {
    if (!confirm('Delete this quiz? This cannot be undone.')) return;
    await api.delete(`/quizzes/${id}`);
    refresh();
  }

  async function duplicate(id) {
    await api.post(`/quizzes/${id}/duplicate`);
    refresh();
  }

  return (
    <Layout>
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-extrabold">My quizzes</h1>
          <Link to="/quizzes/new" className="btn-primary">+ New quiz</Link>
        </div>

        {loading ? (
          <div className="card p-8 text-center text-white/50">Loading…</div>
        ) : quizzes.length === 0 ? (
          <div className="card p-12 text-center">
            <p className="text-white/70 mb-4">You haven't created any quizzes yet.</p>
            <Link to="/quizzes/new" className="btn-primary">Create your first quiz</Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quizzes.map((q) => (
              <div key={q.id} className="card overflow-hidden">
                <div className="h-24" style={{ background: `linear-gradient(135deg, ${q.coverColor}, #312e81)` }} />
                <div className="p-4">
                  <h3 className="font-bold truncate">{q.title}</h3>
                  {q.description && <p className="text-sm text-white/60 mt-1 line-clamp-2">{q.description}</p>}
                  <div className="flex items-center gap-2 mt-2 text-xs text-white/40">
                    <span>{q.questions.length} q</span>
                    <span>·</span>
                    <span>{q.visibility}</span>
                    <span>·</span>
                    <span>{q.playCount} plays</span>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <Link to={`/quizzes/${q.id}/edit`} className="btn-secondary text-sm flex-1">Edit</Link>
                    <Link to={`/host/${q.id}`} className="btn-primary text-sm flex-1">Host</Link>
                    <button onClick={() => duplicate(q.id)} className="btn-ghost text-sm px-3" title="Duplicate">📋</button>
                    <button onClick={() => remove(q.id)} className="btn-ghost text-sm px-3" title="Delete">🗑️</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
