import { GameStore } from './store.js';
import { clearTimer } from './flow.js';
import { isOnline } from './views.js';
import { stopBroadcasts } from './broadcast.js';
import { persistNow } from './persist.js';
import { dropLobbyGhosts } from './participants.js';

const EVERY_MS = 10_000;
const KEEP_FINISHED_MS = 10 * 60_000; // late phones can still open the final results
const KEEP_IDLE_MS = 30 * 60_000; // an abandoned game stays in the database, not in memory

function forget(game) {
  clearTimer(game);
  stopBroadcasts(game);
  clearTimeout(game.persistTimer);
  GameStore.delete(game.pin);
}

function tidy(io, game, now) {
  dropLobbyGhosts(io, game);
  const inUse = game.hostSockets.size > 0 || [...game.participants.values()].some(isOnline);
  if (inUse) game.lastActiveAt = now;
  if (game.status === 'finished') {
    if (now - game.finishedAt > KEEP_FINISHED_MS && !game.savingResults) forget(game);
  } else if (now - game.lastActiveAt > KEEP_IDLE_MS) {
    persistNow(game).then(() => { if (GameStore.get(game.pin) === game) forget(game); });
  }
}

export function startHousekeeping(io) {
  const timer = setInterval(() => {
    for (const game of GameStore.all()) {
      try { tidy(io, game, Date.now()); } catch (err) { console.error(`[game ${game.pin}] housekeeping failed`, err); }
    }
  }, EVERY_MS);
  timer.unref();
  return timer;
}

/** Before the process goes away: write every running game down so the next one can pick it up. */
export const saveEverything = () => Promise.allSettled(GameStore.all().map((game) => game.savingResults || persistNow(game)));
