import { Fragment, useId, useRef, useState } from 'react';
import { say } from '../../../lib/i18n.js';
import { Dock, Hint, SubmitButton, useDraft } from './Dock.jsx';

const KEYBOARD = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false, enterKeyHint: 'send', dir: 'auto' };

export function TypingInput({ question, onSubmit, draft }) {
  const [text, setText] = useState('');
  const form = useId();
  const response = text.trim() ? { text: text.trim() } : null;
  useDraft(draft, () => response);
  return (
    <>
      <form id={form} onSubmit={(e) => { e.preventDefault(); if (response) onSubmit(response); }} className="space-y-2">
        <input {...KEYBOARD} autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={200}
          className="input h-16 text-center text-2xl font-extrabold" placeholder={say('Your answer…')} aria-label={say('Your answer')} />
        {question.caseSensitive && <Hint>{say('Spelling and capital letters must match exactly.')}</Hint>}
      </form>
      <Dock><SubmitButton type="submit" form={form} disabled={!response} /></Dock>
    </>
  );
}

export function FillBlankInput({ question, onSubmit, draft }) {
  const segments = question.prompt.split(/_{3,}/g);
  const [values, setValues] = useState(() => Array(segments.length - 1).fill(''));
  const fields = useRef([]);
  const filled = values.filter((v) => v.trim()).length;
  const response = filled ? { blanks: values.map((v) => v.trim()) } : null;
  useDraft(draft, () => response);
  const setValue = (i, v) => setValues((list) => list.map((x, j) => (j === i ? v : x)));

  /** The keyboard's enter key goes on to the next blank, and sends the answer from the last one. */
  function onKeyDown(e, i) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const next = fields.current[i + 1];
    if (next) next.focus();
    else if (filled === values.length) onSubmit(response);
  }

  return (
    <>
      <form onSubmit={(e) => e.preventDefault()}>
        <p dir="auto" className="card p-5 text-xl font-bold leading-[3.25rem] sm:text-2xl sm:leading-[3.5rem]">
          {segments.map((segment, i) => (
            <Fragment key={i}>
              {segment}
              {i < values.length && (
                <input {...KEYBOARD} ref={(node) => { fields.current[i] = node; }} enterKeyHint={i < values.length - 1 ? 'next' : 'send'} autoFocus={i === 0} value={values[i]} maxLength={100}
                  onChange={(e) => setValue(i, e.target.value)} onKeyDown={(e) => onKeyDown(e, i)} aria-label={say('Blank {n}', { n: i + 1 })} placeholder="…"
                  className="mx-1 inline-block h-11 max-w-full rounded-lg border-2 border-line-strong bg-primary-soft px-2 text-center font-extrabold placeholder-ink-soft focus:border-primary focus:bg-surface focus:outline-none"
                  style={{ width: `${Math.max(6, values[i].length + 2)}ch` }} />
              )}
            </Fragment>
          ))}
        </p>
      </form>
      {question.caseSensitive && <Hint>{say('Spelling and capital letters must match exactly.')}</Hint>}
      <Dock><SubmitButton disabled={!response} onClick={() => onSubmit(response)}>{say('Submit')}{values.length > 1 && ` (${filled}/${values.length})`}</SubmitButton></Dock>
    </>
  );
}
