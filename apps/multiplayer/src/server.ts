import { createServer } from 'node:http';
import colyseusPkg from 'colyseus';
const { Server, matchMaker } = colyseusPkg;
import { WebSocketTransport } from '@colyseus/ws-transport';
import cors from 'cors';
import express from 'express';
import { ArenaRoom } from './rooms/ArenaRoom.js';

export function createMultiplayerServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'playgrid-multiplayer',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/rooms/lookup/:roomCode', async (req, res) => {
    const code = req.params.roomCode.toUpperCase();
    const rooms = await matchMaker.query({ name: 'arena_room' });
    const match = rooms.find((r) => (r.metadata as { roomCode?: string } | undefined)?.roomCode === code);
    if (!match) {
      res.status(404).json({ error: 'Active room not found' });
      return;
    }
    res.json({ roomId: match.roomId, roomCode: code, clients: match.clients, maxClients: match.maxClients });
  });

  const httpServer = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({
      server: httpServer,
    }),
  });

  gameServer.define('arena_room', ArenaRoom).filterBy(['roomCode', 'isPrivate']);

  return { app, httpServer, gameServer };
}
