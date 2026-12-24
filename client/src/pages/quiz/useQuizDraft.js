import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History } from 'lucide-react';
import { api } from '../../lib/api.js';
import { say } from '../../lib/i18n.js';
import { useAuthStore } from '../../store/auth.js';
import { askChoice, toast } from '../../store/ui.js';
import { copyQuestion, emptyQuiz, fromServer, randomId } from './questionModel.js';

const SAVE_AFTER_MS = 600;
const NOTHING = { quiz: null, dirty: false, basedOn: null, error: null };

function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function writeDraft(key, draft) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key);
  } catch { /* storage is full or blocked: editing still works, only the safety net is missing */ }
}

/**
 * The quiz being edited. Unsaved changes are kept on this device as well, because phones close
 * background tabs without asking and an hour of typing questions must not go with them.
 */
export function useQuizDraft(id) {
  const navigate = useNavigate();
  const [state, setState] = useState({ ...NOTHING, key: null }); // `key`: where the draft of this quiz is kept
  // By author, because a computer may be shared. Whoever opened the editor stays the author, even when the login is lost meanwhile.
  const [author] = useState(() => useAuthStore.getState().user?.id);
  const keyFor = useCallback((quizId) => `arena-draft:${author}:${quizId || 'new'}`, [author]);

  const latest = useRef(null);
  latest.current = state;
  // Every attempt to save has a name, `<this open editor>.<number>`, which the server keeps with the quiz. When a reply
  // got lost it tells whether that attempt arrived, and that nobody else has saved since.
  const [editor] = useState(randomId);
  const attempt = useRef({ number: 0 });
  const keep = useCallback((s = latest.current) => {
    writeDraft(s.key, { quiz: s.quiz, basedOn: s.basedOn, editor, sent: s.quiz === attempt.current.quiz ? attempt.current.name : null });
  }, [editor]);
  const newestLoad = useRef(0);
  const justSaved = useRef(null); // a quiz that is on screen already, so there is nothing to fetch

  const load = useCallback(async ({ ignoreDraft = false } = {}) => {
    justSaved.current = null;
    newestLoad.current += 1;
    const thisLoad = newestLoad.current;
    const left = () => thisLoad !== newestLoad.current;
    const key = keyFor(id);
    if (latest.current.key !== key && latest.current.dirty) keep(); // straight from one quiz to another, with the browser's buttons
    setState((s) => (s.key === key ? { ...s, error: null } : { ...NOTHING, key }));
    try {
      const saved = id ? (await api.get(`/quizzes/${id}`)).quiz : null;
      if (left()) return;
      if (ignoreDraft) writeDraft(key, null);
      let draft = readDraft(key);
      if (!draft?.quiz?.questions?.length) draft = null;
      // The draft of a new quiz whose first Save did arrive belongs to that quiz from then on. Otherwise the next new quiz would replace it.
      const known = saved || (draft?.quiz.id ? (await api.get(`/quizzes/${draft.quiz.id}`).catch(() => null))?.quiz : null);
      if (left()) return;
      if (draft?.sent && draft.sent === known?.savedBy) { writeDraft(key, null); draft = null; } // nothing was typed after it
      if (!saved && known && draft) {
        if (!readDraft(keyFor(known.id))) writeDraft(keyFor(known.id), draft);
        writeDraft(key, null);
        navigate(`/quizzes/${known.id}/edit`, { replace: true });
        return;
      }
      const basedOn = saved?.updatedAt || null;
      let use = draft ? 'draft' : 'saved';
      if (draft && draft.basedOn !== basedOn && !(draft.editor && saved?.savedBy?.startsWith(draft.editor))) {
        use = await askChoice({
          title: say('Bring back your unsaved changes?'),
          body: say('This device has changes that were never saved, but the quiz was saved from somewhere else in the meantime. If you bring yours back and save, they replace that version.'),
          actions: [{ value: 'draft', label: say('Bring them back') }, { value: 'saved', label: say('Discard my changes'), danger: true }],
        });
      }
      if (left()) return;
      if (!use) { navigate('/quizzes'); return; } // not decided: the changes stay where they are
      if (use === 'draft') {
        toast(say('Your unsaved changes are back'), { Icon: History });
        setState({ quiz: { ...draft.quiz, questions: draft.quiz.questions.map(copyQuestion) }, dirty: true, basedOn, error: null, key });
      } else {
        writeDraft(key, null);
        setState({ quiz: saved ? fromServer(saved) : emptyQuiz(), dirty: false, basedOn, error: null, key });
      }
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    }
  }, [id, keyFor, keep, navigate]);
  // After the first save a new quiz moves to its own address. What is on screen is what was saved, or newer.
  useEffect(() => {
    if (!id || justSaved.current !== id) load();
    return () => { newestLoad.current += 1; }; // what arrives after the page was left concerns nobody
  }, [id, load]);

  const { quiz, dirty, basedOn, key } = state;
  useEffect(() => {
    if (!dirty) return undefined;
    const timer = setTimeout(() => keep(), SAVE_AFTER_MS);
    const now = () => { if (document.hidden) keep(); };
    document.addEventListener('visibilitychange', now);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', now);
    };
  }, [quiz, dirty, basedOn, key, keep]);
  // Leaving the page, or losing the login, must not cost the last words either.
  useEffect(() => () => { if (latest.current.dirty) keep(); }, [keep]);

  const edit = useCallback((change) => setState((s) => ({ ...s, dirty: true, quiz: { ...s.quiz, ...(typeof change === 'function' ? change(s.quiz) : change) } })), []);
  /** Names the attempt to save `quiz`. The draft remembers the name: the tab may be closed before the reply is here. */
  const startSave = useCallback((quiz) => {
    const number = attempt.current.number + 1;
    attempt.current = { number, quiz, name: `${editor}.${number}` };
    if (latest.current.dirty) keep();
    return attempt.current.name;
  }, [editor, keep]);
  /** The server has `sent`. Whatever was typed while it was on its way is still unsaved. */
  const saved = useCallback((stored, sent) => {
    const next = { ...latest.current, dirty: latest.current.quiz !== sent, basedOn: stored.updatedAt, error: null, key: keyFor(stored.id) };
    justSaved.current = stored.id;
    writeDraft(latest.current.key, null);
    if (next.dirty) keep(next);
    setState((s) => ({ ...next, quiz: s.quiz, dirty: s.quiz !== sent }));
  }, [keyFor, keep]);

  /** Throws the unsaved changes away, for somebody who is on the way out. */
  const forget = useCallback(() => {
    writeDraft(latest.current.key, null);
    latest.current = { ...latest.current, dirty: false };
    setState((s) => ({ ...s, dirty: false }));
  }, []);

  return { ...state, edit, startSave, saved, forget, reload: load };
}
