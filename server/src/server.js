import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { createRoomStore } from './store/roomStore.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';

export function parseAllowedOrigins(clientUrl) {
  const raw =
    typeof clientUrl === 'string' && clientUrl.trim().length > 0
      ? clientUrl
      : 'http://localhost:5173';

  if (raw.trim() === '*') {
    return '*';
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : ['http://localhost:5173'];
}

export function createAppServer({
  clientUrl = process.env.CLIENT_URL || 'http://localhost:5173',
  countdownIntervalMs = 1000,
} = {}) {
  const allowedOrigins = parseAllowedOrigins(clientUrl);
  const roomStore = createRoomStore();
  const app = express();

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptime: process.uptime(),
      activeRooms: roomStore.getRoomCount(),
      timestamp: Date.now(),
    });
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  registerSocketHandlers(io, roomStore, { countdownIntervalMs });

  const close = () =>
    new Promise((resolve, reject) => {
      roomStore.clearAllTimers();
      io.close((ioErr) => {
        if (ioErr) {
          reject(ioErr);
          return;
        }
        if (!httpServer.listening) {
          resolve();
          return;
        }
        httpServer.close((httpErr) => {
          if (httpErr) {
            reject(httpErr);
            return;
          }
          resolve();
        });
      });
    });

  return { app, httpServer, io, roomStore, allowedOrigins, close };
}
