import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { Layout } from '../../components/Layout.jsx';
import { QuizCard, QuizGrid } from '../../components/QuizCards.jsx';
import { useQuizzes } from '../../hooks/useQuizzes.js';
import { api } from '../../lib/api.js';
import { say } from '../../lib/i18n.js';
import { askConfirm, toast, toastError } from '../../store/ui.js';

export function QuizList() {
  const list = useQuizzes();
  const [busyId, setBusyId] = useState(null);

  async function change(quiz, request, done) {
    setBusyId(quiz.id);
    try {
      await request();
      toast(done, { tone: 'success' });
      await list.reload();
    } catch (err) {
      toastError(err);
    } finally {
      setBusyId(null);
    }
  }

  const duplicate = (quiz) => change(quiz, () => api.post(`/quizzes/${quiz.id}/duplicate`), say('Copy created'));

  async function remove(quiz) {
    const sure = await askConfirm({ title: say('Delete "{title}"?', { title: quiz.title }), body: say('This cannot be undone.'), confirmLabel: say('Delete'), danger: true });
    if (sure) change(quiz, () => api.delete(`/quizzes/${quiz.id}`), say('Quiz deleted'));
  }

  return (
    <Layout>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{say('My quizzes')}</h1>
          {list.quizzes?.length > 0 && <Link to="/quizzes/new" className="btn-secondary hidden sm:inline-flex"><Plus className="h-5 w-5" aria-hidden />{say('New quiz')}</Link>}
        </div>
        <QuizGrid {...list} renderCard={(q) => (
          <QuizCard key={q.id} quiz={q}>
            <button type="button" disabled={busyId === q.id} onClick={() => duplicate(q)} className="btn-icon" aria-label={say('Duplicate')} title={say('Duplicate')}><Copy className="h-5 w-5" aria-hidden /></button>
            <button type="button" disabled={busyId === q.id} onClick={() => remove(q)} className="btn-icon text-wrong" aria-label={say('Delete')} title={say('Delete')}><Trash2 className="h-5 w-5" aria-hidden /></button>
          </QuizCard>
        )} />
      </div>
    </Layout>
  );
}
