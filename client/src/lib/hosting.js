// Remembers the game this browser is hosting, so that a closed tab does not strand a room full of players.
const KEY = 'arena-hosting';

export function rememberHosting(pin, title) {
  try { localStorage.setItem(KEY, JSON.stringify({ pin, title })); } catch { /* the room address still works */ }
}

export function forgetHosting() {
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
}

export function currentHosting() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
