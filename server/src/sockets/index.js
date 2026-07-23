import { verifyAccess } from '../utils/jwt.js';
import { registerHostHandlers } from './host.handler.js';
import { registerPlayHandlers } from './play.handler.js';

export function attachSockets(io) {
  // Optional auth - reads token from handshake but doesn't require it for players.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    try {
      const payload = verifyAccess(token);
      socket.userId = payload.sub;
      socket.username = payload.username;
    } catch {
      /* anonymous play allowed */
    }
    next();
  });

  io.on('connection', (socket) => {
    registerHostHandlers(io, socket);
    registerPlayHandlers(io, socket);

    socket.on('disconnect', () => {
      // Per-room cleanup happens inside the handlers via stored state.
    });
  });
}
