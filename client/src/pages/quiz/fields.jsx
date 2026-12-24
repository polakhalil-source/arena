import { useEffect, useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Select } from '../../components/Select.jsx';
import { latinDigits } from '../../lib/digits.js';
import { say } from '../../lib/i18n.js';
import { whole } from '../../lib/words.js';

export function Field({ label, hint, children }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {children(id, hintId)}
      {hint && <p id={hintId} className="hint mt-1">{hint}</p>}
    </div>
  );
}

/** Text the players will read: any language, laid out in its own direction. */
export const TextInput = ({ onChange, className = '', ...props }) => (
  <input dir="auto" className={`input ${className}`} onChange={(e) => onChange(e.target.value)} {...props} />
);

export const UrlField = ({ label, value, onChange, placeholder }) => (
  <Field label={label}>
    {(id) => <input id={id} type="url" inputMode="url" dir="ltr" autoComplete="off" className="input rtl:text-right" value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder={placeholder} maxLength={500} />}
  </Field>
);

/** A number that may be out of range while it is being typed, and is corrected on leaving the field. */
export function NumberField({ label, hint = '', value, onChange, min, max }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  function type(raw) {
    const digits = latinDigits(raw).replace(/\D/g, '').slice(0, String(max).length);
    setText(digits);
    const n = Number(digits);
    if (digits && n >= min && n <= max) onChange(n);
  }
  function settle() {
    const n = text ? Math.max(min, Math.min(max, Number(text))) : value;
    setText(String(n));
    if (n !== value) onChange(n);
  }
  return (
    <Field label={label} hint={`${say('{min} to {max}.', { min: whole(min), max: whole(max) })} ${hint}`.trim()}>
      {(id, hintId) => <input id={id} aria-describedby={hintId} inputMode="numeric" autoComplete="off" className="input" value={text} onChange={(e) => type(e.target.value)} onBlur={settle} />}
    </Field>
  );
}

export const SelectField = ({ label, value, onChange, options }) => (
  <Field label={label}>
    {(id) => <Select id={id} value={value} onChange={onChange} options={options} />}
  </Field>
);

export const RemoveButton = ({ label, onClick }) => <button type="button" onClick={onClick} className="btn-icon self-center" aria-label={label}><X className="h-5 w-5" aria-hidden /></button>;
export const AddButton = ({ children, onClick }) => <button type="button" onClick={onClick} className="btn-ghost -ms-3 px-3 text-primary"><Plus className="h-5 w-5" aria-hidden />{children}</button>;

export const replaceAt = (list, index, change) => list.map((item, i) => (i === index ? { ...item, ...change } : item));
export const removeAt = (list, index) => list.filter((_, i) => i !== index);
export function moveItem(list, from, to) {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
