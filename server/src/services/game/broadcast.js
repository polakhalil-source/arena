import { guarded, hostRoom, playerRoom, peekRoom } from './rooms.js';
import { answerProgress, participantsPublic, roomSummary } from './views.js';

const LOBBY_EVERY_MS = 250;
const PROGRESS_EVERY_MS = 120;
const REACTIONS_EVERY_MS = 500;
const REACTIONS_ON_HOST = 12;
const REACTIONS_ON_PHONE = 3;

/**
 * Characters the picker shows as taken, for variety. It is never a reason to keep somebody out: two
 * people who choose the same one at the same moment both get it, and once most of the 102 are gone
 * the picker opens up again.
 */
export const takenAvatars = (game) => (game.participants.size < 90 ? [...game.participants.values()].map((p) => p.avatarId) : []);

/**
 * Tells the room who is in it. Batched: a hundred phones joining together must not turn
 * into a hundred messages to each of a hundred phones.
 */
export function lobbyChanged(io, game) {
  if (game.lobbyTimer) return;
  game.lobbyTimer = setTimeout(guarded(game, () => {
    game.lobbyTimer = null;
    const summary = roomSummary(game);
    io.to(hostRoom(game.pin)).emit('lobby:update', { participants: participantsPublic(game), teams: summary.teams });
    if (game.status === 'lobby') io.to(playerRoom(game.pin)).emit('room:update', summary);
    io.to(peekRoom(game.pin)).emit('room:update', { ...summary, takenAvatars: takenAvatars(game) });
  }), LOBBY_EVERY_MS);
}

export function progressChanged(io, game) {
  if (game.progressTimer) return;
  game.progressTimer = setTimeout(guarded(game, () => {
    game.progressTimer = null;
    if (game.status === 'question') io.to(hostRoom(game.pin)).emit('question:progress', answerProgress(game));
  }), PROGRESS_EVERY_MS);
}

/**
 * Reactions are collected and sent in small batches. One message per tap per phone was enough
 * to keep every phone in the room busy as soon as ten people started tapping.
 */
export function addReaction(io, game, reaction) {
  if (game.reactions.length < REACTIONS_ON_HOST) game.reactions.push(reaction);
  if (game.reactionTimer) return;
  game.reactionTimer = setTimeout(guarded(game, () => {
    game.reactionTimer = null;
    const batch = game.reactions.splice(0);
    // Decoration only: a slow connection skips it instead of queueing it up.
    io.to(hostRoom(game.pin)).volatile.emit('reactions', batch);
    io.to(playerRoom(game.pin)).volatile.emit('reactions', batch.slice(0, REACTIONS_ON_PHONE));
  }), REACTIONS_EVERY_MS);
}

export function stopBroadcasts(game) {
  clearTimeout(game.reactionTimer);
  clearTimeout(game.lobbyTimer);
  clearTimeout(game.progressTimer);
  game.lobbyTimer = null;
  game.progressTimer = null;
}
