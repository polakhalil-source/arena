// The part of the editor that differs per question type: where the right answers are entered.
import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, ChevronUp, Palette } from 'lucide-react';
import { Region, RegionImage, pointIn } from '../../components/RegionImage.jsx';
import { Select } from '../../components/Select.jsx';
import { Shape } from '../../components/Shape.jsx';
import { Toggle } from '../../components/Toggle.jsx';
import { say } from '../../lib/i18n.js';
import { lookOf } from '../../lib/questionTypes.js';
import { AddButton, RemoveButton, TextInput, moveItem, removeAt, replaceAt } from './fields.jsx';
import { categoryName } from './questionModel.js';

const Heading = ({ children, hint }) => (
  <div className="mb-3">
    <h3 className="text-lg font-extrabold">{children}</h3>
    {hint && <p className="hint mt-0.5">{hint}</p>}
  </div>
);
const Row = ({ children }) => <div className="flex items-center gap-2 rounded-xl bg-mist p-2">{children}</div>;
const Number_ = ({ children }) => <span className="w-6 shrink-0 text-center font-black">{children}</span>;

const ExactMatch = ({ question, onPatch }) => (
  <div className="mt-3 border-t border-line pt-2">
    <Toggle checked={question.caseSensitive} onChange={(caseSensitive) => onPatch({ caseSensitive })} title={say('Exact spelling only')} desc={say('Capital letters, hamzas and accents count.')} />
  </div>
);

function Choices({ question, onPatch }) {
  const { type, choices } = question;
  const many = type === 'multi';
  const poll = type === 'poll';
  const fixed = type === 'truefalse';
  const mark = (i) => onPatch({ choices: many ? replaceAt(choices, i, { correct: !choices[i].correct }) : choices.map((c, j) => ({ ...c, correct: i === j })) });
  return (
    <div>
      <Heading hint={poll ? say("It's a poll: there is no correct answer.") : many ? say('Tap the box beside every correct answer.') : say('Tap the circle beside the correct answer.')}>{say('Choices')}</Heading>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {choices.map((c, i) => {
          const look = lookOf(type, i);
          return (
            <div key={i} className={clsx('flex items-stretch overflow-hidden rounded-xl border bg-surface transition-shadow focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30', c.correct && !poll ? 'border-correct' : 'border-line-strong')}>
              <span className={`choice-${look} grid w-11 shrink-0 place-items-center text-white`}><Shape index={look} /></span>
              <input dir="auto" value={c.text} onChange={(e) => onPatch({ choices: replaceAt(choices, i, { text: e.target.value }) })} maxLength={200} placeholder={say('Choice {n}', { n: i + 1 })} aria-label={say('Choice {n}', { n: i + 1 })}
                className="min-h-14 w-full min-w-0 bg-transparent px-3 text-lg font-bold placeholder-ink-soft focus:outline-none" />
              {!fixed && choices.length > 2 && <RemoveButton label={say('Remove choice {n}', { n: i + 1 })} onClick={() => onPatch({ choices: removeAt(choices, i) })} />}
              {!poll && (
                <button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={c.correct} aria-label={say('Choice {n} is correct', { n: i + 1 })} onClick={() => mark(i)} className="grid w-12 shrink-0 place-items-center">
                  <span className={clsx('grid h-8 w-8 place-items-center border-2 transition-colors', many ? 'rounded-lg' : 'rounded-full', c.correct ? 'border-correct bg-correct text-white' : 'border-line-strong')}>{c.correct && <Check className="h-5 w-5" strokeWidth={4} aria-hidden />}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!fixed && choices.length < 6 && <AddButton onClick={() => onPatch({ choices: [...choices, { text: '', correct: false }] })}>{say('Add choice')}</AddButton>}
    </div>
  );
}

function AnswerList({ answers, onChange, max, name }) {
  return (
    <div className="space-y-2">
      {answers.map((a, i) => (
        <div key={i} className="flex items-center gap-1">
          <TextInput value={a} onChange={(text) => onChange(answers.map((x, j) => (i === j ? text : x)))} maxLength={200} placeholder={i === 0 ? say('Main answer') : say('Another accepted spelling')} aria-label={say('{name}, answer {n}', { name, n: i + 1 })} />
          {answers.length > 1 && <RemoveButton label={say('Remove {name}, answer {n}', { name, n: i + 1 })} onClick={() => onChange(removeAt(answers, i))} />}
        </div>
      ))}
      {answers.length < max && <AddButton onClick={() => onChange([...answers, ''])}>{say('Add accepted spelling')}</AddButton>}
    </div>
  );
}

const Typing = ({ question, onPatch }) => (
  <div>
    <Heading>{say('Accepted answers')}</Heading>
    <AnswerList answers={question.acceptedAnswers} max={20} name={say('Accepted')} onChange={(acceptedAnswers) => onPatch({ acceptedAnswers })} />
    <ExactMatch question={question} onPatch={onPatch} />
  </div>
);

const FillBlank = ({ question, onPatch }) => (
  <div>
    <Heading hint={question.blanks.length ? null : say('They appear here as soon as the sentence has a blank.')}>{say('Accepted answers per blank')}</Heading>
    <div className="space-y-3">
      {question.blanks.map((b, i) => (
        <div key={i} className="rounded-xl bg-mist p-3">
          <h4 className="mb-2 font-bold">{say('Blank {n}', { n: i + 1 })}</h4>
          <AnswerList answers={b.acceptedAnswers} max={10} name={say('Blank {n}', { n: i + 1 })} onChange={(acceptedAnswers) => onPatch({ blanks: replaceAt(question.blanks, i, { acceptedAnswers }) })} />
        </div>
      ))}
    </div>
    <ExactMatch question={question} onPatch={onPatch} />
  </div>
);

function Ordering({ question: { items }, onPatch }) {
  const set = (i, change) => onPatch({ items: replaceAt(items, i, change) });
  const move = (from, to) => onPatch({ items: moveItem(items, from, to) });
  return (
    <div>
      <Heading hint={say('Write them in the correct order; players see them shuffled. A subtitle, such as a date, is shown with the results.')}>{say('Items')}</Heading>
      <div className="space-y-2">
        {items.map((it, i) => (
          <Row key={i}>
            <Number_>{i + 1}</Number_>
            <div className="min-w-0 flex-1 space-y-2">
              <TextInput value={it.text} onChange={(text) => set(i, { text })} maxLength={200} placeholder={say('Item {n}', { n: i + 1 })} aria-label={say('Item {n}', { n: i + 1 })} />
              <TextInput value={it.subtitle} onChange={(subtitle) => set(i, { subtitle })} maxLength={100} placeholder={say('Subtitle (optional)')} aria-label={say('Subtitle of item {n}', { n: i + 1 })} />
            </div>
            <div className="flex flex-col">
              <button type="button" className="btn-icon" aria-label={say('Move item {n} up', { n: i + 1 })} disabled={i === 0} onClick={() => move(i, i - 1)}><ChevronUp aria-hidden /></button>
              <button type="button" className="btn-icon" aria-label={say('Move item {n} down', { n: i + 1 })} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ChevronDown aria-hidden /></button>
            </div>
            {items.length > 2 && <RemoveButton label={say('Remove item {n}', { n: i + 1 })} onClick={() => onPatch({ items: removeAt(items, i) })} />}
          </Row>
        ))}
      </div>
      {items.length < 8 && <AddButton onClick={() => onPatch({ items: [...items, { text: '', subtitle: '' }] })}>{say('Add item')}</AddButton>}
    </div>
  );
}

const Match = ({ question: { pairs }, onPatch }) => (
  <div>
    <Heading hint={say('Players see both sides shuffled separately.')}>{say('Pairs')}</Heading>
    <div className="space-y-2">
      {pairs.map((p, i) => (
        <Row key={i}>
          <Number_>{i + 1}</Number_>
          <div className="grid grid-cols-1 min-w-0 flex-1 gap-2 sm:grid-cols-2">
            <TextInput value={p.left} onChange={(left) => onPatch({ pairs: replaceAt(pairs, i, { left }) })} maxLength={200} placeholder={say('Left side')} aria-label={say('Pair {n}, left side', { n: i + 1 })} />
            <TextInput value={p.right} onChange={(right) => onPatch({ pairs: replaceAt(pairs, i, { right }) })} maxLength={200} placeholder={say('Right side')} aria-label={say('Pair {n}, right side', { n: i + 1 })} />
          </div>
          {pairs.length > 2 && <RemoveButton label={say('Remove pair {n}', { n: i + 1 })} onClick={() => onPatch({ pairs: removeAt(pairs, i) })} />}
        </Row>
      ))}
    </div>
    {pairs.length < 6 && <AddButton onClick={() => onPatch({ pairs: [...pairs, { left: '', right: '' }] })}>{say('Add pair')}</AddButton>}
  </div>
);

const boxBetween = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

function Hotspots({ question: { imageUrl, hotspots }, onPatch }) {
  const ref = useRef(null);
  const [box, setBox] = useState(null); // the one being drawn: { from, to }
  if (!imageUrl) return <Heading hint={say('Paste an image URL below first, then draw boxes over the correct places.')}>{say('Correct regions')}</Heading>;

  // A box is drawn by dragging, or corner by corner: with two taps, or with Enter.
  const at = (e) => pointIn(ref.current, e);
  function start(point) {
    if (hotspots.length < 6) setBox({ from: box?.from || point, to: point });
  }
  function finish(to) {
    if (!box) return;
    const region = boxBetween(box.from, to);
    if (region.w < 3 || region.h < 3) return; // only the first corner so far
    setBox(null);
    onPatch({ hotspots: [...hotspots, { label: '', ...region }] });
  }
  return (
    <div>
      <Heading hint={say('Draw a box around each correct place: drag over the image, or tap two opposite corners.')}>{say('Correct regions')} ({hotspots.length}/6)</Heading>
      <RegionImage ref={ref} src={imageUrl} maxHeight="60vh" className="cursor-crosshair touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start(at(e)); }} onPointerMove={(e) => { if (box) setBox({ ...box, to: at(e) }); }}
        onPointerUp={(e) => finish(at(e))} onPointerCancel={() => setBox(null)}
        onMark={(point) => (box ? finish(point) : start(point))} aria-label={say('The image. The arrow keys move the aim, Enter sets a corner of a box.')}>
        {hotspots.map((h, i) => <Region key={i} region={h} label={i + 1} />)}
        {box && <Region region={boxBetween(box.from, box.to)} className="border-dashed border-primary bg-primary/20" />}
      </RegionImage>
      <div className="mt-3 space-y-2">
        {hotspots.map((h, i) => (
          <Row key={i}>
            <Number_>{i + 1}</Number_>
            <TextInput value={h.label} onChange={(label) => onPatch({ hotspots: replaceAt(hotspots, i, { label }) })} maxLength={100} placeholder={say('Label (optional)')} aria-label={say('Label of region {n}', { n: i + 1 })} />
            <RemoveButton label={say('Remove region {n}', { n: i + 1 })} onClick={() => onPatch({ hotspots: removeAt(hotspots, i) })} />
          </Row>
        ))}
      </div>
    </div>
  );
}

function Classify({ question: { categories, classifyItems: items }, onPatch }) {
  const removeCategory = (i) => onPatch({
    categories: removeAt(categories, i),
    classifyItems: items.filter((it) => it.categoryIdx !== i).map((it) => ({ ...it, categoryIdx: it.categoryIdx > i ? it.categoryIdx - 1 : it.categoryIdx })),
  });
  return (
    <div className="space-y-6">
      <div>
        <Heading>{say('Categories')} ({categories.length}/5)</Heading>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {categories.map((c, i) => (
            <Row key={i}>
              <TextInput value={c.name} onChange={(name) => onPatch({ categories: replaceAt(categories, i, { name }) })} maxLength={60} placeholder={say('Category {n}', { n: i + 1 })} aria-label={say('Category {n}', { n: i + 1 })} />
              {categories.length > 2 && <RemoveButton label={say('Remove category {n} and its items', { n: i + 1 })} onClick={() => removeCategory(i)} />}
            </Row>
          ))}
        </div>
        {categories.length < 5 && <AddButton onClick={() => onPatch({ categories: [...categories, { name: categoryName(categories.length) }] })}>{say('Add category')}</AddButton>}
      </div>
      <div>
        <Heading hint={say('Choose the correct category for each item.')}>{say('Items')} ({items.length}/12)</Heading>
        <div className="space-y-2">
          {items.map((it, i) => (
            <Row key={i}>
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <TextInput value={it.text} onChange={(text) => onPatch({ classifyItems: replaceAt(items, i, { text }) })} maxLength={200} placeholder={say('Item {n}', { n: i + 1 })} aria-label={say('Item {n}', { n: i + 1 })} />
                <Select value={it.categoryIdx} onChange={(categoryIdx) => onPatch({ classifyItems: replaceAt(items, i, { categoryIdx }) })} aria-label={say('Category of item {n}', { n: i + 1 })}
                  options={categories.map((c, j) => [j, c.name || say('Category {n}', { n: j + 1 })])} />
              </div>
              {items.length > 2 && <RemoveButton label={say('Remove item {n}', { n: i + 1 })} onClick={() => onPatch({ classifyItems: removeAt(items, i) })} />}
            </Row>
          ))}
        </div>
        {items.length < 12 && <AddButton onClick={() => onPatch({ classifyItems: [...items, { text: '', categoryIdx: 0 }] })}>{say('Add item')}</AddButton>}
      </div>
    </div>
  );
}

const Drawing = () => (
  <div className="flex gap-3 rounded-xl bg-mist p-4">
    <Palette className="h-6 w-6 shrink-0" aria-hidden />
    <p>{say('No correct answer needed. Every player who submits a drawing gets the points, and all drawings are shown on your screen with the results.')}</p>
  </div>
);

export const ANSWER_EDITORS = {
  mcq: Choices, truefalse: Choices, multi: Choices, poll: Choices, typing: Typing, fillblank: FillBlank,
  ordering: Ordering, match: Match, hotspot: Hotspots, classify: Classify, draw: Drawing,
};
