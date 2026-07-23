import http from 'node:http';
import { Server as IOServer } from 'socket.io';

import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { attachSockets } from './sockets/index.js';

async function main() {
  await connectDB();
  const app = createApp();
  const server = http.createServer(app);
  const io = new IOServer(server, {
    cors: { origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()), credentials: true },
    pingTimeout: 20_000,
  });
  attachSockets(io);

  server.listen(env.PORT, () => {
    console.log(`🚀 Arena server listening on http://localhost:${env.PORT}`);
    console.log(`   API:    http://localhost:${env.PORT}/api/v1`);
    console.log(`   CORS:   ${env.CLIENT_ORIGIN}`);
    console.log(`   Mode:   ${env.NODE_ENV}`);
  });

  // Graceful shutdown
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      console.log(`\n${sig} received, shutting down`);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 10_000).unref();
    });
  }
}

main().catch((err) => {
  console.error('💥 Fatal startup error:', err);
  process.exit(1);
});
