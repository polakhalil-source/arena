import { create } from 'zustand';

/* The light and the dark look; the colours themselves are in index.css. The device decides until somebody
 * presses the button. Only a choice that differs from the device is stored, so that everybody else goes on
 * following theirs, also when it turns dark in the evening. public/start.js does the same before the first paint. */

const KEY = 'arena-theme';
const root = document.documentElement;
const device = window.matchMedia('(prefers-color-scheme: dark)');
const ofDevice = () => (device.matches ? 'dark' : 'light');

const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let choice = stored();

export const useTheme = create(() => ({ theme: 'light' }));

/** The bar of the browser takes the colour the room has at this moment. */
export function paintBrowserBar() {
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--stage').trim();
}

function apply() {
  const theme = choice || ofDevice();
  root.dataset.switching = '';
  root.dataset.theme = theme;
  paintBrowserBar();
  void root.offsetHeight; // takes the new colours over now, while nothing fades (index.css)
  delete root.dataset.switching;
  useTheme.setState({ theme });
}

export function toggleTheme() {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  choice = next === ofDevice() ? null : next;
  try {
    if (choice) localStorage.setItem(KEY, choice); else localStorage.removeItem(KEY);
  } catch { /* it just is not remembered */ }
  apply();
}

device.addEventListener?.('change', apply); // Safari before 14 has no such event here
window.addEventListener('storage', () => { choice = stored(); apply(); }); // changed in another tab
apply();
