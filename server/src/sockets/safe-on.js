import { GameError } from '../services/game.service.js';

const noop = () => {};

/**
 * socket.on, minus the ways a single bad message can bring the process down: payloads are
 * always an object, the acknowledgement is always callable, and nothing a handler throws
 * escapes. An uncaught error here would end every game on the server, not just this one.
 */
export function safeOn(socket, event, handler) {
  socket.on(event, async (...args) => {
    const last = args[args.length - 1];
    const ack = typeof last === 'function' ? last : noop;
    const payload = args[0] && typeof args[0] === 'object' ? args[0] : {};
    try {
      const result = await handler(payload);
      ack(result ?? { ok: true });
    } catch (err) {
      if (err instanceof GameError) {
        ack({ error: err.message, code: err.code });
      } else {
        console.error(`[socket] ${event} failed`, err);
        ack({ error: 'Something went wrong. Please try again', code: 'SERVER' });
      }
    }
  });
}
