import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth.js';

export function ProtectedRoute({ children }) {
  const { user, signedOut } = useAuthStore();
  const location = useLocation();
  if (user) return children;
  // Whoever logs in next after a log out starts at the beginning, not on the last person's page.
  if (signedOut) return <Navigate to="/" replace />;
  return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
}
