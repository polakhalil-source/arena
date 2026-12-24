import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { Overlays } from './components/Overlays.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { Loading, PageLoading } from './components/Status.jsx';
import { refreshUser } from './lib/api.js';
import { say, useLanguage } from './lib/i18n.js';
import { page } from './lib/pages.js';
import { useAuthStore } from './store/auth.js';
import { closeDialog } from './store/ui.js';

const Landing = page(() => import('./pages/Landing.jsx'), 'Landing');
const Login = page(() => import('./pages/Login.jsx'), 'Login');
const Register = page(() => import('./pages/Register.jsx'), 'Register');
const Dashboard = page(() => import('./pages/Dashboard.jsx'), 'Dashboard');
const QuizList = page(() => import('./pages/quiz/QuizList.jsx'), 'QuizList');
const QuizEditor = page(() => import('./pages/quiz/QuizEditor.jsx'), 'QuizEditor');
const HostStart = page(() => import('./pages/host/HostStart.jsx'), 'HostStart');
const HostRoom = page(() => import('./pages/host/HostRoom.jsx'), 'HostRoom');
const Join = page(() => import('./pages/play/Join.jsx'), 'Join');
const PlayRoom = page(() => import('./pages/play/PlayRoom.jsx'), 'PlayRoom');

// What the browser's tab says, by the start of the address. The first that fits counts.
const START_TITLE = document.title;
const TITLES = Object.entries({
  '/login': 'Log in', '/register': 'Create an account', '/dashboard': 'Home', '/quizzes/new': 'New quiz', '/quizzes/': 'Edit quiz', '/quizzes': 'My quizzes',
  '/host/room/': 'Hosting', '/host/': 'Host setup', '/join': 'Join a game', '/play/': 'Playing',
});

const guarded = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

export default function App() {
  const user = useAuthStore((s) => s.user);
  const { pathname, state } = useLocation();
  const language = useLanguage((s) => s.language); // a new one draws the whole app anew: nothing below listens for it

  // Checks the login on the way in: api.js signs the user out when the server says it is over. The dashboard asks by itself.
  useEffect(() => { if (useAuthStore.getState().accessToken && pathname !== '/dashboard') refreshUser(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    closeDialog(null); // a question about the page that was just left
  }, [pathname]);

  useEffect(() => {
    const [, title] = TITLES.find(([start]) => pathname.startsWith(start)) || [];
    document.title = title ? `${say(title)} · Arena` : say(START_TITLE);
  }, [pathname, language]);

  // Signing in goes back to the page that asked for it, such as a game that is being hosted.
  const guest = (element) => (user ? <Navigate to={state?.from || '/dashboard'} replace /> : element);
  return (
    <>
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={guest(<Landing />)} />
            <Route path="/login" element={guest(<Login />)} />
            <Route path="/register" element={guest(<Register />)} />

            <Route path="/dashboard" element={guarded(<Dashboard />)} />
            <Route path="/quizzes" element={guarded(<QuizList />)} />
            <Route path="/quizzes/new" element={guarded(<QuizEditor />)} />
            <Route path="/quizzes/:id/edit" element={guarded(<QuizEditor />)} />

            <Route path="/host/:quizId" element={guarded(<HostStart />)} />
            <Route path="/host/room/:pin" element={guarded(<HostRoom />)} />

            {/* Players can be anonymous */}
            <Route path="/join" element={<Join />} />
            <Route path="/play/:pin" element={<PlayRoom />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <PageLoading />
      <Overlays />
    </>
  );
}
