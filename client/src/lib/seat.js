// The player's seat in a game: who they are, plus the secret token that proves it. Kept on the
// phone so that a reload, a crash or a closed tab does not cost them their score.
const PREFIX = 'arena-seat:';
const KEEP_MS = 12 * 60 * 60 * 1000;
const memory = new Map(); // private browsing can refuse storage

function forgetOldSeats() {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX)) continue;
    const seat = JSON.parse(localStorage.getItem(key));
    if (!(Date.now() - seat?.savedAt < KEEP_MS)) localStorage.removeItem(key);
  }
}

export function loadSeat(pin) {
  try {
    forgetOldSeats();
    return JSON.parse(localStorage.getItem(PREFIX + pin)) || memory.get(pin) || null;
  } catch {
    return memory.get(pin) || null;
  }
}

export function saveSeat(pin, seat) {
  const next = { ...seat, savedAt: Date.now() };
  memory.set(pin, next);
  try { localStorage.setItem(PREFIX + pin, JSON.stringify(next)); } catch { /* memory is enough until a reload */ }
}

export function dropSeat(pin) {
  memory.delete(pin);
  try { localStorage.removeItem(PREFIX + pin); } catch { /* nothing stored */ }
}
