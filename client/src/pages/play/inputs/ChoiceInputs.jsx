import { useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Shape } from '../../../components/Shape.jsx';
import { dirOf } from '../../../lib/direction.js';
import { say } from '../../../lib/i18n.js';
import { lookOf } from '../../../lib/questionTypes.js';
import { Dock, Hint, SubmitButton, useDraft } from './Dock.jsx';

// What fits half the width of a small phone without breaking a word in two.
const fitsHalf = (text) => text.length <= 24 && text.split(/\s+/).every((word) => word.length <= 9);

/**
 * The answers fill whatever the question leaves of the screen: big targets for a thumb in a hurry.
 * Two columns for short answers, one for long ones, so nothing has to be cut or squeezed.
 */
function ChoiceGrid({ question, render }) {
  const long = !question.choices.every((c) => fitsHalf(c.text));
  const size = question.choices.every((c) => c.text.length <= 8) ? 'text-3xl' : 'text-xl sm:text-2xl';
  return (
    <div dir={dirOf(question)} className={clsx('grid grow gap-3 short:gap-2', long ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2')}>
      {question.choices.map((c, i) => {
        const look = lookOf(question.type, i);
        return render(c, {
          className: clsx(`choice-${look} tile relative transition active:scale-[0.97] active:shadow-pressed`, long ? 'flex min-h-14 items-center gap-3 px-4 pb-3 pt-2 text-start' : 'grid min-h-28 place-items-center px-2 pb-3 pt-10 text-center flat:min-h-16 flat:pt-2'),
          shape: <Shape index={look} className={long ? 'h-7 w-7' : 'absolute start-3 top-3 h-6 w-6'} />,
          text: <span dir="auto" className={clsx('min-w-0 max-w-full break-words', long ? 'flex-1' : size)}>{c.text}</span>,
          long,
        });
      })}
    </div>
  );
}

/** One tap answers: multiple choice, true/false and polls. */
export function SingleChoice({ question, hiddenChoiceIds = [], onSubmit }) {
  return (
    <>
      {question.type === 'poll' && <Hint>{say('No wrong answers. Just pick yours!')}</Hint>}
      <ChoiceGrid question={question} render={(c, { className, shape, text }) => {
        const hidden = hiddenChoiceIds.includes(c.id);
        return (
          <button key={c.id} type="button" disabled={hidden} onClick={() => onSubmit({ choiceId: c.id })} className={clsx(className, hidden && 'opacity-25 grayscale')}>
            {shape}{text}
          </button>
        );
      }} />
      <Dock />
    </>
  );
}

export function MultiChoice({ question, onSubmit, draft }) {
  const [picked, setPicked] = useState([]);
  const response = picked.length ? { choiceIds: picked } : null;
  useDraft(draft, () => response);
  const toggle = (id) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  return (
    <>
      <Hint>{say('Pick all that apply, then submit.')}</Hint>
      <ChoiceGrid question={question} render={(c, { className, shape, text, long }) => {
        const on = picked.includes(c.id);
        return (
          <button key={c.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.id)} className={clsx(className, on && 'ring-4 ring-white')}>
            {shape}{text}
            <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 border-current', !long && 'absolute end-3 top-3', on && 'paper bg-white')} aria-hidden>{on && <Check className="h-5 w-5" strokeWidth={4} />}</span>
          </button>
        );
      }} />
      <Dock><SubmitButton disabled={!response} onClick={() => onSubmit(response)}>{say('Submit')}{picked.length > 0 && ` (${picked.length})`}</SubmitButton></Dock>
    </>
  );
}
