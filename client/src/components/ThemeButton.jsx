import clsx from 'clsx';
import { Moon, Sun } from 'lucide-react';
import { say } from '../lib/i18n.js';
import { toggleTheme, useTheme } from '../lib/theme.js';

export function ThemeButton({ className }) {
  const dark = useTheme((s) => s.theme === 'dark');
  const label = say(dark ? 'Switch to light mode' : 'Switch to dark mode');
  return (
    <button type="button" onClick={toggleTheme} className={clsx('btn-icon', className)} aria-label={label} title={label}>
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </button>
  );
}
