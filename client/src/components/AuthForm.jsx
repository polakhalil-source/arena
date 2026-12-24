import { useState } from 'react';
import { Layout } from './Layout.jsx';
import { errorText } from '../lib/api.js';
import { relay, say } from '../lib/i18n.js';

/** The card shared by log in and sign up. `onSubmit` gets the field values and may throw. An address or a password runs from left to right in any language. */
export function AuthForm({ title, subtitle, fields, submitLabel, busyLabel, onSubmit, footer }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setError('');
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Layout stage>
      <div className="mx-auto w-full max-w-md px-4 py-6 sm:my-auto sm:py-12 low:py-4">
        <div className="card p-6 shadow-float sm:p-8 low:p-6">
          <h1 className="text-4xl font-black tracking-tight low:text-3xl">{title}</h1>
          <p className="hint mb-6 mt-2 low:mb-4">{subtitle}</p>
          <form onSubmit={submit} className="space-y-4">
            {fields.map(({ name, label, hint, rule, dir = 'ltr', ...input }) => (
              <div key={name}>
                <label className="label" htmlFor={name}>{say(label)}</label>
                <input id={name} name={name} className="input rtl:text-right" dir={dir} title={rule && say(rule)} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={hint && `${name}-hint`} {...input} />
                {hint && <p id={`${name}-hint`} className="hint mt-1">{say(hint)}</p>}
              </div>
            ))}
            {error && <div className="notice-error" role="alert">{relay(error)}</div>}
            <button disabled={busy} aria-busy={busy} className="btn-primary min-h-12 w-full text-lg">{busy ? busyLabel : submitLabel}</button>
          </form>
          <p className="hint mt-6 text-center">{footer}</p>
        </div>
      </div>
    </Layout>
  );
}
