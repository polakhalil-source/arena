import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Layout } from '../../components/Layout.jsx';
import { api } from '../../lib/api.js';

const colors = ['#6366f1', '#ec4899', '#f97316', '#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444'];

const QUESTION_TYPE_LABELS = {
  mcq: 'Multiple Choice', truefalse: 'True / False', multi: 'Multiple Select',
  typing: 'Type Answer', poll: 'Poll (no correct)',
  ordering: 'Ordering / Timeline', match: 'Match Pairs',
  fillblank: 'Fill in the Blank', hotspot: 'Hotspot (click image)', classify: 'Classify',
  draw: 'Drawing (gallery)', slide: 'Slide Card (cinematic)',
};

const QUESTION_TYPE_DESC = {
  mcq: 'Pick one of several choices. Exactly one correct.',
  truefalse: 'Quick True or False question.',
  multi: 'Pick all correct answers. Partial credit awarded.',
  typing: 'Players type their answer. Multiple accepted spellings supported.',
  poll: 'Gather opinions — no correct answer. Awards small participation points.',
  ordering: 'Players arrange items into the correct sequence. Add an optional subtitle (e.g. a date) for timeline-style questions.',
  match: 'Players match items on the left to items on the right.',
  fillblank: 'Use ___ in your prompt to mark each blank. Players type each missing word.',
  hotspot: 'Players tap the correct area on an image. Add one or more correct regions.',
  classify: 'Players sort items into the correct categories. Partial credit per item.',
  draw: 'Players draw on a canvas. All drawings are shown back in a gallery during reveal. Participation-based scoring.',
  slide: 'Non-question slide card with text and optional image. Shows cinematic transitions. No scoring. Perfect for announcements and breaks.',
};

function emptyQuestion(type = 'mcq') {
  const base = {
    type, prompt: '', imageUrl: '', audioUrl: '', videoUrl: '',
    choices: [], acceptedAnswers: [], caseSensitive: false,
    items: [], pairs: [], blanks: [], hotspots: [],
    categories: [], classifyItems: [],
    timeLimitSec: 20, points: 1000,
    multiplier: 1, roundType: '', flashDurationSec: 0,
    slideContent: { text: '', imageUrl: '', autoplayDurationSec: 0 },
  };
  if (type === 'truefalse') return { ...base, choices: [{ text: 'True', correct: true }, { text: 'False', correct: false }], timeLimitSec: 15 };
  if (type === 'typing') return { ...base, acceptedAnswers: [''], timeLimitSec: 20 };
  if (type === 'multi') return { ...base, choices: [{ text: '', correct: true }, { text: '', correct: true }, { text: '', correct: false }, { text: '', correct: false }], timeLimitSec: 25, points: 1500 };
  if (type === 'poll') return { ...base, choices: [{ text: '', correct: false }, { text: '', correct: false }, { text: '', correct: false }, { text: '', correct: false }], timeLimitSec: 15, points: 500 };
  if (type === 'ordering') return { ...base, items: [{ text: '', subtitle: '' }, { text: '', subtitle: '' }, { text: '', subtitle: '' }, { text: '', subtitle: '' }], timeLimitSec: 30, points: 1500 };
  if (type === 'match') return { ...base, pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }], timeLimitSec: 30, points: 1500 };
  if (type === 'fillblank') return { ...base, prompt: 'The capital of France is ___.', blanks: [{ acceptedAnswers: [''] }], timeLimitSec: 25, points: 1500 };
  if (type === 'hotspot') return { ...base, hotspots: [], timeLimitSec: 20, points: 1500 };
  if (type === 'classify') return {
    ...base,
    categories: [{ name: 'Category A' }, { name: 'Category B' }],
    classifyItems: [{ text: '', categoryIdx: 0 }, { text: '', categoryIdx: 0 }, { text: '', categoryIdx: 1 }, { text: '', categoryIdx: 1 }],
    timeLimitSec: 40, points: 2000,
  };
  if (type === 'draw') return { ...base, timeLimitSec: 60, points: 1000 };
  if (type === 'slide') return { ...base, timeLimitSec: 5, points: 0, slideContent: { text: 'Your slide title here!', imageUrl: '', autoplayDurationSec: 5 } };
  return { ...base, choices: [{ text: '', correct: true }, { text: '', correct: false }, { text: '', correct: false }, { text: '', correct: false }] };
}

export function QuizEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [quiz, setQuiz] = useState({
    title: '', description: '', visibility: 'private', coverColor: '#6366f1',
    tags: [], questions: [emptyQuestion('mcq')],
  });
  const [tagInput, setTagInput] = useState('');
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    api.get(`/quizzes/${id}`)
      .then(({ data }) => {
        setQuiz({
          title: data.quiz.title, description: data.quiz.description,
          visibility: data.quiz.visibility, coverColor: data.quiz.coverColor,
          tags: data.quiz.tags || [],
          questions: data.quiz.questions.map((q) => ({
            type: q.type, prompt: q.prompt,
            imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
            choices: (q.choices || []).map((c) => ({ text: c.text, correct: c.correct })),
            acceptedAnswers: q.acceptedAnswers?.length ? q.acceptedAnswers : (q.type === 'typing' ? [''] : []),
            caseSensitive: q.caseSensitive || false,
            items: (q.items || []).map((it) => ({ text: it.text, subtitle: it.subtitle || '' })),
            pairs: (q.pairs || []).map((p) => ({ left: p.left, right: p.right })),
            blanks: (q.blanks || []).map((b) => ({ acceptedAnswers: b.acceptedAnswers?.length ? b.acceptedAnswers : [''] })),
            hotspots: (q.hotspots || []).map((h) => ({ label: h.label || '', x: h.x, y: h.y, w: h.w, h: h.h })),
            categories: (q.categories || []).map((c) => ({ name: c.name })),
            classifyItems: (q.classifyItems || []).map((it) => ({ text: it.text, categoryIdx: it.categoryIdx })),
            timeLimitSec: q.timeLimitSec, points: q.points,
            multiplier: q.multiplier || 1,
            roundType: q.roundType || '',
            flashDurationSec: q.flashDurationSec || 0,
            slideContent: {
              text: q.slideContent?.text || '',
              imageUrl: q.slideContent?.imageUrl || '',
              autoplayDurationSec: q.slideContent?.autoplayDurationSec || 0,
            },
          })),
        });
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load quiz'))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  function patchQuestion(idx, patch) {
    setQuiz((q) => ({ ...q, questions: q.questions.map((qq, i) => (i === idx ? { ...qq, ...patch } : qq)) }));
  }

  function changeQuestionType(idx, newType) {
    setQuiz((q) => ({
      ...q,
      questions: q.questions.map((qq, i) => {
        if (i !== idx) return qq;
        const fresh = emptyQuestion(newType);
        return {
          ...fresh,
          prompt: newType === 'fillblank' && !qq.prompt.match(/_{3,}/) ? fresh.prompt : (qq.prompt || ''),
          imageUrl: qq.imageUrl, audioUrl: qq.audioUrl, videoUrl: qq.videoUrl,
          timeLimitSec: newType === 'slide' ? fresh.timeLimitSec : qq.timeLimitSec,
          points: newType === 'slide' ? 0 : qq.points,
          multiplier: qq.multiplier || 1,
          roundType: qq.roundType || '',
          slideContent: newType === 'slide' ? (qq.slideContent?.text ? qq.slideContent : fresh.slideContent) : fresh.slideContent,
        };
      }),
    }));
  }

  const addQuestion = () => {
    setQuiz((q) => ({ ...q, questions: [...q.questions, emptyQuestion('mcq')] }));
    setSelectedIdx(quiz.questions.length); // Select the newly added question
  };
  const removeQuestion = (idx) => {
    if (quiz.questions.length <= 1) return;
    setQuiz((q) => ({ ...q, questions: q.questions.filter((_, i) => i !== idx) }));
    setSelectedIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };
  const duplicateQuestion = (idx) => {
    setQuiz((q) => {
      const copy = JSON.parse(JSON.stringify(q.questions[idx]));
      const qs = [...q.questions];
      qs.splice(idx + 1, 0, copy);
      return { ...q, questions: qs };
    });
    setSelectedIdx(idx + 1);
  };
  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (!t || quiz.tags.includes(t) || quiz.tags.length >= 10) return;
    setQuiz((q) => ({ ...q, tags: [...q.tags, t] })); setTagInput('');
  };
  const removeTag = (t) => setQuiz((q) => ({ ...q, tags: q.tags.filter((x) => x !== t) }));
  const reorderQuestions = (fromIdx, toIdx) => {
    if (fromIdx === null || fromIdx === undefined || fromIdx === toIdx) return;
    setQuiz((q) => {
      const qs = [...q.questions];
      const [moved] = qs.splice(fromIdx, 1);
      qs.splice(toIdx, 0, moved);
      return { ...q, questions: qs };
    });
    // Keep selection on the moved item
    setSelectedIdx(toIdx);
  };

  async function save() {
    setError('');
    if (!quiz.title.trim()) return setError('Title is required');
    for (let i = 0; i < quiz.questions.length; i += 1) {
      const q = quiz.questions[i];
      if (q.type === 'slide') {
        if (!q.slideContent?.text?.trim()) return setError(`Slide ${i + 1}: text is required`);
      } else {
        if (!q.prompt.trim()) return setError(`Question ${i + 1}: prompt is required`);
      }
      if (['mcq', 'truefalse', 'multi', 'poll'].includes(q.type)) {
        const filled = q.choices.filter((c) => c.text.trim());
        if (filled.length < 2) return setError(`Question ${i + 1}: needs at least 2 choices`);
        if (q.type !== 'poll' && !filled.some((c) => c.correct)) return setError(`Question ${i + 1}: mark at least one correct answer`);
        if (q.type === 'mcq' && filled.filter((c) => c.correct).length > 1) return setError(`Question ${i + 1}: MCQ allows only one correct`);
      }
      if (q.type === 'typing' && q.acceptedAnswers.filter((a) => a.trim()).length === 0) return setError(`Question ${i + 1}: at least one accepted answer required`);
      if (q.type === 'ordering' && q.items.filter((it) => it.text.trim()).length < 2) return setError(`Question ${i + 1}: ordering needs at least 2 items`);
      if (q.type === 'match' && q.pairs.filter((p) => p.left.trim() && p.right.trim()).length < 2) return setError(`Question ${i + 1}: match needs at least 2 complete pairs`);
      if (q.type === 'fillblank') {
        const placeholders = (q.prompt.match(/_{3,}/g) || []).length;
        if (placeholders < 1) return setError(`Question ${i + 1}: use ___ in the prompt to mark blanks`);
        if (q.blanks.length !== placeholders) return setError(`Question ${i + 1}: provide answers for all ${placeholders} blanks`);
        for (let b = 0; b < q.blanks.length; b += 1) {
          if (q.blanks[b].acceptedAnswers.filter((a) => a.trim()).length === 0)
            return setError(`Question ${i + 1}, blank ${b + 1}: at least one accepted answer required`);
        }
      }
      if (q.type === 'hotspot') {
        if (!q.imageUrl) return setError(`Question ${i + 1}: hotspot requires an image URL`);
        if (q.hotspots.length < 1) return setError(`Question ${i + 1}: add at least one hotspot region`);
      }
      if (q.type === 'classify') {
        if (q.categories.filter((c) => c.name.trim()).length < 2) return setError(`Question ${i + 1}: classify needs at least 2 categories`);
        if (q.classifyItems.filter((it) => it.text.trim()).length < 2) return setError(`Question ${i + 1}: classify needs at least 2 items`);
      }
    }

    setSaving(true);
    try {
      const payload = {
        ...quiz,
        questions: quiz.questions.map((q) => ({
          type: q.type, prompt: q.prompt || '',
          imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
          choices: ['mcq', 'truefalse', 'multi', 'poll'].includes(q.type) ? q.choices.filter((c) => c.text.trim()) : [],
          acceptedAnswers: q.type === 'typing' ? q.acceptedAnswers.filter((a) => a.trim()) : [],
          caseSensitive: ['typing', 'fillblank'].includes(q.type) ? !!q.caseSensitive : false,
          items: q.type === 'ordering' ? q.items.filter((it) => it.text.trim()).map((it) => ({ text: it.text, subtitle: it.subtitle || '' })) : [],
          pairs: q.type === 'match' ? q.pairs.filter((p) => p.left.trim() && p.right.trim()) : [],
          blanks: q.type === 'fillblank' ? q.blanks.map((b) => ({ acceptedAnswers: b.acceptedAnswers.filter((a) => a.trim()) })) : [],
          hotspots: q.type === 'hotspot' ? q.hotspots.map((h) => ({ label: h.label || '', x: +h.x, y: +h.y, w: +h.w, h: +h.h })) : [],
          categories: q.type === 'classify' ? q.categories.filter((c) => c.name.trim()) : [],
          classifyItems: q.type === 'classify' ? q.classifyItems.filter((it) => it.text.trim()) : [],
          timeLimitSec: q.timeLimitSec, points: q.points,
          multiplier: q.multiplier || 1,
          roundType: q.roundType || '',
          flashDurationSec: q.flashDurationSec || 0,
          slideContent: q.type === 'slide' ? {
            text: q.slideContent?.text || '',
            imageUrl: q.slideContent?.imageUrl || '',
            autoplayDurationSec: q.slideContent?.autoplayDurationSec || 0,
          } : { text: '', imageUrl: '', autoplayDurationSec: 0 },
        })),
      };
      if (isEdit) { await api.put(`/quizzes/${id}`, payload); navigate('/quizzes'); }
      else { const { data } = await api.post('/quizzes', payload); navigate(`/quizzes/${data.quiz.id}/edit`, { replace: true }); }
    } catch (err) {
      const details = err.response?.data?.details;
      if (details) { const first = Object.values(details).flat()[0]; setError(first?.message || first || 'Save failed'); }
      else setError(err.response?.data?.error || 'Save failed');
    } finally { setSaving(false); }
  }

  if (loading) return <Layout><div className="max-w-4xl mx-auto px-4 py-12 text-center text-white/50">Loading…</div></Layout>;

  const currentQ = quiz.questions[selectedIdx] || quiz.questions[0];

  return (
    <Layout>
      <div className="flex flex-col h-[calc(100vh-80px)]">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-ink-900/40">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <input className="input flex-1 max-w-md text-base font-semibold" value={quiz.title}
              onChange={(e) => setQuiz((q) => ({ ...q, title: e.target.value }))}
              placeholder="Quiz title..." maxLength={120} />
            <button onClick={() => setShowSettings((v) => !v)} className="btn-ghost text-sm">⚙️ Settings</button>
          </div>
          <div className="flex gap-2">
            <button onClick={() => navigate('/quizzes')} className="btn-ghost">Exit</button>
            <button onClick={save} disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </div>

        {error && <div className="mx-4 mt-3 bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>}

        {/* Quiz-wide settings (collapsible) */}
        {showSettings && (
          <div className="card mx-4 mt-3 p-4 space-y-4">
            <div>
              <label className="label">Description</label>
              <textarea className="input min-h-[60px] resize-y" value={quiz.description}
                onChange={(e) => setQuiz((q) => ({ ...q, description: e.target.value }))}
                placeholder="What's this quiz about?" maxLength={500} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Visibility</label>
                <select className="input" value={quiz.visibility} onChange={(e) => setQuiz((q) => ({ ...q, visibility: e.target.value }))}>
                  <option value="private">Private (only you)</option>
                  <option value="public">Public (anyone can find)</option>
                </select>
              </div>
              <div>
                <label className="label">Cover color</label>
                <div className="flex gap-2 flex-wrap">
                  {colors.map((c) => (
                    <button key={c} type="button" onClick={() => setQuiz((q) => ({ ...q, coverColor: c }))}
                      className={`w-9 h-9 rounded-lg transition ${quiz.coverColor === c ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/10'}`}
                      style={{ background: c }} />
                  ))}
                </div>
              </div>
            </div>
            <div>
              <label className="label">Tags</label>
              <div className="flex gap-2 flex-wrap mb-2">
                {quiz.tags.map((t) => (<span key={t} className="chip">{t}<button onClick={() => removeTag(t)} className="text-white/40 hover:text-white">×</button></span>))}
              </div>
              <div className="flex gap-2">
                <input className="input" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())} placeholder="Add a tag" maxLength={24} />
                <button type="button" onClick={addTag} className="btn-secondary">Add</button>
              </div>
            </div>
          </div>
        )}

        {/* 3-column layout */}
        <div className="flex flex-1 overflow-hidden">
          {/* LEFT: Thumbnails sidebar */}
          <div className="w-64 border-r border-white/10 overflow-y-auto p-3 space-y-2 bg-ink-900/30">
            {quiz.questions.map((q, qIdx) => (
              <QuestionThumbnail key={qIdx} question={q} index={qIdx}
                selected={selectedIdx === qIdx}
                isDragging={draggedIdx === qIdx}
                onSelect={() => setSelectedIdx(qIdx)}
                onDelete={() => removeQuestion(qIdx)}
                onDuplicate={() => duplicateQuestion(qIdx)}
                onDragStart={() => setDraggedIdx(qIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => reorderQuestions(draggedIdx, qIdx)}
                onDragEnd={() => setDraggedIdx(null)}
                canRemove={quiz.questions.length > 1} />
            ))}
            <button onClick={addQuestion} className="btn-secondary w-full py-3 border-dashed text-sm">+ Add</button>
          </div>

          {/* CENTER: Main question editing */}
          <div className="flex-1 overflow-y-auto p-6 bg-ink-950/50">
            <QuestionMainEditor question={currentQ}
              onPatch={(patch) => patchQuestion(selectedIdx, patch)} />
          </div>

          {/* RIGHT: Question properties */}
          <div className="w-80 border-l border-white/10 overflow-y-auto p-4 bg-ink-900/30">
            <h3 className="font-bold text-sm uppercase tracking-wider text-white/60 mb-4">⚙️ Question Properties</h3>
            <QuestionPropertiesPanel question={currentQ}
              onChangeType={(t) => changeQuestionType(selectedIdx, t)}
              onPatch={(patch) => patchQuestion(selectedIdx, patch)} />
          </div>
        </div>
      </div>
    </Layout>
  );
}

function QuestionThumbnail({ question, index, selected, isDragging, onSelect, onDelete, onDuplicate, onDragStart, onDragOver, onDrop, onDragEnd, canRemove }) {
  const typeLabel = QUESTION_TYPE_LABELS[question.type] || question.type;
  const isSlide = question.type === 'slide';
  const preview = isSlide ? (question.slideContent?.text || 'Untitled slide') : (question.prompt || 'Untitled question');
  return (
    <div draggable onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop} onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`group relative rounded-lg p-2 cursor-pointer transition border ${
        selected ? 'bg-brand-500/20 border-brand-400 shadow-lg' : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'
      } ${isDragging ? 'opacity-40' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="text-white/30 select-none text-xs pt-1">⋮⋮</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-white/60">{index + 1}</span>
            <span className="text-[10px] uppercase tracking-wider text-white/40 truncate ml-1">{typeLabel}</span>
          </div>
          <p className="text-xs font-medium truncate" title={preview}>{preview}</p>
          <div className="flex items-center gap-2 mt-1">
            {!isSlide && <span className="text-[10px] text-white/40">{question.timeLimitSec}s · {question.points}pts</span>}
            {question.multiplier > 1 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                question.multiplier === 2 ? 'bg-yellow-500/20 text-yellow-300' :
                question.multiplier === 3 ? 'bg-purple-500/20 text-purple-300' :
                'bg-orange-500/20 text-orange-300'}`}>
                {question.multiplier}X
              </span>
            )}
            {isSlide && <span className="text-[10px] text-brand-300">📺 Slide</span>}
          </div>
        </div>
      </div>
      <div className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition flex gap-1">
        <button onClick={(e) => { e.stopPropagation(); onDuplicate(); }}
          className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 text-xs flex items-center justify-center" title="Duplicate">📋</button>
        {canRemove && <button onClick={(e) => { e.stopPropagation(); if (confirm('Delete this question?')) onDelete(); }}
          className="w-6 h-6 rounded bg-red-500/20 hover:bg-red-500/40 text-red-300 text-xs flex items-center justify-center" title="Delete">×</button>}
      </div>
    </div>
  );
}

function QuestionMainEditor({ question, onPatch }) {
  const [showMedia, setShowMedia] = useState(!!(question.audioUrl || question.videoUrl));
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <p className="text-xs text-white/40">{QUESTION_TYPE_DESC[question.type]}</p>

      {question.type === 'slide' ? (
        <div className="space-y-4 p-6 rounded-xl bg-brand-500/10 border border-brand-500/30">
          <h3 className="font-semibold text-brand-300 text-lg">📺 Slide Content</h3>
          <div>
            <label className="label">Slide text *</label>
            <textarea className="input min-h-[120px] resize-y text-xl text-center font-bold"
              value={question.slideContent?.text || ''}
              onChange={(e) => onPatch({ slideContent: { ...question.slideContent, text: e.target.value } })}
              placeholder="🎯 BONUS ROUND INCOMING!" maxLength={200} />
          </div>
          <div>
            <label className="label">Image URL (optional)</label>
            <input className="input" value={question.slideContent?.imageUrl || ''}
              onChange={(e) => onPatch({ slideContent: { ...question.slideContent, imageUrl: e.target.value } })}
              placeholder="https://example.com/image.jpg" maxLength={500} />
            {question.slideContent?.imageUrl && (
              <div className="mt-2 rounded-lg overflow-hidden bg-ink-800/60 max-w-md">
                <img src={question.slideContent.imageUrl} alt="" className="w-full max-h-64 object-contain" onError={(e) => (e.target.style.display = 'none')} />
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div>
            <label className="label text-base font-semibold">Question {question.type === 'fillblank' && <span className="text-amber-300 text-sm font-normal">(use ___ for each blank)</span>}</label>
            <textarea className="input min-h-[100px] resize-y text-lg" value={question.prompt}
              onChange={(e) => onPatch({ prompt: e.target.value })}
              placeholder={question.type === 'fillblank' ? 'e.g. The capital of France is ___ and sits on the ___ river.' : 'What do you want to ask?'}
              maxLength={800} />
            {question.type === 'fillblank' && (
              <p className="text-xs text-white/50 mt-1">Blanks detected: <span className="text-brand-300 font-bold">{(question.prompt.match(/_{3,}/g) || []).length}</span></p>
            )}
          </div>

          {question.type !== 'draw' && (
            <div>
              <label className="label">Image URL (optional)</label>
              <input className="input" value={question.imageUrl || ''} onChange={(e) => onPatch({ imageUrl: e.target.value })} placeholder="https://example.com/image.jpg" maxLength={500} />
              {question.imageUrl && question.type !== 'hotspot' && (
                <div className="mt-2 rounded-lg overflow-hidden bg-ink-800/60 max-w-md">
                  <img src={question.imageUrl} alt="" className="w-full max-h-48 object-contain" onError={(e) => (e.target.style.display = 'none')} />
                </div>
              )}
            </div>
          )}

          {question.type !== 'draw' && (
            !showMedia ? (
              <button type="button" onClick={() => setShowMedia(true)} className="text-xs text-white/50 hover:text-white">+ Add audio or video URL</button>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4 p-3 rounded-lg bg-white/5">
                <div>
                  <label className="label text-xs">Audio URL</label>
                  <input className="input py-2 text-sm" value={question.audioUrl || ''} onChange={(e) => onPatch({ audioUrl: e.target.value })} placeholder="https://example.com/clip.mp3" />
                  {question.audioUrl && <audio src={question.audioUrl} controls className="w-full mt-2" />}
                </div>
                <div>
                  <label className="label text-xs">Video URL</label>
                  <input className="input py-2 text-sm" value={question.videoUrl || ''} onChange={(e) => onPatch({ videoUrl: e.target.value })} placeholder="https://example.com/clip.mp4" />
                  {question.videoUrl && <video src={question.videoUrl} controls className="w-full max-h-32 mt-2" />}
                </div>
              </div>
            )
          )}

          {['mcq', 'truefalse', 'multi', 'poll'].includes(question.type) && <ChoicesEditor question={question} onPatch={onPatch} />}
          {question.type === 'typing' && <TypingEditor question={question} onPatch={onPatch} />}
          {question.type === 'ordering' && <OrderingEditor question={question} onPatch={onPatch} />}
          {question.type === 'match' && <MatchEditor question={question} onPatch={onPatch} />}
          {question.type === 'fillblank' && <FillBlankEditor question={question} onPatch={onPatch} />}
          {question.type === 'hotspot' && <HotspotEditor question={question} onPatch={onPatch} />}
          {question.type === 'classify' && <ClassifyEditor question={question} onPatch={onPatch} />}
          {question.type === 'draw' && (
            <div className="p-4 rounded-lg bg-brand-500/10 border border-brand-500/30 text-sm">
              <p className="font-semibold mb-1">🎨 No correct answer needed.</p>
              <p className="text-white/70">Every player who submits a drawing gets the configured points. All drawings are shown back to everyone in a gallery during reveal.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function QuestionPropertiesPanel({ question, onChangeType, onPatch }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="label">Question type</label>
        <select className="input py-2" value={question.type} onChange={(e) => onChangeType(e.target.value)}>
          {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {question.type !== 'slide' && (
        <>
          <div>
            <label className="label">Time limit (seconds)</label>
            <input type="number" className="input" value={question.timeLimitSec}
              onChange={(e) => onPatch({ timeLimitSec: Math.max(5, Math.min(180, Number(e.target.value) || 20)) })}
              min={5} max={180} />
          </div>
          <div>
            <label className="label">Points</label>
            <input type="number" className="input" value={question.points}
              onChange={(e) => onPatch({ points: Math.max(0, Math.min(2000, Number(e.target.value) || 1000)) })}
              min={0} max={2000} step={100} />
          </div>
          <div>
            <label className="label">Points multiplier</label>
            <select className="input py-2" value={question.multiplier || 1} onChange={(e) => onPatch({ multiplier: Number(e.target.value) })}>
              <option value={1}>1X (normal)</option>
              <option value={2}>2X (double points)</option>
              <option value={3}>3X (triple points)</option>
            </select>
          </div>
          <div>
            <label className="label">Round type (optional)</label>
            <select className="input py-2" value={question.roundType || ''} onChange={(e) => onPatch({ roundType: e.target.value })}>
              <option value="">None</option>
              <option value="double">Double</option>
              <option value="triple">Triple</option>
              <option value="mystery">Mystery (hidden until reveal)</option>
              <option value="sudden">Sudden Death</option>
              <option value="boss">Boss Round</option>
            </select>
          </div>
          <div>
            <label className="label">🧠 Memory Flash (seconds)</label>
            <input type="number" className="input" value={question.flashDurationSec || 0}
              onChange={(e) => onPatch({ flashDurationSec: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })}
              min={0} max={60} placeholder="0" />
            <p className="text-xs text-white/40 mt-1">Image hides after N seconds. 0 = no flash mode.</p>
          </div>
        </>
      )}

      {question.type === 'slide' && (
        <div>
          <label className="label">Auto-advance after</label>
          <input type="number" className="input" value={question.slideContent?.autoplayDurationSec || 0}
            onChange={(e) => onPatch({ slideContent: { ...question.slideContent, autoplayDurationSec: Math.max(0, Math.min(60, Number(e.target.value) || 0)) } })}
            min={0} max={60} placeholder="0" />
          <p className="text-xs text-white/40 mt-1">0 = manual click to advance, otherwise seconds.</p>
        </div>
      )}
    </div>
  );
}

function ChoicesEditor({ question, onPatch }) {
  const isMulti = question.type === 'multi';
  const isTrueFalse = question.type === 'truefalse';
  const isPoll = question.type === 'poll';

  function setCorrect(cIdx) {
    if (isPoll) return;
    if (isMulti) onPatch({ choices: question.choices.map((c, i) => (i === cIdx ? { ...c, correct: !c.correct } : c)) });
    else onPatch({ choices: question.choices.map((c, i) => ({ ...c, correct: i === cIdx })) });
  }
  const setText = (cIdx, text) => onPatch({ choices: question.choices.map((c, i) => (i === cIdx ? { ...c, text } : c)) });
  const add = () => question.choices.length < 6 && onPatch({ choices: [...question.choices, { text: '', correct: false }] });
  const remove = (cIdx) => question.choices.length > 2 && onPatch({ choices: question.choices.filter((_, i) => i !== cIdx) });

  return (
    <div>
      <label className="label">
        {isPoll ? 'Choices (no correct answer — it\'s a poll)' :
         isMulti ? 'Choices (tap the box to toggle each correct answer)' :
         'Choices (tap the dot to mark the correct one)'}
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        {question.choices.map((c, cIdx) => (
          <div key={cIdx} className={`flex items-center gap-2 rounded-xl p-2 choice-${cIdx}`}>
            {!isPoll ? (
              <button type="button" onClick={() => setCorrect(cIdx)}
                className={`w-7 h-7 ${isMulti ? 'rounded-md' : 'rounded-full'} border-2 grid place-items-center transition ${c.correct ? 'bg-white border-white' : 'border-white/70 hover:bg-white/10'}`}>
                {c.correct && <span className="text-emerald-600 text-sm font-black">✓</span>}
              </button>
            ) : (<span className="w-7 h-7 grid place-items-center text-white/50 text-xs">{cIdx + 1}</span>)}
            <input className="flex-1 bg-transparent text-white placeholder-white/60 focus:outline-none font-semibold" value={c.text} onChange={(e) => setText(cIdx, e.target.value)} placeholder={`Choice ${cIdx + 1}`} maxLength={200} disabled={isTrueFalse} />
            {!isTrueFalse && question.choices.length > 2 && <button type="button" onClick={() => remove(cIdx)} className="text-white/70 hover:text-white px-1">×</button>}
          </div>
        ))}
      </div>
      {!isTrueFalse && question.choices.length < 6 && <button type="button" onClick={add} className="btn-ghost text-sm mt-2">+ Add choice</button>}
    </div>
  );
}

function TypingEditor({ question, onPatch }) {
  const setAns = (idx, text) => onPatch({ acceptedAnswers: question.acceptedAnswers.map((a, i) => (i === idx ? text : a)) });
  const add = () => question.acceptedAnswers.length < 20 && onPatch({ acceptedAnswers: [...question.acceptedAnswers, ''] });
  const remove = (idx) => question.acceptedAnswers.length > 1 && onPatch({ acceptedAnswers: question.acceptedAnswers.filter((_, i) => i !== idx) });
  return (
    <div>
      <label className="label">Accepted answers</label>
      <div className="space-y-2">
        {question.acceptedAnswers.map((a, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="text-white/40 text-sm w-6 text-center">{idx + 1}.</span>
            <input className="input" value={a} onChange={(e) => setAns(idx, e.target.value)} placeholder={idx === 0 ? 'Primary answer' : 'Another acceptable spelling'} maxLength={200} />
            {question.acceptedAnswers.length > 1 && <button type="button" onClick={() => remove(idx)} className="text-white/50 hover:text-white px-1">×</button>}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4 mt-3">
        <button type="button" onClick={add} className="btn-ghost text-sm">+ Add accepted answer</button>
        <label className="flex items-center gap-2 text-sm text-white/70">
          <input type="checkbox" checked={!!question.caseSensitive} onChange={(e) => onPatch({ caseSensitive: e.target.checked })} className="rounded" />Case sensitive
        </label>
      </div>
    </div>
  );
}

function OrderingEditor({ question, onPatch }) {
  const setField = (idx, field, val) => onPatch({ items: question.items.map((it, i) => (i === idx ? { ...it, [field]: val } : it)) });
  const add = () => question.items.length < 8 && onPatch({ items: [...question.items, { text: '', subtitle: '' }] });
  const remove = (idx) => question.items.length > 2 && onPatch({ items: question.items.filter((_, i) => i !== idx) });
  const move = (idx, delta) => {
    const j = idx + delta;
    if (j < 0 || j >= question.items.length) return;
    const next = [...question.items];
    [next[idx], next[j]] = [next[j], next[idx]];
    onPatch({ items: next });
  };
  return (
    <div>
      <label className="label">Items (in correct order — players see them shuffled)</label>
      <p className="text-xs text-white/40 mb-2">Add a subtitle (e.g. a date) to turn this into a timeline.</p>
      <div className="space-y-2">
        {question.items.map((it, idx) => (
          <div key={idx} className="flex items-center gap-2 rounded-xl p-2 bg-white/5">
            <span className="font-bold text-white/60 w-6 text-center">{idx + 1}.</span>
            <div className="flex-1 space-y-1">
              <input className="input py-1.5 text-sm" value={it.text} onChange={(e) => setField(idx, 'text', e.target.value)} placeholder={`Item ${idx + 1}`} maxLength={200} />
              <input className="input py-1 text-xs text-white/70" value={it.subtitle || ''} onChange={(e) => setField(idx, 'subtitle', e.target.value)} placeholder="Subtitle (optional, e.g. 1969)" maxLength={100} />
            </div>
            <div className="flex flex-col gap-0.5">
              <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="px-2 text-xs text-white/70 hover:text-white disabled:opacity-30">▲</button>
              <button type="button" onClick={() => move(idx, 1)} disabled={idx === question.items.length - 1} className="px-2 text-xs text-white/70 hover:text-white disabled:opacity-30">▼</button>
            </div>
            {question.items.length > 2 && <button type="button" onClick={() => remove(idx)} className="text-white/50 hover:text-white px-1">×</button>}
          </div>
        ))}
      </div>
      {question.items.length < 8 && <button type="button" onClick={add} className="btn-ghost text-sm mt-2">+ Add item</button>}
    </div>
  );
}

function MatchEditor({ question, onPatch }) {
  const setSide = (idx, side, val) => onPatch({ pairs: question.pairs.map((p, i) => (i === idx ? { ...p, [side]: val } : p)) });
  const add = () => question.pairs.length < 6 && onPatch({ pairs: [...question.pairs, { left: '', right: '' }] });
  const remove = (idx) => question.pairs.length > 2 && onPatch({ pairs: question.pairs.filter((_, i) => i !== idx) });
  return (
    <div>
      <label className="label">Pairs (left ↔ right — players see both columns shuffled separately)</label>
      <div className="space-y-2">
        {question.pairs.map((p, idx) => (
          <div key={idx} className="flex items-center gap-2 rounded-xl p-2 bg-white/5">
            <span className="font-bold text-white/60 w-6 text-center text-sm">{idx + 1}</span>
            <input className="input flex-1" value={p.left} onChange={(e) => setSide(idx, 'left', e.target.value)} placeholder="Left side" maxLength={200} />
            <span className="text-white/40">↔</span>
            <input className="input flex-1" value={p.right} onChange={(e) => setSide(idx, 'right', e.target.value)} placeholder="Right side" maxLength={200} />
            {question.pairs.length > 2 && <button type="button" onClick={() => remove(idx)} className="text-white/50 hover:text-white px-1">×</button>}
          </div>
        ))}
      </div>
      {question.pairs.length < 6 && <button type="button" onClick={add} className="btn-ghost text-sm mt-2">+ Add pair</button>}
    </div>
  );
}

function FillBlankEditor({ question, onPatch }) {
  const placeholderCount = (question.prompt.match(/_{3,}/g) || []).length;
  useEffect(() => {
    if (placeholderCount === question.blanks.length) return;
    const next = [...question.blanks];
    while (next.length < placeholderCount) next.push({ acceptedAnswers: [''] });
    while (next.length > placeholderCount) next.pop();
    onPatch({ blanks: next });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeholderCount]);

  const setBlankAns = (bIdx, aIdx, text) =>
    onPatch({ blanks: question.blanks.map((b, i) => i !== bIdx ? b : { ...b, acceptedAnswers: b.acceptedAnswers.map((a, j) => j === aIdx ? text : a) }) });
  const addAns = (bIdx) => onPatch({ blanks: question.blanks.map((b, i) => i !== bIdx ? b : { ...b, acceptedAnswers: [...b.acceptedAnswers, ''] }) });
  const removeAns = (bIdx, aIdx) => onPatch({ blanks: question.blanks.map((b, i) => i !== bIdx ? b : { ...b, acceptedAnswers: b.acceptedAnswers.filter((_, j) => j !== aIdx) }) });

  return (
    <div className="space-y-3">
      <label className="label">Accepted answers per blank</label>
      {placeholderCount === 0 ? (
        <p className="text-sm text-amber-300/80">Add ___ (three underscores) to your prompt to create blanks.</p>
      ) : (
        <div className="space-y-3">
          {question.blanks.map((b, bIdx) => (
            <div key={bIdx} className="rounded-xl bg-white/5 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-brand-300">Blank #{bIdx + 1}</span>
                <span className="text-xs text-white/40">{b.acceptedAnswers.length} accepted</span>
              </div>
              <div className="space-y-1.5">
                {b.acceptedAnswers.map((a, aIdx) => (
                  <div key={aIdx} className="flex items-center gap-2">
                    <input className="input py-1.5 text-sm" value={a} onChange={(e) => setBlankAns(bIdx, aIdx, e.target.value)} placeholder={aIdx === 0 ? 'Primary' : 'Alt'} maxLength={200} />
                    {b.acceptedAnswers.length > 1 && <button type="button" onClick={() => removeAns(bIdx, aIdx)} className="text-white/50 hover:text-white px-1">×</button>}
                  </div>
                ))}
              </div>
              {b.acceptedAnswers.length < 10 && <button type="button" onClick={() => addAns(bIdx)} className="btn-ghost text-xs mt-1">+ Add accepted spelling</button>}
            </div>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-white/70">
        <input type="checkbox" checked={!!question.caseSensitive} onChange={(e) => onPatch({ caseSensitive: e.target.checked })} className="rounded" />Case sensitive
      </label>
    </div>
  );
}

function HotspotEditor({ question, onPatch }) {
  const imgRef = useRef(null);
  const [drawing, setDrawing] = useState(null);
  function getRel(e) {
    const rect = imgRef.current.getBoundingClientRect();
    const cx = e.clientX || (e.touches?.[0]?.clientX) || 0;
    const cy = e.clientY || (e.touches?.[0]?.clientY) || 0;
    const x = ((cx - rect.left) / rect.width) * 100;
    const y = ((cy - rect.top) / rect.height) * 100;
    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  }
  function onDown(e) { e.preventDefault(); const { x, y } = getRel(e); setDrawing({ startX: x, startY: y, endX: x, endY: y }); }
  function onMove(e) { if (!drawing) return; const { x, y } = getRel(e); setDrawing({ ...drawing, endX: x, endY: y }); }
  function onUp() {
    if (!drawing) return;
    const x = Math.min(drawing.startX, drawing.endX);
    const y = Math.min(drawing.startY, drawing.endY);
    const w = Math.abs(drawing.endX - drawing.startX);
    const h = Math.abs(drawing.endY - drawing.startY);
    setDrawing(null);
    if (w < 3 || h < 3) return;
    if (question.hotspots.length >= 6) return;
    onPatch({ hotspots: [...question.hotspots, { label: `Region ${question.hotspots.length + 1}`, x, y, w, h }] });
  }
  const removeHotspot = (idx) => onPatch({ hotspots: question.hotspots.filter((_, i) => i !== idx) });
  const setLabel = (idx, label) => onPatch({ hotspots: question.hotspots.map((h, i) => i === idx ? { ...h, label } : h) });

  if (!question.imageUrl) return <p className="text-sm text-amber-300/80">Paste an image URL above first, then draw rectangles to mark the correct regions.</p>;

  return (
    <div className="space-y-3">
      <label className="label">Click and drag on the image to draw correct regions ({question.hotspots.length}/6)</label>
      <div className="relative rounded-xl overflow-hidden bg-ink-800/60 select-none" style={{ touchAction: 'none' }}>
        <img ref={imgRef} src={question.imageUrl} alt="" draggable={false}
          onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}
          onTouchStart={onDown} onTouchMove={onMove} onTouchEnd={onUp}
          className="w-full max-h-[400px] object-contain cursor-crosshair"
          onError={(e) => (e.target.style.display = 'none')} />
        {question.hotspots.map((h, idx) => (
          <div key={idx} className="absolute border-2 border-emerald-400 bg-emerald-400/20 pointer-events-none flex items-start justify-end p-1"
            style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }}>
            <span className="text-xs bg-emerald-500 text-black font-bold px-1 rounded">{idx + 1}</span>
          </div>
        ))}
        {drawing && (
          <div className="absolute border-2 border-dashed border-yellow-400 bg-yellow-400/20 pointer-events-none"
            style={{
              left: `${Math.min(drawing.startX, drawing.endX)}%`, top: `${Math.min(drawing.startY, drawing.endY)}%`,
              width: `${Math.abs(drawing.endX - drawing.startX)}%`, height: `${Math.abs(drawing.endY - drawing.startY)}%`,
            }} />
        )}
      </div>
      {question.hotspots.length > 0 && (
        <div className="space-y-1">
          {question.hotspots.map((h, idx) => (
            <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-white/5 text-sm">
              <span className="w-6 text-center font-bold text-emerald-300">{idx + 1}</span>
              <input className="input py-1 text-sm flex-1" value={h.label} onChange={(e) => setLabel(idx, e.target.value)} placeholder="Label (optional)" />
              <span className="text-xs text-white/40 tabular-nums">{Math.round(h.x)},{Math.round(h.y)} {Math.round(h.w)}×{Math.round(h.h)}</span>
              <button type="button" onClick={() => removeHotspot(idx)} className="text-white/50 hover:text-white px-1">×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClassifyEditor({ question, onPatch }) {
  const setCatName = (idx, name) => onPatch({ categories: question.categories.map((c, i) => i === idx ? { name } : c) });
  const addCat = () => question.categories.length < 5 && onPatch({ categories: [...question.categories, { name: `Category ${String.fromCharCode(65 + question.categories.length)}` }] });
  const removeCat = (idx) => {
    if (question.categories.length <= 2) return;
    onPatch({
      categories: question.categories.filter((_, i) => i !== idx),
      classifyItems: question.classifyItems
        .filter((it) => it.categoryIdx !== idx)
        .map((it) => ({ ...it, categoryIdx: it.categoryIdx > idx ? it.categoryIdx - 1 : it.categoryIdx })),
    });
  };
  const setItemText = (idx, text) => onPatch({ classifyItems: question.classifyItems.map((it, i) => i === idx ? { ...it, text } : it) });
  const setItemCat = (idx, categoryIdx) => onPatch({ classifyItems: question.classifyItems.map((it, i) => i === idx ? { ...it, categoryIdx: Number(categoryIdx) } : it) });
  const addItem = () => question.classifyItems.length < 12 && onPatch({ classifyItems: [...question.classifyItems, { text: '', categoryIdx: 0 }] });
  const removeItem = (idx) => question.classifyItems.length > 2 && onPatch({ classifyItems: question.classifyItems.filter((_, i) => i !== idx) });

  return (
    <div className="space-y-4">
      <div>
        <label className="label">Categories ({question.categories.length}/5)</label>
        <div className="grid sm:grid-cols-2 gap-2">
          {question.categories.map((c, idx) => (
            <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-white/5">
              <span className="w-6 text-center text-xs font-bold text-white/60">{String.fromCharCode(65 + idx)}</span>
              <input className="input py-1.5 text-sm flex-1" value={c.name} onChange={(e) => setCatName(idx, e.target.value)} maxLength={60} placeholder={`Category ${idx + 1}`} />
              {question.categories.length > 2 && <button type="button" onClick={() => removeCat(idx)} className="text-white/50 hover:text-white px-1">×</button>}
            </div>
          ))}
        </div>
        {question.categories.length < 5 && <button type="button" onClick={addCat} className="btn-ghost text-xs mt-1">+ Add category</button>}
      </div>
      <div>
        <label className="label">Items ({question.classifyItems.length}/12) — pick the correct category for each</label>
        <div className="space-y-1.5">
          {question.classifyItems.map((it, idx) => (
            <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-white/5">
              <input className="input py-1.5 text-sm flex-1" value={it.text} onChange={(e) => setItemText(idx, e.target.value)} maxLength={200} placeholder={`Item ${idx + 1}`} />
              <select className="input py-1.5 text-sm w-auto" value={it.categoryIdx} onChange={(e) => setItemCat(idx, e.target.value)}>
                {question.categories.map((c, cIdx) => (<option key={cIdx} value={cIdx}>{c.name || `Cat ${cIdx + 1}`}</option>))}
              </select>
              {question.classifyItems.length > 2 && <button type="button" onClick={() => removeItem(idx)} className="text-white/50 hover:text-white px-1">×</button>}
            </div>
          ))}
        </div>
        {question.classifyItems.length < 12 && <button type="button" onClick={addItem} className="btn-ghost text-xs mt-1">+ Add item</button>}
      </div>
    </div>
  );
}
