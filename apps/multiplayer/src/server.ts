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

  app.post('/rooms/create', async (req, res) => {
    try {
      const body = (req.body as { isPrivate?: boolean; username?: string } | undefined) ?? {};
      const room = await matchMaker.createRoom('arena_room', {
        isPrivate: body.isPrivate ?? true,
        username: body.username,
      });
      const meta = (room.metadata ?? {}) as { roomCode?: string; players?: string[]; phase?: string };
      res.status(201).json({
        roomId: room.roomId,
        roomCode: meta.roomCode ?? '',
        clients: room.clients,
        maxClients: room.maxClients,
        phase: meta.phase ?? 'waiting',
        players: meta.players ?? [],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to create multiplayer room',
      });
    }
  });

  app.get('/rooms/lookup/:roomCode', async (req, res) => {
    const code = req.params.roomCode.toUpperCase();
    const rooms = await matchMaker.query({ name: 'arena_room' });
    const match = rooms.find((r) => (r.metadata as { roomCode?: string } | undefined)?.roomCode === code);
    if (!match) {
      res.status(404).json({ error: `Active room "${code}" was not found or has ended.` });
      return;
    }
    const meta = (match.metadata ?? {}) as { players?: string[]; phase?: string };
    res.json({
      roomId: match.roomId,
      roomCode: code,
      clients: match.clients,
      maxClients: match.maxClients,
      phase: meta.phase ?? 'waiting',
      players: meta.players ?? [],
    });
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
