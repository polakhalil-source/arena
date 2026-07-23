import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Landing } from './pages/Landing.jsx';
import { Login } from './pages/Login.jsx';
import { Register } from './pages/Register.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { QuizList } from './pages/quiz/QuizList.jsx';
import { QuizEditor } from './pages/quiz/QuizEditor.jsx';
import { HostStart } from './pages/host/HostStart.jsx';
import { HostRoom } from './pages/host/HostRoom.jsx';
import { Join } from './pages/play/Join.jsx';
import { PlayRoom } from './pages/play/PlayRoom.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { useAuthStore } from './store/auth.js';
import { api } from './lib/api.js';

export default function App() {
  const { user, accessToken, setUser, clear } = useAuthStore();

  // Refresh /me on boot if we have a token but no user (e.g. updated XP)
  useEffect(() => {
    if (!accessToken) return;
    api
      .get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch(() => clear());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Routes>
      <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <Landing />} />
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <Register />} />

      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/quizzes" element={<ProtectedRoute><QuizList /></ProtectedRoute>} />
      <Route path="/quizzes/new" element={<ProtectedRoute><QuizEditor /></ProtectedRoute>} />
      <Route path="/quizzes/:id/edit" element={<ProtectedRoute><QuizEditor /></ProtectedRoute>} />

      <Route path="/host/:quizId" element={<ProtectedRoute><HostStart /></ProtectedRoute>} />
      <Route path="/host/room/:pin" element={<ProtectedRoute><HostRoom /></ProtectedRoute>} />

      {/* Players can be anonymous */}
      <Route path="/join" element={<Join />} />
      <Route path="/play/:pin" element={<PlayRoom />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
