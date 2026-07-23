import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.js';
import { Avatar } from './Avatar.jsx';
import { api } from '../lib/api.js';

export function Layout({ children, hideNav = false }) {
  const { user, refreshToken, clear } = useAuthStore();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      /* ignore */
    }
    clear();
    navigate('/');
  }

  return (
    <div className="min-h-screen flex flex-col">
      {!hideNav && (
        <header className="border-b border-white/5 bg-ink-900/60 backdrop-blur-md sticky top-0 z-40">
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-2 font-extrabold text-xl">
              <span className="w-8 h-8 rounded-lg bg-brand-500 grid place-items-center shadow-lg shadow-brand-500/40">A</span>
              <span>Arena</span>
            </Link>
            {user ? (
              <nav className="flex items-center gap-2">
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-lg text-sm font-medium ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`
                  }
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/quizzes"
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-lg text-sm font-medium ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`
                  }
                >
                  Quizzes
                </NavLink>
                <NavLink
                  to="/join"
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-lg text-sm font-medium ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`
                  }
                >
                  Join Game
                </NavLink>
                <div className="ml-3 flex items-center gap-3 pl-3 border-l border-white/10">
                  <div className="text-right hidden sm:block">
                    <div className="text-sm font-semibold">{user.displayName || user.username}</div>
                    <div className="text-xs text-white/50">Lv {user.level} · {user.xp} XP</div>
                  </div>
                  <Avatar seed={user.avatarSeed} size={36} />
                  <button onClick={handleLogout} className="text-sm text-white/60 hover:text-white">
                    Sign out
                  </button>
                </div>
              </nav>
            ) : (
              <nav className="flex items-center gap-3">
                <Link to="/login" className="text-sm text-white/70 hover:text-white">
                  Log in
                </Link>
                <Link to="/register" className="btn-primary text-sm">
                  Sign up
                </Link>
              </nav>
            )}
          </div>
        </header>
      )}
      <main className="flex-1">{children}</main>
    </div>
  );
}
