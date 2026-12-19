import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApiServer } from '../src/server';

describe('PlayGrid Fastify API Integration', () => {
  let tempDir: string;
  let app: Awaited<ReturnType<typeof buildApiServer>>;
  let playerToken = '';
  let adminToken = '';

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'playgrid-api-test-'));
    app = await buildApiServer({
      localDevMode: true,
      localDbPath: join(tempDir, 'store.json'),
      jwtSecret: 'test-jwt-secret-key-32-characters-long',
      internalServiceSecret: 'test-internal-secret',
    });
  });

  afterAll(async () => {
    await app.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('responds healthy on GET /health', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
  });

  it('registers a player, logs in, and rejects unauthenticated profile requests', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/profile' });
    expect(unauth.statusCode).toBe(401);

    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'newpilot@playgrid.gg',
        username: 'new_pilot',
        password: 'StrongPassword123',
      },
    });
    expect(reg.statusCode).toBe(201);
    playerToken = reg.json().token;
    expect(playerToken).toBeTruthy();

    const profileRes = await app.inject({
      method: 'GET',
      url: '/api/profile',
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(profileRes.statusCode).toBe(200);
    expect(profileRes.json().user.username).toBe('new_pilot');
  });

  it('filters games by 3D/multiplayer and tracks verified sessions & scores', async () => {
    const games3d = await app.inject({ method: 'GET', url: '/api/games?gameType=3d' });
    expect(games3d.statusCode).toBe(200);
    expect(games3d.json().items.every((g: { gameType: string }) => g.gameType === '3d')).toBe(true);

    // Reject forged client multiplayer score without internal secret
    const forgedMp = await app.inject({
      method: 'POST',
      url: '/api/scores',
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { gameSlug: 'strike-sector-arena', score: 999999 },
    });
    expect(forgedMp.statusCode).toBe(403);

    // Start & end valid singleplayer session
    const start = await app.inject({
      method: 'POST',
      url: '/api/sessions/start',
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { gameSlug: 'apex-circuit-3d' },
    });
    expect(start.statusCode).toBe(201);
    const sessionId = start.json().session.id;

    const scoreRes = await app.inject({
      method: 'POST',
      url: '/api/scores',
      headers: { authorization: `Bearer ${playerToken}` },
      payload: { gameSlug: 'apex-circuit-3d', score: 5400, sessionId },
    });
    expect(scoreRes.statusCode).toBe(201);
    expect(scoreRes.json().entry.verified).toBe(true);
  });

  it('enforces admin role on /api/admin/* and supports game CRUD', async () => {
    const forbidden = await app.inject({
      method: 'GET',
      url: '/api/admin/analytics',
      headers: { authorization: `Bearer ${playerToken}` },
    });
    expect(forbidden.statusCode).toBe(403);

    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'admin@playgrid.gg', password: 'AdminPlayGrid2026!' },
    });
    expect(adminLogin.statusCode).toBe(200);
    adminToken = adminLogin.json().token;

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/games',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        title: 'Admin Test Game',
        slug: 'admin-test-game',
        shortDescription: 'A verified test game created by admin.',
        description: 'Full description for the admin test game with enough characters.',
        instructions: 'Click to score.',
        thumbnail: '/thumbnails/hexgrid-vault.svg',
        engine: 'html5',
        gameType: '2d',
        playerMode: 'singleplayer',
        assetLocation: '/external-games/admin-test-game/index.html',
        iframeUrl: '/external-games/admin-test-game/index.html',
        categories: ['arcade'],
        primaryCategory: 'arcade',
        controls: [{ action: 'Click', keys: ['Mouse'] }],
        supportedDevices: ['desktop'],
        status: 'published',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdId = createRes.json().game.id;

    // Reject duplicate game bundle registered under another slug
    const dupBundleRes = await app.inject({
      method: 'POST',
      url: '/api/admin/games',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        title: 'Neon Canyon Duplicate',
        slug: 'neon-canyon-duplicate',
        shortDescription: 'Duplicate racing bundle attempt.',
        description: 'Must be rejected because internal://games/racing-3d is already registered.',
        instructions: 'Stay on the asphalt and steer cleanly around turns.',
        thumbnail: '/thumbnails/apex-circuit-3d.svg',
        engine: 'babylonjs',
        gameType: '3d',
        playerMode: 'singleplayer',
        assetLocation: 'internal://games/racing-3d',
        categories: ['racing', '3d-games'],
        primaryCategory: 'racing',
        controls: [{ action: 'Steer', keys: ['A', 'D'] }],
        supportedDevices: ['desktop'],
      },
    });
    expect(dupBundleRes.statusCode).toBe(409);

    // Reject untrusted external domain URL
    const badExternal = await app.inject({
      method: 'POST',
      url: '/api/admin/games',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        title: 'Bad External Game',
        slug: 'bad-external-game',
        shortDescription: 'Untrusted origin test game.',
        description: 'Should be rejected because domain is not on allowlist.',
        instructions: 'N/A',
        thumbnail: '/thumbnails/hexgrid-vault.svg',
        engine: 'html5',
        gameType: '2d',
        playerMode: 'singleplayer',
        assetLocation: 'https://untrusted.evil.test/game.html',
        iframeUrl: 'https://untrusted.evil.test/game.html',
        categories: ['arcade'],
        primaryCategory: 'arcade',
        controls: [{ action: 'Click', keys: ['Mouse'] }],
        supportedDevices: ['desktop'],
      },
    });
    expect(badExternal.statusCode).toBe(400);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/admin/games/${createdId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.statusCode).toBe(200);
  });
});
