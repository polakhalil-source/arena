import { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss.js';

const TYPING_PAUSE_MS = 700;

/**
 * One choice out of a list, in the app's own look. `options` is [[value, text], ...].
 * Works like the browser's own: arrows, Home, End, typing the first letters, Enter, Escape.
 */
export function Select({ id, value, options, onChange, className, ...aria }) {
  const list = useId();
  const [active, setActive] = useState(-1); // the highlighted option while the list is open, -1 while it is closed
  const typed = useRef({ text: '', at: 0 });
  const root = useRef(null);
  const box = useRef(null);
  const open = active >= 0;
  useDismiss(root, open, () => setActive(-1));
  const chosen = Math.max(0, options.findIndex(([key]) => key === value));
  useEffect(() => { box.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active]);

  function choose(i) {
    setActive(-1);
    if (i !== chosen) onChange(options[i][0]);
  }

  /** The next option that starts with what was typed; the same letter again goes on to the one after. */
  function find(letter) {
    const now = Date.now();
    const text = now - typed.current.at > TYPING_PAUSE_MS ? letter : typed.current.text + letter;
    typed.current = { text, at: now };
    const from = open ? active : chosen;
    const order = options.map((_, i) => (from + i + (text.length === 1 ? 1 : 0)) % options.length);
    return order.find((i) => options[i][1].toLowerCase().startsWith(text.toLowerCase())) ?? from;
  }

  function onKeyDown(e) {
    const last = options.length - 1;
    const to = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }[e.key];
    if (to !== undefined) setActive(open || ['Home', 'End'].includes(e.key) ? to : chosen);
    else if ((e.key === 'Enter' || e.key === ' ') && open) choose(active);
    else if (e.key === 'Tab' && open) { choose(active); return; } // keeps the choice and goes on to the next field
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey) setActive(find(e.key));
    else return;
    e.preventDefault();
  }

  return (
    <div ref={root} className={clsx('relative', className)}>
      <button type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={list} aria-activedescendant={open ? `${list}-${active}` : undefined} {...aria}
        onClick={() => setActive(open ? -1 : chosen)} onKeyDown={onKeyDown} onBlur={() => setActive(-1)} className="input flex items-center gap-2 text-start">
        <span dir="auto" className="min-w-0 flex-1 truncate">{options[chosen]?.[1]}</span>
        <ChevronDown className={clsx('h-5 w-5 shrink-0 text-ink-soft transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul ref={box} id={list} role="listbox" tabIndex={-1} className="anim-fade card absolute inset-x-0 top-full z-30 mt-1 max-h-72 min-w-44 overflow-y-auto p-1 shadow-float"
          onPointerDown={(e) => e.preventDefault() /* keeps the focus on the button */}>
          {options.map(([key, text], i) => (
            <li key={key} id={`${list}-${i}`} role="option" aria-selected={i === chosen} onClick={() => choose(i)} onPointerEnter={() => setActive(i)}
              className={clsx('flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2', i === active && 'bg-primary-soft', i === chosen && 'font-bold')}>
              <span dir="auto" className="min-w-0 flex-1 break-words">{text}</span>
              {i === chosen && <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
