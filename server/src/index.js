import http from 'node:http';
import { Server as IOServer } from 'socket.io';

import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { attachSockets } from './sockets/index.js';
import { saveEverything, startHousekeeping } from './services/game.service.js';

const SHUTDOWN_LIMIT_MS = 8000;

async function main() {
  await connectDB();
  const server = http.createServer(createApp());
  const io = new IOServer(server, {
    cors: { origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()), credentials: true },
    // Notice a phone that vanished without a word within 16 seconds. The default is 45, longer
    // than most questions, and everybody would be waiting for its answer.
    pingInterval: 8_000,
    pingTimeout: 8_000,
    serveClient: false,
  });
  attachSockets(io);
  startHousekeeping(io);

  server.listen(env.PORT, () => {
    console.log(`🚀 Arena server listening on http://localhost:${env.PORT}`);
    console.log(`   API:    http://localhost:${env.PORT}/api/v1`);
    console.log(`   CORS:   ${env.CLIENT_ORIGIN}`);
    console.log(`   Mode:   ${env.NODE_ENV}`);
  });

  let stopping = false;
  async function shutDown(reason, exitCode) {
    if (stopping) return;
    stopping = true;
    console.log(`\n${reason}: saving running games and shutting down`);
    setTimeout(() => process.exit(exitCode), SHUTDOWN_LIMIT_MS).unref();
    await saveEverything();
    io.engine.close(); // phones see a dropped connection and reconnect to the next instance by themselves
    server.close(() => process.exit(exitCode));
    server.closeAllConnections();
  }
  process.on('SIGINT', () => shutDown('SIGINT', 0));
  process.on('SIGTERM', () => shutDown('SIGTERM', 0));
  process.on('unhandledRejection', (err) => console.error('[unhandled rejection]', err));
  process.on('uncaughtException', (err) => {
    console.error('[uncaught exception]', err);
    shutDown('Uncaught exception', 1);
  });
}

main().catch((err) => {
  console.error('💥 Fatal startup error:', err.message);
  process.exit(1);
});
