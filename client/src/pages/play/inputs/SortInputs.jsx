import { useState } from 'react';
import clsx from 'clsx';
import { CheckCheck } from 'lucide-react';
import { Shape } from '../../../components/Shape.jsx';
import { dirOf } from '../../../lib/direction.js';
import { say } from '../../../lib/i18n.js';
import { Dock, Hint, SubmitButton, useDraft } from './Dock.jsx';

// Their text is that of a surface, but they stand on the stage: so does their focus ring.
const ON_STAGE = 'on-surface [--focus:theme(colors.white)]';
const ROW = 'min-h-14 w-full rounded-xl bg-raised px-3 py-2.5 text-start text-lg font-bold leading-snug shadow-edge transition active:shadow-pressed';

/** Tap the items one after another in the right order. Tapping a numbered one takes it back out. */
export function OrderingInput({ question, onSubmit, draft }) {
  const [order, setOrder] = useState([]);
  const toggle = (id) => setOrder((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const rest = question.items.map((it) => it.id).filter((id) => !order.includes(id));
  const response = order.length ? { order: [...order, ...rest] } : null;
  useDraft(draft, () => response);
  return (
    <>
      <Hint>{say('Tap the items in the right order: first, second, third…')}</Hint>
      <div dir={dirOf(question)} className="space-y-2">
        {question.items.map((it) => {
          const place = order.indexOf(it.id) + 1;
          return (
            <button key={it.id} type="button" onClick={() => toggle(it.id)} aria-pressed={place > 0} className={clsx(ON_STAGE, ROW, 'flex items-center gap-3', place > 0 && 'paper !bg-gold')}>
              <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-full font-black', place ? 'bg-ink text-white' : 'border-2 border-dashed border-line-strong')}>{place || ''}</span>
              <span dir="auto" className="min-w-0 flex-1 break-words">{it.text}</span>
            </button>
          );
        })}
      </div>
      <Dock>
        <SubmitButton disabled={!response} onClick={() => onSubmit(response)}>
          {say('Submit')}{rest.length > 0 && order.length > 0 && ` (${order.length}/${question.items.length})`}
        </SubmitButton>
      </Dock>
    </>
  );
}

/** Tap one on each side, in either order, to connect them. Tapping a connected one releases it. */
export function MatchInput({ question, onSubmit, draft }) {
  const [pairs, setPairs] = useState([]); // [[leftId, rightId], ...]
  const [held, setHeld] = useState(null); // { side, id }
  const SIDES = [question.lefts, question.rights];
  const response = pairs.length ? { matches: pairs.map(([leftPairId, rightPairId]) => ({ leftPairId, rightPairId })) } : null;
  useDraft(draft, () => response);

  function tap(side, id) {
    if (pairs.some((p) => p[side] === id)) {
      setPairs(pairs.filter((p) => p[side] !== id));
      setHeld({ side, id });
    } else if (held && held.side !== side) {
      setPairs([...pairs, side === 1 ? [held.id, id] : [id, held.id]]);
      setHeld(null);
    } else {
      setHeld(held?.id === id && held.side === side ? null : { side, id });
    }
  }

  return (
    <>
      <Hint>{say('Tap an item, then the one it belongs to.')}</Hint>
      <div dir={dirOf(question)} className="grid grid-cols-2 gap-3">
        {SIDES.map((items, side) => (
          <div key={side} className="flex flex-col gap-2">
            {items.map((it) => {
              const pair = pairs.find((p) => p[side] === it.id);
              const look = pair ? question.lefts.findIndex((l) => l.id === pair[0]) : -1; // both ends of a pair look the same
              const isHeld = held?.side === side && held.id === it.id;
              return (
                <button key={it.id} type="button" onClick={() => tap(side, it.id)} aria-pressed={isHeld || Boolean(pair)}
                  className={pair ? `choice-${look} tile flex min-h-14 w-full grow items-center gap-2 px-3 py-2.5 text-start transition active:shadow-pressed` : clsx(ON_STAGE, ROW, 'grow !text-base', isHeld && 'ring-4 ring-gold')}>
                  {pair && <Shape index={look} className="h-5 w-5" />}
                  <span dir="auto" className="block min-w-0 flex-1 break-words">{it.text}</span>
                  {pair && <span className="sr-only">{say('goes with {other}', { other: SIDES[1 - side].find((other) => other.id === pair[1 - side]).text })}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <Dock>
        <SubmitButton disabled={!response} onClick={() => onSubmit(response)}>
          {say('Submit')} ({pairs.length}/{question.lefts.length})
        </SubmitButton>
      </Dock>
    </>
  );
}

/**
 * One item at a time is up; tapping a category files it and brings up the next one. The card is as
 * tall as the longest item and everything that grows or shrinks is below the category buttons, so
 * they stay where they are however fast somebody taps.
 */
export function ClassifyInput({ question, onSubmit, draft }) {
  const { classifyItems: items, categories } = question;
  const [placed, setPlaced] = useState({}); // itemId -> categoryId
  const [chosen, setChosen] = useState(items[0].id);
  const waiting = items.filter((it) => !placed[it.id]);
  const current = waiting.find((it) => it.id === chosen) || waiting[0];
  const later = waiting.filter((it) => it !== current);
  const sorted = Object.entries(placed).map(([itemId, categoryId]) => ({ itemId, categoryId }));
  const response = sorted.length ? { classifications: sorted } : null;
  useDraft(draft, () => response);

  function takeBack(id) {
    const { [id]: _, ...rest } = placed;
    setPlaced(rest);
    setChosen(id);
  }

  return (
    <>
      <Hint>{current ? say('Where does this belong?') : say('All sorted. Tap one to move it.')}</Hint>
      <div className="card grid items-center px-4 py-4" aria-live="polite">
        {items.map((it) => (
          <p key={it.id} dir="auto" aria-current={it === current || undefined}
            className={clsx('min-w-0 break-words text-center text-2xl font-extrabold leading-snug [grid-area:1/1]', it === current ? 'anim-pop' : 'invisible')}>
            {it.text}
          </p>
        ))}
        {!current && <CheckCheck className="anim-pop mx-auto h-8 w-8 text-correct [grid-area:1/1]" aria-hidden />}
      </div>
      <div dir={dirOf(question)} className="grid grid-cols-2 gap-3">
        {categories.map((c, i) => (
          <button key={c.id} type="button" onClick={() => setPlaced({ ...placed, [current.id]: c.id })} disabled={!current}
            className={`choice-${i} tile flex min-h-16 min-w-0 items-center gap-2 px-3 py-2.5 text-start transition active:scale-[0.97] active:shadow-pressed disabled:opacity-60`}>
            <Shape index={i} className="h-5 w-5" /><span dir="auto" className="min-w-0 flex-1 break-words text-center">{c.name}</span>
          </button>
        ))}
      </div>
      {sorted.length > 0 && (
        <div dir={dirOf(question)} className="flex flex-wrap gap-2">
          {categories.flatMap((c, i) => items.filter((it) => placed[it.id] === c.id).map((it) => (
            <button key={it.id} type="button" onClick={() => takeBack(it.id)} aria-label={say('Move {item} out of {category}', { item: it.text, category: c.name })}
              className={`${ON_STAGE} anim-pop flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-raised py-1.5 pe-3 ps-1.5 text-start font-bold`}>
              <span className={`choice-${i} grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white`}><Shape index={i} className="h-4 w-4" /></span>
              <span dir="auto" className="min-w-0 break-words">{it.text}</span>
            </button>
          )))}
        </div>
      )}
      {later.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{say('Still to come:')}</span>
          {later.map((it) => (
            <button key={it.id} type="button" onClick={() => setChosen(it.id)} dir="auto" className="min-h-11 max-w-full break-words rounded-xl bg-white/15 px-3 py-1.5 text-start font-semibold transition-colors hover:bg-white/25">{it.text}</button>
          ))}
        </div>
      )}
      <Dock>
        <SubmitButton disabled={!response} onClick={() => onSubmit(response)}>
          {say('Submit')} ({sorted.length}/{items.length})
        </SubmitButton>
      </Dock>
    </>
  );
}
