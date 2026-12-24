/* Live games. State is kept in memory for speed and written down at every phase change:
 *   store         find a game by PIN, or bring it back after a restart
 *   participants  joining, coming back, leaving, teams, kicking
 *   flow          lobby -> question -> results -> ... -> final
 *   views         what players and the host are allowed to see
 *   broadcast     batched room updates        persist   crash recovery
 *   housekeeping  forgets abandoned games */
export { GameError, hostRoom, playerRoom, peekRoom } from './game/rooms.js';
export { GameStore, gameFor, rereadQuiz } from './game/store.js';
export * as people from './game/participants.js';
export * as flow from './game/flow.js';
export * as view from './game/views.js';
export { addReaction, takenAvatars } from './game/broadcast.js';
export { startHousekeeping, saveEverything } from './game/housekeeping.js';
