import { Link, useLocation } from 'react-router-dom';
import { AuthForm } from '../components/AuthForm.jsx';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/auth.js';

const FIELDS = [
  { name: 'emailOrUsername', label: 'Email or username', autoComplete: 'username', autoFocus: true, required: true },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password', required: true },
];

export function Login() {
  const { state } = useLocation();

  // App.jsx moves on to the next page as soon as there is a user.
  async function logIn(values) {
    useAuthStore.getState().setAuth(await api.post('/auth/login', { ...values, emailOrUsername: values.emailOrUsername.trim() }));
  }

  return (
    <AuthForm title="Welcome back" subtitle="Log in to make quizzes and host games." fields={FIELDS} submitLabel="Log in" busyLabel="Logging in…" onSubmit={logIn}
      footer={<>New here? <Link to="/register" state={state} className="inline-block py-2 font-bold text-primary underline-offset-4 hover:underline">Create an account</Link></>} />
  );
}
