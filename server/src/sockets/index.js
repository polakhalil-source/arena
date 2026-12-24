import { userIdFrom } from '../utils/jwt.js';
import { registerHostHandlers } from './host.handler.js';
import { registerPlayHandlers } from './play.handler.js';
import { safeOn } from './safe-on.js';

const MAX_EVENTS_PER_SECOND = 40;

function limitFlood(socket) {
  let windowStart = 0;
  let count = 0;
  socket.use((_, next) => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; count = 0; }
    count += 1;
    if (count <= MAX_EVENTS_PER_SECOND) next();
  });
}

export function attachSockets(io) {
  // Playing does not need an account, so a missing or expired token only means "guest".
  io.use((socket, next) => {
    socket.userId = userIdFrom(socket.handshake.auth?.token);
    next();
  });

  io.on('connection', (socket) => {
    limitFlood(socket);
    safeOn(socket, 'time:sync', () => ({ now: Date.now() }));
    registerHostHandlers(io, socket);
    registerPlayHandlers(io, socket);
  });
}
