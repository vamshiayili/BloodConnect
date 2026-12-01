import 'dotenv/config';
import http from 'http';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocket } from './sockets/index.js';
import { seedDatabaseIfEmpty } from './utils/seed.js';

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  await connectDB();

  if (process.env.AUTO_SEED_DEMO === 'true') {
    await seedDatabaseIfEmpty();
  }

  const app = createApp();
  const httpServer = http.createServer(app);

  const corsOrigin = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  initSocket(httpServer, corsOrigin);

  httpServer.listen(PORT, () => {
    console.log(`[Server] BloodConnect API & Socket.IO listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Startup failed:', err);
  process.exit(1);
});
