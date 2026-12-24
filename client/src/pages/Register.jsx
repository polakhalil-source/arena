import { Link, useLocation } from 'react-router-dom';
import { AuthForm } from '../components/AuthForm.jsx';
import { api } from '../lib/api.js';
import { say } from '../lib/i18n.js';
import { useAuthStore } from '../store/auth.js';

const FIELDS = [
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', required: true },
  { name: 'username', label: 'Username', autoComplete: 'username', pattern: '[a-zA-Z0-9_]{3,24}', rule: '3 to 24 English letters, numbers or underscores', hint: '3 to 24 English letters, numbers or underscores.', required: true },
  { name: 'displayName', label: 'Display name (optional)', autoComplete: 'nickname', autoCapitalize: 'words', dir: 'auto', maxLength: 40 },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', minLength: 8, hint: 'At least 8 characters.', required: true },
];

export function Register() {
  const { state } = useLocation();

  // App.jsx moves on to the next page as soon as there is a user.
  async function signUp({ displayName, ...values }) {
    // The server rejects an empty display name, so leave it out when it was not filled in.
    const name = displayName.trim();
    useAuthStore.getState().setAuth(await api.post('/auth/register', { ...values, ...(name ? { displayName: name } : {}) }));
  }

  return (
    <AuthForm title={say('Create your account')} subtitle={say('Free. Players do not need one, only you do.')} fields={FIELDS} submitLabel={say('Create account')} busyLabel={say('Creating account…')} onSubmit={signUp}
      footer={<>{say('Already have one?')} <Link to="/login" state={state} className="inline-block py-2 font-bold text-primary underline-offset-4 hover:underline">{say('Log in')}</Link></>} />
  );
}
