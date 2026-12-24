import { lazy } from 'react';
import { create } from 'zustand';

const RELOADED_AT = 'arena-reloaded-at';
const RELOAD_EVERY_MS = 20_000;

/** How many page files are on their way right now. */
export const usePagesLoading = create(() => ({ count: 0 }));
// Loading starts while React is drawing, and that is no moment to change something else on the screen.
const loading = (change) => queueMicrotask(() => usePagesLoading.setState(({ count }) => ({ count: count + change })));

/**
 * After a new release, a tab that was already open asks for page files that no longer exist.
 * One reload fetches the new version; if that cannot help, the error screen takes over.
 */
async function reloadOnce(err) {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < RELOAD_EVERY_MS) throw err;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch { throw err; } // where storage is refused, nothing would stop it from reloading for ever
  // Without a connection a reload would end on the browser's own error page.
  if (!(await fetch('/health', { cache: 'no-store' })).ok) throw err;
  window.location.reload();
  return new Promise(() => {});
}

/** Each page is its own download: a phone joining a game does not pay for the quiz editor. */
export const page = (load, name) => lazy(() => {
  loading(1);
  return load().catch(reloadOnce).then((m) => ({ default: m[name] })).finally(() => loading(-1));
});
