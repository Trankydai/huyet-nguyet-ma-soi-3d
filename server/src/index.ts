import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { db } from './db/index.js';
import { RoomManager } from './game/RoomManager.js';
import { createApiRouter } from './routes/api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

async function bootstrap() {
  await db.init();

  const app = express();
  app.use(cors({ origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 25_000,
    pingInterval: 10_000,
    maxHttpBufferSize: 1e6,
  });

  const roomManager = new RoomManager(io);

  app.use(
    '/api',
    createApiRouter((userId) => {
      void roomManager.notifyProfileUpdated(userId);
    })
  );

  // Serve built Vite client in production / single-container deployment
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
    console.log(`[Server] Serving static client from ${clientDistDir}`);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🐺 Huyết Nguyệt Werewolf 3D Server listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    io.close();
    server.close();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
