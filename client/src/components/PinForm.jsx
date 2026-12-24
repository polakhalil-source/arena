import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { cleanPin } from '../lib/digits.js';
import { say } from '../lib/i18n.js';

/** The field for a game PIN, wherever a game can be joined. */
export const PinInput = ({ onChange, className, ...props }) => (
  <input onChange={(e) => onChange(cleanPin(e.target.value))} placeholder={say('Game PIN')} inputMode="numeric" autoComplete="off" aria-label={say('Game PIN')}
    className={clsx('input h-14 min-w-0 text-center text-2xl font-extrabold tracking-widest placeholder:font-bold placeholder:tracking-normal', className)} {...props} />
);

export function PinForm({ className = '', button = 'btn-primary' }) {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();
  useEffect(() => { import('../pages/play/Join.jsx').catch(() => {}); }, []); // there by the time the PIN is typed
  function join(e) {
    e.preventDefault();
    if (pin) navigate(`/join?pin=${pin}`);
    else e.currentTarget.elements[0].focus(); // the PIN comes first
  }
  return (
    <form onSubmit={join} className={`flex gap-3 ${className}`}>
      <PinInput value={pin} onChange={setPin} />
      <button className={`${button} min-h-14 px-7 text-lg`}>{say('Join')}</button>
    </form>
  );
}
