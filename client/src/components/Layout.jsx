import { useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { CirclePlus, Coins, Gamepad2, House, Library, LogOut } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss.js';
import { api } from '../lib/api.js';
import { say } from '../lib/i18n.js';
import { whole } from '../lib/words.js';
import { useAuthStore } from '../store/auth.js';
import { Avatar } from './Avatar.jsx';
import { LanguageButton } from './LanguageButton.jsx';
import { ThemeButton } from './ThemeButton.jsx';

export const LogoMark = ({ onStage, className = 'h-9 w-9 text-xl' }) => (
  <span className={clsx('grid shrink-0 place-items-center rounded-xl font-black shadow-edge', onStage ? 'paper bg-white text-brand' : 'bg-brand text-white', className)} aria-hidden>A</span>
);

function AccountMenu({ user }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useDismiss(ref, open, () => setOpen(false));

  function logOut() {
    const { refreshToken, signOut } = useAuthStore.getState();
    // Uses the current login, which signOut() removes right after. Being offline must not keep anybody signed in.
    api.post('/auth/logout', { refreshToken }).catch(() => {});
    signOut();
    navigate('/');
  }

  return (
    <div ref={ref} className="relative ms-1">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={say('Your account')} className="grid min-h-11 min-w-11 place-items-center rounded-full transition hover:brightness-95">
        <Avatar seed={user.avatarSeed} size={40} />
      </button>
      {open && (
        <div className="anim-drop card absolute end-0 top-12 w-60 p-2 shadow-float">
          <div className="px-3 py-2">
            <p dir="auto" className="truncate text-left rtl:text-right font-bold">{user.displayName || user.username}</p>
            <p className="hint flex items-center gap-1.5">{say('Level {level} · {xp} XP', { level: user.level, xp: whole(user.xp) })} · {whole(user.coins)} <Coins className="h-4 w-4" role="img" aria-label={say('coins')} /></p>
          </div>
          <button type="button" onClick={logOut} className="btn-ghost w-full justify-start px-3"><LogOut className="h-5 w-5" aria-hidden />{say('Log out')}</button>
        </div>
      )}
    </div>
  );
}

const PAGES = [
  { to: '/dashboard', label: 'Home', Icon: House },
  { to: '/quizzes', label: 'Quizzes', Icon: Library, end: true },
  { to: '/join', label: 'Join', Icon: Gamepad2 },
];
const topLink = ({ isActive }) => clsx('btn-ghost px-3', isActive && 'bg-brand-soft text-brand');
const tab = ({ isActive }) => clsx('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold', isActive ? 'text-brand' : 'text-ink-soft');

const TABBED = ['/dashboard', '/quizzes']; // in the editor or while setting up a game they would only be in the way

/** On a phone the pages are one thumb away, at the bottom. */
const TabBar = () => (
  <nav aria-label={say('Pages')} className="tab-bar on-surface sticky bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden">
    {[...PAGES, { to: '/quizzes/new', label: 'Create', Icon: CirclePlus }].map(({ to, label, Icon, end }) => (
      <NavLink key={to} to={to} end={end} className={tab}><Icon className="h-6 w-6" aria-hidden />{say(label)}</NavLink>
    ))}
  </nav>
);

/**
 * Frame of every page outside a running game. `stage`: visitors and players stand on the stage;
 * without it, the pages where quizzes are managed. `minimal` leaves only the logo, for steps that
 * should not be left by accident.
 */
export function Layout({ children, stage = false, minimal = false }) {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();
  return (
    <div className={clsx('flex min-h-dvh flex-col', !stage && 'app-page on-surface bg-page')}>
      <header className={clsx('relative z-40 pt-[env(safe-area-inset-top)]', !stage && 'border-b border-line bg-surface')}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Link to={user ? '/dashboard' : '/'} aria-label="Arena" className="flex min-h-11 items-center gap-2 rounded-xl text-2xl font-black tracking-tight">
            <LogoMark onStage={stage} />
            {/* On the narrowest phones the two links beside it need its room. */}
            <span className={clsx(!minimal && !user && 'hidden text-xl [@media(min-width:390px)]:inline [@media(min-width:420px)]:text-2xl')}>Arena</span>
          </Link>
          <div className="flex items-center gap-0 sm:gap-1">
            {!minimal && user && (
              <nav aria-label={say('Pages')} className="hidden gap-1 sm:flex">
                {PAGES.map(({ to, label }) => <NavLink key={to} to={to} className={topLink}>{say(label)}</NavLink>)}
              </nav>
            )}
            <LanguageButton />
            <ThemeButton />
            {!minimal && (user ? <AccountMenu user={user} /> : (
              <nav className="flex items-center gap-0 sm:gap-2">
                <Link to="/login" className="btn-ghost whitespace-nowrap px-2 sm:px-3">{say('Log in')}</Link>
                <Link to="/register" className="btn-secondary whitespace-nowrap px-3 sm:px-4">{say('Sign up')}</Link>
              </nav>
            ))}
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      {TABBED.includes(pathname) && <TabBar />}
    </div>
  );
}
