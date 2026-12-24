export const hostRoom = (pin) => `host:${pin}`;
export const playerRoom = (pin) => `play:${pin}`;
// People still choosing a name, avatar or team: they need live counts but are not in the game yet.
export const peekRoom = (pin) => `peek:${pin}`;

/** For timers and callbacks: something that fails in one game must not take the others down with it. */
export const guarded = (game, fn) => () => {
  try { fn(); } catch (err) { console.error(`[game ${game.pin}] failed`, err); }
};

/** An error whose message is meant for the person on the other end. */
export class GameError extends Error {
  constructor(message, code = 'REJECTED') {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}
