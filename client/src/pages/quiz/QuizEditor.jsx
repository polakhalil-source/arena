import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Plus, Settings, Trash2, X } from 'lucide-react';
import { Layout } from '../../components/Layout.jsx';
import { MultiplierBadge } from '../../components/MultiplierBadge.jsx';
import { LoadFailed, Loading } from '../../components/Status.jsx';
import { Toggle } from '../../components/Toggle.jsx';
import { useStillHere } from '../../hooks/useStillHere.js';
import { api, errorText } from '../../lib/api.js';
import { pageDir, relay, say } from '../../lib/i18n.js';
import { TYPE_LABELS } from '../../lib/questionTypes.js';
import { askChoice, askConfirm, toast } from '../../store/ui.js';
import { ANSWER_EDITORS } from './answerEditors.jsx';
import { Field, NumberField, SelectField, TextInput, UrlField, moveItem, removeAt } from './fields.jsx';
import { TYPE_HELP, addBlank, changeType, copyQuestion, emptyQuestion, findProblem, randomId, toPayload, withPrompt } from './questionModel.js';
import { useQuizDraft } from './useQuizDraft.js';

const COLORS = [['Violet', '#4a1a9e'], ['Blue', '#1667d9'], ['Teal', '#0a7f86'], ['Green', '#23851f'], ['Gold', '#ffc21a'], ['Orange', '#e8590c'], ['Red', '#d61f37'], ['Magenta', '#b5179e']];
const MULTIPLIERS = [[1, '1X (normal)'], [2, '2X (double points)'], [3, '3X (triple points)']];

export function QuizEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { quiz, dirty, basedOn, error: loadError, edit, startSave, saved, forget, reload } = useQuizDraft(id);
  const here = useStillHere();
  const [selected, setSelected] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // The page itself cannot stop a closing tab, but the browser will ask.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!quiz) {
    return (
      <Layout>
        {loadError ? <div className="mx-auto w-full max-w-lg px-4 py-12"><LoadFailed error={loadError} onRetry={() => reload()} /></div> : <Loading className="flex-1" />}
      </Layout>
    );
  }

  const { questions } = quiz;
  const index = Math.min(selected, questions.length - 1);
  const question = questions[index];
  const setQuestions = (next, select = index) => { edit({ questions: next }); setSelected(select); };
  const patch = (change) => edit((q) => ({ questions: q.questions.map((x, i) => (i === index ? { ...x, ...change } : x)) }));
  const move = (from, to) => { if (to >= 0 && to < questions.length) setQuestions(moveItem(questions, from, to), to); };

  async function remove() {
    const text = question.prompt || question.slideContent.text;
    if (text && !await askConfirm({ title: say('Delete question {n}?', { n: index + 1 }), body: text, confirmLabel: say('Delete'), danger: true })) return;
    setQuestions(removeAt(questions, index), Math.max(0, index - 1));
  }

  async function leave() {
    const how = dirty ? await askChoice({
      title: say('Leave without saving?'), body: say('Changes that you keep stay on this device and come back the next time you open this quiz here.'),
      actions: [{ value: 'keep', label: say('Keep my changes for later') }, { value: 'forget', label: say('Discard my changes'), danger: true }],
    }) : 'keep';
    if (how === 'forget') forget();
    if (how) navigate('/quizzes');
  }

  async function discard() {
    const sure = await askConfirm({ title: say('Discard your changes?'), body: id ? say('This goes back to the last saved version.') : say('This starts over with an empty quiz.'), confirmLabel: say('Discard'), danger: true });
    if (sure) { setSelected(0); reload({ ignoreDraft: true }); }
  }
  // A phone has no room for it at the top.
  const discardButton = (className) => dirty && <button type="button" onClick={discard} className={clsx('btn-ghost', className)}>{say('Discard changes')}</button>;

  /** Sends the quiz. A version that came from another tab or device in the meantime is only replaced on request. */
  async function store() {
    const payload = { ...toPayload(quiz), savedBy: startSave(quiz) };
    const asAnother = async () => (await api.post('/quizzes', { ...payload, id: randomId() })).quiz;
    try {
      return (await (id ? api.put(`/quizzes/${id}`, { ...payload, basedOn }) : api.post('/quizzes', payload))).quiz;
    } catch (err) {
      if (id && err.status === 404) return asAnother(); // deleted from somewhere else, but here it is still wanted
      if (err.data?.code !== 'CHANGED') throw err;
    }
    const how = await askChoice({
      title: say('Replace the newer version?'), body: say('This quiz has been saved since you opened it, maybe from another tab or device.'),
      actions: [{ value: 'another', label: say('Save mine as another quiz') }, { value: 'replace', label: say('Replace it with mine'), danger: true }],
    });
    if (how === 'another') return asAnother();
    return how ? (await api.put(`/quizzes/${id || quiz.id}`, payload)).quiz : null;
  }

  async function save() {
    const problem = findProblem(quiz);
    if (problem) {
      setError(() => () => findProblem(quiz).message); // asked for again when it is drawn, in the language of that moment
      if (problem.index !== null) setSelected(problem.index);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setError('');
    setSaving(true);
    try {
      const stored = await store();
      if (!stored) return;
      saved(stored, quiz);
      toast(say('Quiz saved'), { tone: 'success' });
      if (stored.id !== id && here.current) navigate(`/quizzes/${stored.id}/edit`, { replace: true });
    } catch (err) {
      setError(errorText(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <div className="sticky top-0 z-30 border-b border-line bg-surface px-4 py-2">
        <div className="mx-auto flex max-w-screen-2xl items-center gap-2">
          <button type="button" onClick={leave} className="btn-icon -ms-2" aria-label={say('Back to my quizzes')}><ArrowLeft aria-hidden /></button>
          <TextInput value={quiz.title} onChange={(title) => edit({ title })} maxLength={120} placeholder={say('Quiz title…')} aria-label={say('Quiz title')} className="min-w-0 flex-1 font-bold lg:max-w-md" />
          <button type="button" onClick={() => setShowSettings(!showSettings)} aria-expanded={showSettings} aria-label={say('Quiz settings')} className={clsx('btn-icon', showSettings && 'bg-brand-soft text-brand')}><Settings aria-hidden /></button>
          <span className="hidden flex-1 lg:block" />
          {discardButton('hidden sm:inline-flex')}
          <button type="button" onClick={save} disabled={saving} aria-busy={saving} className="btn-primary px-4 sm:px-6">{saving ? say('Saving…') : say('Save')}</button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-screen-2xl flex-1 px-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-6 xl:grid-cols-[15rem_minmax(0,1fr)_18rem]">
        <QuestionPicker questions={questions} selected={index} onSelect={setSelected} onMove={move} onAdd={() => setQuestions([...questions, emptyQuestion()], questions.length)} />

        <div className="min-w-0 space-y-4 py-4 lg:py-6">
          {(error || loadError) && <div className="notice-error" role="alert">{typeof error === 'function' ? error() : relay(error || loadError)}</div>}
          {showSettings && <QuizSettings quiz={quiz} edit={edit} />}
          <div className="flex items-center gap-1">
            <h2 className="min-w-0 flex-1 text-xl font-extrabold sm:text-2xl">{question.type === 'slide' ? say('Slide') : say('Question')} {index + 1} <span className="whitespace-nowrap text-base font-semibold text-ink-soft">{say('/ {total}', { total: questions.length })}</span></h2>
            <button type="button" className="btn-icon" aria-label={say('Move earlier')} title={say('Move earlier')} disabled={index === 0} onClick={() => move(index, index - 1)}><ChevronUp aria-hidden /></button>
            <button type="button" className="btn-icon" aria-label={say('Move later')} title={say('Move later')} disabled={index === questions.length - 1} onClick={() => move(index, index + 1)}><ChevronDown aria-hidden /></button>
            <button type="button" className="btn-icon" aria-label={say('Duplicate question')} title={say('Duplicate')} onClick={() => setQuestions([...questions.slice(0, index + 1), copyQuestion(question), ...questions.slice(index + 1)], index + 1)}><Copy className="h-5 w-5" aria-hidden /></button>
            <button type="button" className="btn-icon text-wrong" aria-label={say('Delete question')} title={say('Delete')} disabled={questions.length === 1} onClick={remove}><Trash2 className="h-5 w-5" aria-hidden /></button>
          </div>
          <QuestionForm key={question.uid} question={question} onPatch={patch} onChangeType={(type) => patch(changeType(question, type))} />
        </div>

        <aside className="pb-8 lg:col-start-2 xl:col-start-auto xl:py-6">
          <QuestionOptions key={question.uid} question={question} onPatch={patch} />
          {discardButton('mt-4 w-full sm:hidden')}
        </aside>
      </div>
    </Layout>
  );
}

/** A strip to swipe through on a phone, a sidebar on a wide screen. */
function QuestionPicker({ questions, selected, onSelect, onMove, onAdd }) {
  const current = useRef(null);
  const [dragged, setDragged] = useState(null);
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [selected, questions.length, pageDir()]); // the strip starts at the other end in Arabic
  return (
    <nav aria-label={say('Questions')} className="-mx-4 flex gap-2 overflow-x-auto border-b border-line px-4 py-3 lg:sticky lg:top-16 lg:row-span-2 lg:mx-0 lg:max-h-[calc(100dvh-8rem)] lg:scroll-pb-20 lg:flex-col lg:self-start lg:overflow-y-auto lg:border-0 lg:px-1 lg:py-6 xl:row-span-1">
      {questions.map((q, i) => (
        <button key={q.uid} ref={i === selected ? current : null} type="button" onClick={() => onSelect(i)} aria-current={i === selected}
          draggable onDragStart={() => setDragged(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragged !== null) onMove(dragged, i); }} onDragEnd={() => setDragged(null)}
          className={clsx('w-32 shrink-0 rounded-xl border p-2.5 text-start transition-colors lg:w-full', i === selected ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line bg-surface hover:border-line-strong', dragged === i && 'opacity-40')}>
          <span className="flex min-h-6 items-center gap-2 text-xs font-semibold text-ink-soft">
            <b className="text-base font-black text-ink">{i + 1}</b><span className="min-w-0 flex-1 truncate">{say(TYPE_LABELS[q.type])}</span>
            <MultiplierBadge multiplier={q.multiplier}>{q.multiplier}X</MultiplierBadge>
          </span>
          <span dir="auto" className="mt-1 block truncate text-sm font-bold">{q.type === 'slide' ? q.slideContent.text || say('Untitled slide') : q.prompt || say('Untitled question')}</span>
        </button>
      ))}
      <button type="button" onClick={onAdd} className="btn-secondary shrink-0 lg:sticky lg:-bottom-6"><Plus className="h-5 w-5" aria-hidden />{say('Add question')}</button>
    </nav>
  );
}

function PromptField({ question, onPatch }) {
  const { type, prompt, blanks } = question;
  const ref = useRef(null);
  const touched = useRef(false); // until then the browser puts the cursor at the start of the text
  const fill = type === 'fillblank';

  function blank() {
    const { selectionStart, selectionEnd } = ref.current;
    const { change, cursor } = addBlank(question, ...(touched.current ? [selectionStart, selectionEnd] : [prompt.length, prompt.length]));
    onPatch(change);
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(cursor, cursor); });
  }
  return (
    <div>
      <Field label={say('Question')} hint={fill && say('Put the cursor where a word is missing, or select the word to hide, then add a blank. Each blank is written as ___.')}>
        {(id, hintId) => <textarea id={id} aria-describedby={hintId} ref={ref} dir="auto" className="input min-h-24 resize-y !text-xl font-bold" value={prompt} onFocus={() => { touched.current = true; }} onChange={(e) => onPatch(withPrompt(question, e.target.value))} placeholder={fill ? say('The capital of France is ___ and sits on the ___ river.') : say('What do you want to ask?')} maxLength={800} />}
      </Field>
      {fill && <button type="button" onClick={blank} disabled={blanks.length >= 6} className="btn-secondary mt-2"><Plus className="h-5 w-5" aria-hidden />{say('Add blank')}</button>}
    </div>
  );
}

function QuestionForm({ question, onPatch, onChangeType }) {
  const [showMedia, setShowMedia] = useState(Boolean(question.audioUrl || question.videoUrl));
  const { type, imageUrl, audioUrl, videoUrl, slideContent } = question;
  const AnswerEditor = ANSWER_EDITORS[type];
  const setSlide = (change) => onPatch({ slideContent: { ...slideContent, ...change } });
  return (
    <div className="card space-y-5 p-4 sm:p-6">
      <div>
        <SelectField label={say('Question type')} value={type} onChange={onChangeType} options={Object.entries(TYPE_LABELS).map(([key, label]) => [key, say(label)])} />
        <p className="hint mt-1">{say(TYPE_HELP[type])}</p>
      </div>

      {type === 'slide' ? (
        <>
          <Field label={say('Slide text')}>
            {(id) => <textarea id={id} dir="auto" className="input min-h-28 resize-y text-center !text-2xl font-extrabold" value={slideContent.text} onChange={(e) => setSlide({ text: e.target.value })} placeholder={say('Get ready for the bonus round!')} maxLength={200} />}
          </Field>
          <UrlField label={say('Image URL (optional)')} value={slideContent.imageUrl} onChange={(url) => setSlide({ imageUrl: url })} placeholder="https://example.com/image.jpg" />
          <Preview url={slideContent.imageUrl} />
        </>
      ) : (
        <>
          <PromptField question={question} onPatch={onPatch} />
          <AnswerEditor question={question} onPatch={onPatch} />
          {type !== 'draw' && (
            <>
              <UrlField label={type === 'hotspot' ? say('Image URL') : say('Image URL (optional)')} value={imageUrl} onChange={(url) => onPatch({ imageUrl: url })} placeholder="https://example.com/image.jpg" />
              {type !== 'hotspot' && <Preview url={imageUrl} />}
              {showMedia ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><UrlField label={say('Audio URL (optional)')} value={audioUrl} onChange={(url) => onPatch({ audioUrl: url })} placeholder="https://example.com/clip.mp3" />{audioUrl && <audio src={audioUrl} controls className="mt-2 w-full" />}</div>
                  <div><UrlField label={say('Video URL (optional)')} value={videoUrl} onChange={(url) => onPatch({ videoUrl: url })} placeholder="https://example.com/clip.mp4" />{videoUrl && <video src={videoUrl} controls playsInline className="mt-2 max-h-40 w-full rounded-xl" />}</div>
                </div>
              ) : <button type="button" onClick={() => setShowMedia(true)} className="btn-ghost -ms-3 px-3 text-primary"><Plus className="h-5 w-5" aria-hidden />{say('Add audio or video')}</button>}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Preview({ url }) {
  const [broken, setBroken] = useState(null);
  if (!url) return null;
  if (broken === url) return <p className="notice-error">{say('This image could not be loaded. Check that the address opens a picture.')}</p>;
  return <img src={url} alt="" className="max-h-56 rounded-xl bg-white object-contain" onError={() => setBroken(url)} />;
}

function QuestionOptions({ question, onPatch }) {
  const { type, slideContent } = question;
  return (
    <div className="card space-y-4 p-4">
      <h2 className="text-lg font-extrabold">{say('Options')}</h2>
      <div className="grid grid-cols-2 items-end gap-4 xl:grid-cols-1">
        {type === 'slide' ? (
          <NumberField label={say('Move on after (seconds)')} hint={say('0 waits for your click.')} value={slideContent.autoplayDurationSec} min={0} max={60} onChange={(n) => onPatch({ slideContent: { ...slideContent, autoplayDurationSec: n } })} />
        ) : (
          <>
            <NumberField label={say('Time limit (seconds)')} value={question.timeLimitSec} min={5} max={180} onChange={(timeLimitSec) => onPatch({ timeLimitSec })} />
            <NumberField label={say('Points')} value={question.points} min={0} max={2000} onChange={(points) => onPatch({ points })} />
            <div className="col-span-2 space-y-2 xl:col-span-1">
              <SelectField label={say('Points multiplier')} value={question.multiplier} onChange={(m) => onPatch({ multiplier: Number(m) })} options={MULTIPLIERS.map(([n, label]) => [n, say(label)])} />
              {question.multiplier > 1 && <Toggle checked={question.roundType === 'mystery'} onChange={(on) => onPatch({ roundType: on ? 'mystery' : '' })} title={say('Mystery round')} desc={say('Nobody knows what it is worth until the results.')} />}
            </div>
            {!['hotspot', 'draw'].includes(type) && (
              <div className="col-span-2 xl:col-span-1">
                <NumberField label={say('Memory flash (seconds)')} hint={say('Hides the image after this many seconds. 0 keeps it visible.')} value={question.flashDurationSec} min={0} max={60} onChange={(flashDurationSec) => onPatch({ flashDurationSec })} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function QuizSettings({ quiz, edit }) {
  const [tag, setTag] = useState('');
  // A quiz may have a colour from before this palette. It stays on offer, and marked.
  const [colors] = useState(() => (COLORS.some(([, color]) => color === quiz.coverColor) ? COLORS : [['Current color', quiz.coverColor], ...COLORS]));
  function addTag(e) {
    e.preventDefault();
    const next = tag.trim().toLowerCase();
    if (next && !quiz.tags.includes(next) && quiz.tags.length < 10) edit({ tags: [...quiz.tags, next] });
    setTag('');
  }
  return (
    <div className="card space-y-4 p-4 sm:p-6">
      <h2 className="text-lg font-extrabold">{say('Quiz settings')}</h2>
      <Field label={say('Description')}>
        {(id) => <textarea id={id} dir="auto" className="input min-h-16 resize-y" value={quiz.description} onChange={(e) => edit({ description: e.target.value })} placeholder={say("What's this quiz about?")} maxLength={500} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={say('Visibility')} value={quiz.visibility} onChange={(visibility) => edit({ visibility })} options={[['private', say('Private (only you)')], ['public', say('Public (anyone with the link)')]]} />
        <div>
          <p className="label">{say('Cover color')}</p>
          <div className="flex flex-wrap gap-1">
            {colors.map(([name, color]) => (
              <button key={color} type="button" onClick={() => edit({ coverColor: color })} aria-label={say(name)} aria-pressed={quiz.coverColor === color} className="grid h-11 w-11 place-items-center rounded-xl">
                <span className={clsx('h-8 w-8 rounded-lg transition-transform', quiz.coverColor === color ? 'scale-110 ring-[3px] ring-primary ring-offset-2' : 'dark:ring-1 dark:ring-line-strong')} style={{ background: color }} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <form onSubmit={addTag}>
        <label className="label" htmlFor="tag">{say('Tags')}</label>
        <div className="flex gap-2">
          <TextInput id="tag" value={tag} onChange={setTag} placeholder={say('Add a tag')} maxLength={24} />
          <button className="btn-secondary">{say('Add')}</button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {quiz.tags.map((t) => <button key={t} type="button" onClick={() => edit({ tags: quiz.tags.filter((x) => x !== t) })} aria-label={say('Remove tag {tag}', { tag: t })} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-soft px-4 font-bold text-brand"><bdi>{t}</bdi><X className="h-4 w-4" aria-hidden /></button>)}
        </div>
      </form>
    </div>
  );
}
