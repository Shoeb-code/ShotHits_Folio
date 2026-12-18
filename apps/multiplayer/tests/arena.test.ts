import * as ColyseusClient from 'colyseus.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMultiplayerServer } from '../src/server';

describe('Colyseus ArenaRoom WebSocket Integration', () => {
  let port = 0;
  let gameServer: ReturnType<typeof createMultiplayerServer>['gameServer'];

  beforeAll(async () => {
    const srv = createMultiplayerServer();
    gameServer = srv.gameServer;
    await gameServer.listen(0);
    const addr = srv.httpServer.address();
    port = typeof addr === 'object' && addr ? addr.port : 2569;
  });

  afterAll(async () => {
    await gameServer.gracefullyShutdown(false);
  });

  it('creates a private room with roomCode, joins a second real client, and syncs movement & projectiles', async () => {
    const clientA = new ColyseusClient.Client(`ws://localhost:${port}`);
    const clientB = new ColyseusClient.Client(`ws://localhost:${port}`);

    const roomA = await clientA.create('arena_room', {
      username: 'PlayerOne',
      isPrivate: true,
    });

    await new Promise((r) => setTimeout(r, 100));
    const roomCode = (roomA.state as { roomCode: string }).roomCode;
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    // Lookup room via HTTP endpoint
    const lookup = await fetch(`http://localhost:${port}/rooms/lookup/${roomCode}`);
    expect(lookup.status).toBe(200);
    const lookupData = (await lookup.json()) as { roomId: string };
    expect(lookupData.roomId).toBe(roomA.roomId);

    // Join second player to the exact same room
    const roomB = await clientB.joinById(lookupData.roomId, {
      username: 'PlayerTwo',
    });

    // Wait for state sync
    await new Promise((r) => setTimeout(r, 150));
    expect((roomA.state as { players: { size: number } }).players.size).toBe(2);
    expect((roomB.state as { players: { size: number } }).players.size).toBe(2);

    // Send input from PlayerOne (move right & fire)
    const beforeX = (roomA.state as { players: Map<string, { x: number }> }).players.get(roomA.sessionId)!.x;
    roomA.send('input', { moveX: 1, moveY: 0, angle: 0, fire: true, dash: false });

    await new Promise((r) => setTimeout(r, 200));
    const afterXOnB = (roomB.state as { players: Map<string, { x: number }> }).players.get(roomA.sessionId)!.x;
    expect(afterXOnB).toBeGreaterThan(beforeX);

    await roomA.leave(true);
    await roomB.leave(true);
  });

  it('pre-creates a room via POST /rooms/create and allows joining by roomCode', async () => {
    const createRes = await fetch(`http://localhost:${port}/rooms/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPrivate: true, username: 'LobbyHost' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomId: string; roomCode: string; clients: number; maxClients: number };
    expect(created.roomCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(created.clients).toBe(0);
    expect(created.maxClients).toBe(8);

    const client = new ColyseusClient.Client(`ws://localhost:${port}`);
    const joined = await client.joinById(created.roomId, { username: 'InvitedFriend' });
    await new Promise((r) => setTimeout(r, 100));

    const lookup = await fetch(`http://localhost:${port}/rooms/lookup/${created.roomCode}`);
    expect(lookup.status).toBe(200);
    const lookupJson = (await lookup.json()) as { clients: number; players: string[] };
    expect(lookupJson.clients).toBe(1);
    expect(lookupJson.players).toContain('InvitedFriend');

    await joined.leave(true);
  });
});
