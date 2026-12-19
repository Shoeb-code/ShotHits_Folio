import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import {
  findDuplicateGame,
  getSimilarGames,
} from '@playgrid/game-registry';
import type { GameRegistryEntry, UserProfile } from '@playgrid/shared-types';
import {
  CreateCategorySchema,
  CreateGameSchema,
  CreateRoomSchema,
  DeveloperSubmissionSchema,
  EndSessionSchema,
  ForgotPasswordSchema,
  GameQuerySchema,
  JoinRoomCodeSchema,
  LeaderboardQuerySchema,
  LoginSchema,
  RegisterSchema,
  StartSessionSchema,
  SubmitScoreSchema,
  UpdateGameSchema,
  UpdateSubmissionStatusSchema,
  isAllowedGameUrl,
  validateUploadMetadata,
} from '@playgrid/validation';
import { createClient } from '@supabase/supabase-js';
import Fastify from 'fastify';
import { loadEnv, type ApiEnv } from './config/env.js';
import { createAuthMiddleware, hashPassword, signToken, verifyPassword } from './lib/auth.js';
import { LocalDataStore, type StoredUser } from './lib/store.js';

function toPublicUser(u: StoredUser): UserProfile {
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    role: u.role,
    createdAt: u.createdAt,
    stats: u.stats,
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export async function buildApiServer(customEnv?: Partial<ApiEnv>) {
  const env = { ...loadEnv(), ...customEnv };
  const store = new LocalDataStore(env.localDbPath);
  const auth = createAuthMiddleware(env);
  const supabase =
    !env.localDevMode && env.supabaseUrl && env.supabaseAnonKey
      ? createClient(env.supabaseUrl, env.supabaseAnonKey)
      : null;

  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    bodyLimit: 10 * 1024 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: env.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  await app.register(cookie);

  await app.register(rateLimit, {
    max: 150,
    timeWindow: '1 minute',
  });

  // Health
  app.get('/health', async () => ({
    status: 'ok',
    service: 'playgrid-api',
    mode: env.localDevMode ? 'local-dev' : 'postgres-supabase',
    timestamp: new Date().toISOString(),
  }));

  // ===========================================================================
  // AUTH ROUTES
  // ===========================================================================
  app.post('/api/auth/register', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid registration payload', details: parsed.error.flatten() });
    }
    const { email, password, username, displayName } = parsed.data;

    if (store.findUserByEmail(email)) {
      return reply.status(409).send({ error: 'Email is already registered' });
    }
    if (store.findUserByUsername(username)) {
      return reply.status(409).send({ error: 'Username is already taken' });
    }

    if (supabase) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username, displayName: displayName ?? username, role: 'player' } },
      });
      if (error) {
        return reply.status(400).send({ error: error.message });
      }
    }

    const user = store.createUser({
      email,
      username,
      displayName: displayName ?? username,
      avatarUrl: null,
      role: 'player',
      passwordHash: hashPassword(password),
    });

    const token = signToken(
      { sub: user.id, email: user.email, username: user.username, role: user.role },
      env.jwtSecret
    );

    reply.setCookie('playgrid_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });

    return reply.status(201).send({ user: toPublicUser(user), token });
  });

  app.post('/api/auth/login', { config: { rateLimit: { max: 25, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid login payload', details: parsed.error.flatten() });
    }
    const { email, password } = parsed.data;

    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user || !data.session) {
        return reply.status(401).send({ error: 'Invalid email or password' });
      }
      const existing = store.findUserByEmail(email);
      const token = data.session.access_token;
      reply.setCookie('playgrid_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 7,
      });
      return {
        user: existing ? toPublicUser(existing) : {
          id: data.user.id,
          email,
          username: (data.user.user_metadata?.username as string) ?? email.split('@')[0],
          displayName: (data.user.user_metadata?.displayName as string) ?? email.split('@')[0],
          avatarUrl: null,
          role: 'player',
          createdAt: data.user.created_at,
          stats: { gamesPlayed: 0, totalPlaytimeSeconds: 0, multiplayerMatches: 0, multiplayerWins: 0, bestScore: 0 },
        },
        token,
      };
    }

    const user = store.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return reply.status(401).send({ error: 'Invalid email or password' });
    }

    const token = signToken(
      { sub: user.id, email: user.email, username: user.username, role: user.role },
      env.jwtSecret
    );

    reply.setCookie('playgrid_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });

    return { user: toPublicUser(user), token };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie('playgrid_token', { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/forgot-password', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = ForgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Valid email is required' });
    }
    if (supabase) {
      await supabase.auth.resetPasswordForEmail(parsed.data.email);
    }
    return {
      ok: true,
      message: 'If an account exists for that email, password reset instructions have been issued.',
    };
  });

  app.get('/api/auth/me', { preHandler: auth.requireAuth }, async (req, reply) => {
    const user = store.findUserById(req.authUser!.sub);
    if (!user) {
      return reply.status(404).send({ error: 'User profile not found' });
    }
    return { user: toPublicUser(user) };
  });

  // ===========================================================================
  // GAMES & CATEGORIES CATALOG ROUTES
  // ===========================================================================
  app.get('/api/games', { preHandler: auth.optionalAuth }, async (req, reply) => {
    const parsed = GameQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid query parameters', details: parsed.error.flatten() });
    }

    const q = parsed.data;
    const canViewUnpublished = q.includeUnpublished && req.authUser?.role === 'admin';
    let list = store.listGames(canViewUnpublished);

    if (q.search) {
      const needle = q.search.toLowerCase();
      list = list.filter(
        (g) =>
          g.title.toLowerCase().includes(needle) ||
          g.shortDescription.toLowerCase().includes(needle) ||
          g.categories.some((c) => c.toLowerCase().includes(needle))
      );
    }

    if (q.category && q.category !== 'all') {
      list = list.filter((g) => g.categories.includes(q.category!));
    }

    if (q.playerMode && q.playerMode !== 'all') {
      list = list.filter((g) => g.playerMode === q.playerMode || g.playerMode === 'both');
    }

    if (q.gameType && q.gameType !== 'all') {
      list = list.filter((g) => g.gameType === q.gameType);
    }

    if (q.sort === 'recent') {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (q.sort === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else {
      list.sort((a, b) => b.playCount - a.playCount);
    }

    const total = list.length;
    const start = (q.page - 1) * q.limit;
    const items = list.slice(start, start + q.limit);

    return {
      items,
      total,
      page: q.page,
      limit: q.limit,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    };
  });

  app.get('/api/games/:slug', { preHandler: auth.optionalAuth }, async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const game = store.findGameBySlug(slug);
    if (!game || (game.status !== 'published' && req.authUser?.role !== 'admin')) {
      return reply.status(404).send({ error: 'Game not found' });
    }
    const similar = getSimilarGames(store.listGames(false), game, 4);
    return { game, similar };
  });

  app.get('/api/categories', async () => {
    return { categories: store.listCategories() };
  });

  app.get('/api/categories/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const category = store.listCategories().find((c) => c.slug === slug);
    if (!category) {
      return reply.status(404).send({ error: 'Category not found' });
    }
    const games = store.listGames(false).filter((g) => g.categories.includes(slug));
    return { category, games };
  });

  // ===========================================================================
  // PROFILE, FAVORITES & SESSIONS
  // ===========================================================================
  app.get('/api/profile', { preHandler: auth.requireAuth }, async (req, reply) => {
    const user = store.findUserById(req.authUser!.sub);
    if (!user) return reply.status(404).send({ error: 'User not found' });

    return {
      user: toPublicUser(user),
      favorites: store.getUserFavorites(user.id),
      achievements: store.getUserAchievements(user.id),
      recentSessions: store.getUserSessions(user.id, 12),
      bestScores: store.getUserBestScores(user.id),
    };
  });

  app.post('/api/favorites/:gameId', { preHandler: auth.requireAuth }, async (req, reply) => {
    const { gameId } = req.params as { gameId: string };
    const game = store.findGameById(gameId);
    if (!game) return reply.status(404).send({ error: 'Game not found' });
    store.addFavorite(req.authUser!.sub, game.id);
    return { ok: true };
  });

  app.delete('/api/favorites/:gameId', { preHandler: auth.requireAuth }, async (req) => {
    const { gameId } = req.params as { gameId: string };
    store.removeFavorite(req.authUser!.sub, gameId);
    return { ok: true };
  });

  app.post('/api/sessions/start', { preHandler: auth.optionalAuth }, async (req, reply) => {
    const parsed = StartSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid session request' });
    }
    const game = store.findGameBySlug(parsed.data.gameSlug);
    if (!game || game.status !== 'published') {
      return reply.status(404).send({ error: 'Game not found' });
    }
    const userId = req.authUser?.sub ?? 'guest';
    const session = store.startSession(userId, game);
    return reply.status(201).send({ session });
  });

  app.post('/api/sessions/end', { preHandler: auth.optionalAuth }, async (req, reply) => {
    const parsed = EndSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid session end payload' });
    }
    const updated = store.endSession(parsed.data.sessionId, parsed.data.durationSeconds, parsed.data.score);
    if (!updated) {
      return reply.status(404).send({ error: 'Session not found' });
    }
    return { session: updated };
  });

  // ===========================================================================
  // SCORES & LEADERBOARDS
  // ===========================================================================
  app.get('/api/leaderboards', async (req, reply) => {
    const parsed = LeaderboardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid leaderboard query' });
    }
    const { period, gameSlug, limit } = parsed.data;
    return {
      period,
      gameSlug: gameSlug ?? null,
      entries: store.getLeaderboard(period, gameSlug, limit),
    };
  });

  app.post('/api/scores', { preHandler: auth.requireAuth, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = SubmitScoreSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid score payload', details: parsed.error.flatten() });
    }
    const game = store.findGameBySlug(parsed.data.gameSlug);
    if (!game) return reply.status(404).send({ error: 'Game not found' });

    // Only mark verified if submitted via internal multiplayer server secret or tied to a real started session
    const internalSecret = req.headers['x-internal-service-secret'];
    const isInternal = typeof internalSecret === 'string' && internalSecret === env.internalServiceSecret;
    const hasSession = parsed.data.sessionId
      ? store.getUserSessions(req.authUser!.sub, 50).some((s) => s.id === parsed.data.sessionId)
      : false;

    if (game.playerMode === 'multiplayer' && !isInternal) {
      return reply.status(403).send({ error: 'Multiplayer scores must be verified by the game server' });
    }

    const entry = store.recordScore({
      userId: req.authUser!.sub,
      game,
      score: parsed.data.score,
      verified: isInternal || hasSession,
      source: isInternal ? 'colyseus' : 'session',
    });

    return reply.status(201).send({ entry });
  });

  // ===========================================================================
  // MULTIPLAYER ROOM REGISTRY & INTERNAL PERSISTENCE
  // ===========================================================================
  app.post('/api/rooms', { preHandler: auth.optionalAuth }, async (req, reply) => {
    const parsed = CreateRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid room creation payload' });
    }
    const game = store.findGameBySlug(parsed.data.gameSlug);
    if (!game) return reply.status(404).send({ error: 'Game not found' });

    const roomCode = generateRoomCode();
    const room = store.upsertRoom({
      roomId: `room-${roomCode.toLowerCase()}`,
      roomCode,
      gameSlug: game.slug,
      hostUsername: req.authUser?.username ?? 'GuestHost',
      isPrivate: parsed.data.isPrivate,
      status: 'waiting',
      playerCount: 0,
      maxPlayers: parsed.data.maxPlayers ?? game.multiplayerConfig?.maxPlayers ?? 8,
      createdAt: new Date().toISOString(),
    });
    return reply.status(201).send({ room });
  });

  app.get('/api/rooms/:roomCode', async (req, reply) => {
    const parsed = JoinRoomCodeSchema.safeParse(req.params);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Room code must be 6 alphanumeric characters' });
    }
    const room = store.findRoomByCode(parsed.data.roomCode);
    if (!room) {
      return reply.status(404).send({ error: 'Room not found' });
    }
    return { room };
  });

  app.post('/api/rooms/internal-result', async (req, reply) => {
    const secret = req.headers['x-internal-service-secret'];
    if (secret !== env.internalServiceSecret) {
      return reply.status(403).send({ error: 'Forbidden internal endpoint' });
    }
    const body = req.body as {
      roomId: string;
      roomCode: string;
      gameSlug: string;
      isPrivate: boolean;
      status: 'waiting' | 'in_progress' | 'finished';
      playerCount: number;
      maxPlayers: number;
      hostUsername: string;
      results?: Array<{ username: string; score: number; won: boolean }>;
    };
    const room = store.upsertRoom({
      roomId: body.roomId,
      roomCode: body.roomCode,
      gameSlug: body.gameSlug,
      hostUsername: body.hostUsername,
      isPrivate: body.isPrivate,
      status: body.status,
      playerCount: body.playerCount,
      maxPlayers: body.maxPlayers,
      createdAt: new Date().toISOString(),
    });

    const game = store.findGameBySlug(body.gameSlug);
    if (game && body.status === 'finished' && Array.isArray(body.results)) {
      for (const r of body.results) {
        const user = store.findUserByUsername(r.username);
        if (user) {
          user.stats.multiplayerMatches += 1;
          if (r.won) {
            user.stats.multiplayerWins += 1;
            store.unlockAchievement(user.id, 'ARENA_CHAMP');
          }
          store.recordScore({
            userId: user.id,
            game,
            score: r.score,
            verified: true,
            source: 'colyseus',
          });
        }
      }
    }
    return { ok: true, room };
  });

  // ===========================================================================
  // DEVELOPER SUBMISSIONS
  // ===========================================================================
  app.post('/api/developers/submissions', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = DeveloperSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid submission payload', details: parsed.error.flatten() });
    }
    const created = store.createSubmission(parsed.data);
    return reply.status(201).send({ submission: created });
  });

  // ===========================================================================
  // ADMIN ROUTES (Protected by Server-Side Admin Role Check)
  // ===========================================================================
  app.get('/api/admin/analytics', { preHandler: auth.requireAdmin }, async () => {
    return { analytics: store.getAnalytics() };
  });

  app.post('/api/admin/games', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const parsed = CreateGameSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid game payload', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const dupCheck = findDuplicateGame(store.listGames(true), {
      slug: data.slug,
      engine: data.engine,
      assetLocation: data.assetLocation,
      launchConfig: { iframeUrl: data.iframeUrl },
    });
    if (dupCheck) {
      return reply.status(409).send({
        error:
          dupCheck.reason === 'slug'
            ? 'Game slug already exists'
            : `Duplicate game bundle detected: already registered as "${dupCheck.existing.title}" (${dupCheck.existing.slug})`,
        canonicalGameSlug: dupCheck.existing.slug,
      });
    }
    if (data.engine === 'html5' && data.iframeUrl && !isAllowedGameUrl(data.iframeUrl, env.allowedGameOrigins)) {
      return reply.status(400).send({ error: 'External game URL is not on the domain allowlist' });
    }

    const created = store.createGame({
      title: data.title,
      slug: data.slug,
      shortDescription: data.shortDescription,
      description: data.description,
      instructions: data.instructions,
      thumbnail: data.thumbnail,
      bannerImage: data.bannerImage ?? data.thumbnail,
      engine: data.engine,
      gameType: data.gameType,
      playerMode: data.playerMode,
      launchConfig: {
        iframeUrl: data.iframeUrl,
        allowFullscreen: true,
        supportsWebGPU: data.engine === 'babylonjs',
        recommendedBackend: 'webgl2',
      },
      assetLocation: data.assetLocation,
      controls: data.controls,
      categories: data.categories,
      primaryCategory: data.primaryCategory,
      supportedDevices: data.supportedDevices,
      version: data.version,
      status: data.status,
      featured: data.featured,
      trending: data.trending,
    });

    return reply.status(201).send({ game: created });
  });

  app.patch('/api/admin/games/:id', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = UpdateGameSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid game update payload', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    if (data.iframeUrl && !isAllowedGameUrl(data.iframeUrl, env.allowedGameOrigins)) {
      return reply.status(400).send({ error: 'External game URL is not on the domain allowlist' });
    }
    const existing = store.findGameById(id);
    if (!existing) return reply.status(404).send({ error: 'Game not found' });

    const patch: Partial<GameRegistryEntry> = {
      ...data,
      launchConfig: data.iframeUrl
        ? { ...existing.launchConfig, iframeUrl: data.iframeUrl }
        : existing.launchConfig,
    };

    const updated = store.updateGame(id, patch);
    return { game: updated };
  });

  app.post('/api/admin/games/:id/publish', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status } = (req.body as { status?: 'published' | 'draft' }) ?? {};
    const nextStatus = status === 'draft' ? 'draft' : 'published';
    const updated = store.updateGame(id, { status: nextStatus });
    if (!updated) return reply.status(404).send({ error: 'Game not found' });
    return { game: updated };
  });

  app.delete('/api/admin/games/:id', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const deleted = store.deleteGame(id);
    if (!deleted) return reply.status(404).send({ error: 'Game not found' });
    return { ok: true };
  });

  app.post('/api/admin/categories', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const parsed = CreateCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid category payload', details: parsed.error.flatten() });
    }
    if (store.listCategories().some((c) => c.slug === parsed.data.slug)) {
      return reply.status(409).send({ error: 'Category slug already exists' });
    }
    const created = store.createCategory(parsed.data);
    return reply.status(201).send({ category: created });
  });

  app.post('/api/admin/uploads/thumbnail', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const body = req.body as { filename?: string; mimeType?: string; base64Data?: string } | undefined;
    if (!body?.filename || !body?.mimeType || !body?.base64Data) {
      return reply.status(400).send({ error: 'filename, mimeType, and base64Data are required' });
    }
    const rawBuffer = Buffer.from(body.base64Data, 'base64');
    const validation = validateUploadMetadata(body.filename, body.mimeType, rawBuffer.byteLength);
    if (!validation.valid) {
      return reply.status(400).send({ error: validation.error });
    }

    const uploadsDir = resolve(process.cwd(), '.local-db/uploads');
    if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
    const safeName = `${Date.now()}-${body.filename}`;
    writeFileSync(resolve(uploadsDir, safeName), rawBuffer);

    return reply.status(201).send({
      url: `/uploads/${safeName}`,
      sizeBytes: rawBuffer.byteLength,
      storage: env.localDevMode ? 'local-dev' : 'r2-ready',
    });
  });

  app.get('/api/admin/submissions', { preHandler: auth.requireAdmin }, async () => {
    return { submissions: store.listSubmissions() };
  });

  app.patch('/api/admin/submissions/:id', { preHandler: auth.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = UpdateSubmissionStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid submission status update' });
    }
    const updated = store.updateSubmissionStatus(id, parsed.data.status, parsed.data.notes);
    if (!updated) return reply.status(404).send({ error: 'Submission not found' });
    return { submission: updated };
  });

  return app;
}
