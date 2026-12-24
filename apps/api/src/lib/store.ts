import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  CORE_GAME_REGISTRY,
  PLATFORM_CATEGORIES,
  dedupeGamesByCanonicalKey,
  getCanonicalGameKey,
} from '@playgrid/game-registry';
import type {
  AchievementItem,
  AdminAnalytics,
  CategorySummary,
  DeveloperSubmission,
  GameRegistryEntry,
  GameSessionRecord,
  LeaderboardEntry,
  RoomSummary,
  UserProfile,
} from '@playgrid/shared-types';
import { hashPassword } from './auth.js';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface StoredScore {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  score: number;
  verified: boolean;
  source: string;
  achievedAt: string;
}

export interface StoredStoreData {
  users: StoredUser[];
  games: GameRegistryEntry[];
  categories: CategorySummary[];
  sessions: GameSessionRecord[];
  scores: StoredScore[];
  favorites: Array<{ userId: string; gameId: string }>;
  achievements: AchievementItem[];
  userAchievements: Array<{ userId: string; achievementCode: string; unlockedAt: string }>;
  rooms: RoomSummary[];
  submissions: DeveloperSubmission[];
}

function createInitialStoreData(): StoredStoreData {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: 'user-admin-1',
        email: 'admin@playgrid.gg',
        username: 'playgrid_admin',
        displayName: 'Platform Admin',
        avatarUrl: null,
        role: 'admin',
        passwordHash: hashPassword('AdminPlayGrid2026!'),
        createdAt: now,
        stats: {
          gamesPlayed: 42,
          totalPlaytimeSeconds: 18400,
          multiplayerMatches: 12,
          multiplayerWins: 8,
          bestScore: 9820,
        },
      },
      {
        id: 'user-player-1',
        email: 'alex@playgrid.gg',
        username: 'apex_alex',
        displayName: 'Alex Mercer',
        avatarUrl: null,
        role: 'player',
        passwordHash: hashPassword('PlayerPlayGrid2026!'),
        createdAt: now,
        stats: {
          gamesPlayed: 18,
          totalPlaytimeSeconds: 7400,
          multiplayerMatches: 9,
          multiplayerWins: 5,
          bestScore: 9450,
        },
      },
      {
        id: 'user-player-2',
        email: 'kira@playgrid.gg',
        username: 'kira_volt',
        displayName: 'Kira Sato',
        avatarUrl: null,
        role: 'player',
        passwordHash: hashPassword('PlayerPlayGrid2026!'),
        createdAt: now,
        stats: {
          gamesPlayed: 27,
          totalPlaytimeSeconds: 11200,
          multiplayerMatches: 14,
          multiplayerWins: 9,
          bestScore: 11400,
        },
      },
    ],
    games: structuredClone(CORE_GAME_REGISTRY),
    categories: structuredClone(PLATFORM_CATEGORIES),
    sessions: [
      {
        id: 'sess-seed-1',
        userId: 'user-player-1',
        gameId: 'game-apex-circuit-3d',
        gameSlug: 'apex-circuit-3d',
        gameTitle: 'Apex Circuit 3D',
        gameThumbnail: '/thumbnails/apex-circuit-3d.svg',
        startedAt: new Date(Date.now() - 3600_000).toISOString(),
        endedAt: new Date(Date.now() - 3100_000).toISOString(),
        durationSeconds: 500,
        score: 9450,
      },
      {
        id: 'sess-seed-2',
        userId: 'user-player-1',
        gameId: 'game-strike-sector-arena',
        gameSlug: 'strike-sector-arena',
        gameTitle: 'Strike Sector Arena',
        gameThumbnail: '/thumbnails/strike-sector-arena.svg',
        startedAt: new Date(Date.now() - 7200_000).toISOString(),
        endedAt: new Date(Date.now() - 6800_000).toISOString(),
        durationSeconds: 400,
        score: 2400,
      },
    ],
    scores: [
      {
        id: 'score-1',
        userId: 'user-player-2',
        username: 'kira_volt',
        avatarUrl: null,
        gameId: 'game-stratos-runner-3d',
        gameSlug: 'stratos-runner-3d',
        gameTitle: 'Stratos Runner 3D',
        score: 11400,
        verified: true,
        source: 'session',
        achievedAt: new Date(Date.now() - 86400_000).toISOString(),
      },
      {
        id: 'score-2',
        userId: 'user-player-1',
        username: 'apex_alex',
        avatarUrl: null,
        gameId: 'game-apex-circuit-3d',
        gameSlug: 'apex-circuit-3d',
        gameTitle: 'Apex Circuit 3D',
        score: 9450,
        verified: true,
        source: 'session',
        achievedAt: new Date(Date.now() - 43200_000).toISOString(),
      },
      {
        id: 'score-3',
        userId: 'user-admin-1',
        username: 'playgrid_admin',
        avatarUrl: null,
        gameId: 'game-apex-circuit-3d',
        gameSlug: 'apex-circuit-3d',
        gameTitle: 'Apex Circuit 3D',
        score: 8820,
        verified: true,
        source: 'session',
        achievedAt: new Date(Date.now() - 172800_000).toISOString(),
      },
      {
        id: 'score-4',
        userId: 'user-player-2',
        username: 'kira_volt',
        avatarUrl: null,
        gameId: 'game-strike-sector-arena',
        gameSlug: 'strike-sector-arena',
        gameTitle: 'Strike Sector Arena',
        score: 3100,
        verified: true,
        source: 'colyseus',
        achievedAt: new Date(Date.now() - 21600_000).toISOString(),
      },
      {
        id: 'score-5',
        userId: 'user-player-1',
        username: 'apex_alex',
        avatarUrl: null,
        gameId: 'game-strike-sector-arena',
        gameSlug: 'strike-sector-arena',
        gameTitle: 'Strike Sector Arena',
        score: 2400,
        verified: true,
        source: 'colyseus',
        achievedAt: new Date(Date.now() - 10800_000).toISOString(),
      },
    ],
    favorites: [
      { userId: 'user-player-1', gameId: 'game-apex-circuit-3d' },
      { userId: 'user-player-1', gameId: 'game-strike-sector-arena' },
    ],
    achievements: [
      { id: 'ach-1', code: 'FIRST_LAUNCH', title: 'First Ignition', description: 'Play your first game on PlayGrid.', icon: 'Rocket', points: 10 },
      { id: 'ach-2', code: 'SPEED_DEMON', title: 'Apex Lap', description: 'Complete a race in Apex Circuit 3D.', icon: 'Gauge', points: 25 },
      { id: 'ach-3', code: 'RUNNER_1000', title: 'Stratos Sprinter', description: 'Score 1,000+ in Stratos Runner 3D.', icon: 'Zap', points: 25 },
      { id: 'ach-4', code: 'ARENA_CHAMP', title: 'Arena Victor', description: 'Win a match in Strike Sector Arena.', icon: 'Swords', points: 50 },
    ],
    userAchievements: [
      { userId: 'user-player-1', achievementCode: 'FIRST_LAUNCH', unlockedAt: now },
      { userId: 'user-player-1', achievementCode: 'SPEED_DEMON', unlockedAt: now },
    ],
    rooms: [],
    submissions: [
      {
        id: 'sub-1',
        developerName: 'Kinetix Indie Lab',
        developerEmail: 'hello@kinetixlab.dev',
        gameTitle: 'Solar Drift Velocity',
        gameSlug: 'solar-drift-velocity',
        engine: 'babylonjs',
        assetUrl: 'https://cdn.playgrid.gg/submissions/solar-drift/index.html',
        licenseType: 'Commercial Revenue Share 70/30',
        status: 'pending',
        notes: 'Submitted WebGL2 GLB bundle for QA review.',
        submittedAt: now,
      },
    ],
  };
}

export class LocalDataStore {
  private readonly filePath: string;
  private data: StoredStoreData;

  constructor(filePath: string) {
    this.filePath = resolve(filePath);
    if (existsSync(this.filePath)) {
      try {
        const raw = readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(raw) as StoredStoreData;
        this.migrateDuplicateGames();
        this.syncCoreRegistryGames();
      } catch {
        this.data = createInitialStoreData();
        this.persist();
      }
    } else {
      this.data = createInitialStoreData();
      this.persist();
    }
  }

  /**
   * Ensures new entries from CORE_GAME_REGISTRY are added cleanly when loading
   * an existing local store file without ever introducing bundle duplicates.
   */
  public syncCoreRegistryGames(): number {
    const existingIds = new Set(this.data.games.map((g) => g.id));
    const existingSlugs = new Set(this.data.games.map((g) => g.slug));
    const existingKeys = new Set(this.data.games.map((g) => getCanonicalGameKey(g)));
    let changed = 0;

    for (const coreGame of CORE_GAME_REGISTRY) {
      const key = getCanonicalGameKey(coreGame);
      const existingIdx = this.data.games.findIndex(
        (g) => g.id === coreGame.id || g.slug === coreGame.slug || getCanonicalGameKey(g) === key
      );
      if (existingIdx !== -1) {
        const cur = this.data.games[existingIdx];
        if (
          cur.thumbnail !== coreGame.thumbnail ||
          cur.assetLocation !== coreGame.assetLocation ||
          cur.categories.join(',') !== coreGame.categories.join(',') ||
          cur.status !== coreGame.status ||
          cur.title !== coreGame.title ||
          cur.shortDescription !== coreGame.shortDescription ||
          Boolean(cur.featured) !== Boolean(coreGame.featured) ||
          Boolean(cur.trending) !== Boolean(coreGame.trending)
        ) {
          this.data.games[existingIdx] = {
            ...structuredClone(coreGame),
            playCount: Math.max(cur.playCount, coreGame.playCount),
          };
          changed += 1;
        }
        continue;
      }
      if (existingIds.has(coreGame.id) || existingSlugs.has(coreGame.slug) || existingKeys.has(key)) {
        continue;
      }
      this.data.games.push(structuredClone(coreGame));
      existingIds.add(coreGame.id);
      existingSlugs.add(coreGame.slug);
      existingKeys.add(key);
      changed += 1;
    }
    if (changed > 0) {
      this.persist();
    }
    return changed;
  }

  /**
   * Idempotently merges duplicate game records sharing the same canonical runtime bundle
   * (e.g. legacy "neon-canyon-drift" / "game-drift-horizon-2" -> "apex-circuit-3d")
   * while migrating sessions, scores, favorites, and play counts safely.
   */
  public migrateDuplicateGames(): { removedCount: number; migratedSessions: number; migratedScores: number; migratedFavorites: number } {
    const groups = new Map<string, GameRegistryEntry[]>();
    for (const g of this.data.games) {
      const key = getCanonicalGameKey(g);
      const list = groups.get(key) ?? [];
      list.push(g);
      groups.set(key, list);
    }

    let removedCount = 0;
    let migratedSessions = 0;
    let migratedScores = 0;
    let migratedFavorites = 0;
    const dupToCanonical = new Map<string, GameRegistryEntry>();
    const keptGames: GameRegistryEntry[] = [];

    for (const list of groups.values()) {
      if (list.length === 1) {
        keptGames.push(list[0]);
        continue;
      }
      // Pick canonical record: featured > higher playCount > earlier createdAt
      const sorted = [...list].sort((a, b) => {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        if (a.playCount !== b.playCount) return b.playCount - a.playCount;
        return a.createdAt.localeCompare(b.createdAt);
      });
      const canonical = sorted[0];
      for (let i = 1; i < sorted.length; i++) {
        const dup = sorted[i];
        canonical.playCount += dup.playCount;
        dupToCanonical.set(dup.id, canonical);
        dupToCanonical.set(dup.slug, canonical);
        removedCount += 1;
      }
      keptGames.push(canonical);
    }

    if (removedCount === 0) {
      return { removedCount: 0, migratedSessions: 0, migratedScores: 0, migratedFavorites: 0 };
    }

    for (const sess of this.data.sessions) {
      const target = dupToCanonical.get(sess.gameId) ?? dupToCanonical.get(sess.gameSlug);
      if (target) {
        sess.gameId = target.id;
        sess.gameSlug = target.slug;
        sess.gameTitle = target.title;
        sess.gameThumbnail = target.thumbnail;
        migratedSessions += 1;
      }
    }

    for (const sc of this.data.scores) {
      const target = dupToCanonical.get(sc.gameId) ?? dupToCanonical.get(sc.gameSlug);
      if (target) {
        sc.gameId = target.id;
        sc.gameSlug = target.slug;
        sc.gameTitle = target.title;
        migratedScores += 1;
      }
    }

    const favSeen = new Set<string>();
    const nextFavs: Array<{ userId: string; gameId: string }> = [];
    for (const fav of this.data.favorites) {
      const target = dupToCanonical.get(fav.gameId);
      const finalGameId = target ? target.id : fav.gameId;
      if (target) migratedFavorites += 1;
      const key = `${fav.userId}:${finalGameId}`;
      if (!favSeen.has(key)) {
        favSeen.add(key);
        nextFavs.push({ userId: fav.userId, gameId: finalGameId });
      }
    }

    this.data.games = keptGames;
    this.data.favorites = nextFavs;
    this.persist();
    console.log(
      `[PlayGrid Store Migration] Removed ${removedCount} duplicate game(s); migrated ${migratedSessions} session(s), ${migratedScores} score(s), ${migratedFavorites} favorite(s).`
    );
    return { removedCount, migratedSessions, migratedScores, migratedFavorites };
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  public getUsers(): StoredUser[] {
    return this.data.users;
  }

  public findUserByEmail(email: string): StoredUser | undefined {
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  public findUserById(id: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public findUserByUsername(username: string): StoredUser | undefined {
    return this.data.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  }

  public createUser(user: Omit<StoredUser, 'id' | 'createdAt' | 'stats'>): StoredUser {
    const created: StoredUser = {
      ...user,
      id: `user-${randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      stats: {
        gamesPlayed: 0,
        totalPlaytimeSeconds: 0,
        multiplayerMatches: 0,
        multiplayerWins: 0,
        bestScore: 0,
      },
    };
    this.data.users.push(created);
    this.persist();
    return created;
  }

  public listGames(includeUnpublished = false): GameRegistryEntry[] {
    return includeUnpublished
      ? [...this.data.games]
      : dedupeGamesByCanonicalKey(this.data.games.filter((g) => g.status === 'published'));
  }

  public findGameBySlug(slug: string): GameRegistryEntry | undefined {
    return this.data.games.find((g) => g.slug === slug);
  }

  public findGameById(id: string): GameRegistryEntry | undefined {
    return this.data.games.find((g) => g.id === id);
  }

  public createGame(input: Omit<GameRegistryEntry, 'id' | 'createdAt' | 'playCount' | 'rating'>): GameRegistryEntry {
    const created: GameRegistryEntry = {
      ...input,
      id: `game-${randomUUID().slice(0, 8)}`,
      rating: 4.5,
      playCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.data.games.unshift(created);
    this.persist();
    return created;
  }

  public updateGame(id: string, patch: Partial<GameRegistryEntry>): GameRegistryEntry | null {
    const idx = this.data.games.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    this.data.games[idx] = { ...this.data.games[idx], ...patch };
    this.persist();
    return this.data.games[idx];
  }

  public deleteGame(id: string): boolean {
    const before = this.data.games.length;
    this.data.games = this.data.games.filter((g) => g.id !== id);
    if (this.data.games.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public listCategories(): CategorySummary[] {
    const counts = new Map<string, number>();
    for (const g of this.listGames(false)) {
      for (const c of g.categories) {
        counts.set(c, (counts.get(c) ?? 0) + 1);
      }
    }
    return this.data.categories.map((c) => ({
      ...c,
      gameCount: counts.get(c.slug) ?? 0,
    }));
  }

  public createCategory(input: Omit<CategorySummary, 'id'>): CategorySummary {
    const created: CategorySummary = {
      ...input,
      id: `cat-${randomUUID().slice(0, 8)}`,
    };
    this.data.categories.push(created);
    this.persist();
    return created;
  }

  public startSession(userId: string, game: GameRegistryEntry): GameSessionRecord {
    const session: GameSessionRecord = {
      id: `sess-${randomUUID().slice(0, 10)}`,
      userId,
      gameId: game.id,
      gameSlug: game.slug,
      gameTitle: game.title,
      gameThumbnail: game.thumbnail,
      startedAt: new Date().toISOString(),
      durationSeconds: 0,
    };
    this.data.sessions.unshift(session);
    game.playCount += 1;
    const user = this.findUserById(userId);
    if (user) {
      user.stats.gamesPlayed += 1;
    }
    this.unlockAchievement(userId, 'FIRST_LAUNCH');
    this.persist();
    return session;
  }

  public endSession(sessionId: string, durationSeconds: number, score?: number): GameSessionRecord | null {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return null;
    session.endedAt = new Date().toISOString();
    session.durationSeconds = durationSeconds;
    if (typeof score === 'number') {
      session.score = score;
    }
    const user = this.findUserById(session.userId);
    if (user) {
      user.stats.totalPlaytimeSeconds += durationSeconds;
    }
    this.persist();
    return session;
  }

  public getUserSessions(userId: string, limit = 15): GameSessionRecord[] {
    return this.data.sessions.filter((s) => s.userId === userId).slice(0, limit);
  }

  public getUserFavorites(userId: string): GameRegistryEntry[] {
    const ids = new Set(this.data.favorites.filter((f) => f.userId === userId).map((f) => f.gameId));
    return this.data.games.filter((g) => ids.has(g.id) && g.status === 'published');
  }

  public addFavorite(userId: string, gameId: string): void {
    const exists = this.data.favorites.some((f) => f.userId === userId && f.gameId === gameId);
    if (!exists) {
      this.data.favorites.push({ userId, gameId });
      this.persist();
    }
  }

  public removeFavorite(userId: string, gameId: string): void {
    this.data.favorites = this.data.favorites.filter((f) => !(f.userId === userId && f.gameId === gameId));
    this.persist();
  }

  public getUserAchievements(userId: string): AchievementItem[] {
    const unlockedMap = new Map(
      this.data.userAchievements
        .filter((ua) => ua.userId === userId)
        .map((ua) => [ua.achievementCode, ua.unlockedAt])
    );
    return this.data.achievements.map((ach) => ({
      ...ach,
      unlockedAt: unlockedMap.get(ach.code),
    }));
  }

  public unlockAchievement(userId: string, code: string): void {
    const exists = this.data.userAchievements.some((ua) => ua.userId === userId && ua.achievementCode === code);
    if (!exists) {
      this.data.userAchievements.push({
        userId,
        achievementCode: code,
        unlockedAt: new Date().toISOString(),
      });
    }
  }

  public recordScore(params: {
    userId: string;
    game: GameRegistryEntry;
    score: number;
    verified: boolean;
    source: string;
  }): StoredScore {
    const user = this.findUserById(params.userId);
    const entry: StoredScore = {
      id: `score-${randomUUID().slice(0, 10)}`,
      userId: params.userId,
      username: user?.username ?? 'guest',
      avatarUrl: user?.avatarUrl ?? null,
      gameId: params.game.id,
      gameSlug: params.game.slug,
      gameTitle: params.game.title,
      score: params.score,
      verified: params.verified,
      source: params.source,
      achievedAt: new Date().toISOString(),
    };
    this.data.scores.push(entry);
    if (user && params.score > user.stats.bestScore) {
      user.stats.bestScore = params.score;
    }
    if (params.game.slug === 'stratos-runner-3d' && params.score >= 1000) {
      this.unlockAchievement(params.userId, 'RUNNER_1000');
    }
    if (params.game.slug === 'apex-circuit-3d' && params.score > 0) {
      this.unlockAchievement(params.userId, 'SPEED_DEMON');
    }
    this.persist();
    return entry;
  }

  public getLeaderboard(period: 'global' | 'weekly' | 'monthly', gameSlug?: string, limit = 25): LeaderboardEntry[] {
    const now = Date.now();
    const cutoff =
      period === 'weekly'
        ? now - 7 * 86400_000
        : period === 'monthly'
          ? now - 30 * 86400_000
          : 0;

    const filtered = this.data.scores.filter((s) => {
      if (gameSlug && s.gameSlug !== gameSlug) return false;
      if (cutoff > 0 && new Date(s.achievedAt).getTime() < cutoff) return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => b.score - a.score).slice(0, limit);
    return sorted.map((s, idx) => ({
      rank: idx + 1,
      userId: s.userId,
      username: s.username,
      avatarUrl: s.avatarUrl,
      gameId: s.gameId,
      gameTitle: s.gameTitle,
      gameSlug: s.gameSlug,
      score: s.score,
      verified: s.verified,
      achievedAt: s.achievedAt,
    }));
  }

  public getUserBestScores(userId: string): LeaderboardEntry[] {
    const byGame = new Map<string, StoredScore>();
    for (const s of this.data.scores) {
      if (s.userId !== userId) continue;
      const prev = byGame.get(s.gameId);
      if (!prev || s.score > prev.score) {
        byGame.set(s.gameId, s);
      }
    }
    return Array.from(byGame.values())
      .sort((a, b) => b.score - a.score)
      .map((s, idx) => ({
        rank: idx + 1,
        userId: s.userId,
        username: s.username,
        avatarUrl: s.avatarUrl,
        gameId: s.gameId,
        gameTitle: s.gameTitle,
        gameSlug: s.gameSlug,
        score: s.score,
        verified: s.verified,
        achievedAt: s.achievedAt,
      }));
  }

  public upsertRoom(room: RoomSummary): RoomSummary {
    const idx = this.data.rooms.findIndex((r) => r.roomCode === room.roomCode);
    if (idx === -1) {
      this.data.rooms.unshift(room);
    } else {
      this.data.rooms[idx] = room;
    }
    this.data.rooms = this.data.rooms.slice(0, 50);
    this.persist();
    return room;
  }

  public findRoomByCode(roomCode: string): RoomSummary | undefined {
    return this.data.rooms.find((r) => r.roomCode.toUpperCase() === roomCode.toUpperCase());
  }

  public listSubmissions(): DeveloperSubmission[] {
    return this.data.submissions;
  }

  public createSubmission(sub: Omit<DeveloperSubmission, 'id' | 'status' | 'submittedAt'>): DeveloperSubmission {
    const created: DeveloperSubmission = {
      ...sub,
      id: `sub-${randomUUID().slice(0, 8)}`,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    };
    this.data.submissions.unshift(created);
    this.persist();
    return created;
  }

  public updateSubmissionStatus(
    id: string,
    status: 'pending' | 'approved' | 'rejected',
    notes?: string
  ): DeveloperSubmission | null {
    const sub = this.data.submissions.find((s) => s.id === id);
    if (!sub) return null;
    sub.status = status;
    if (notes !== undefined) sub.notes = notes;
    this.persist();
    return sub;
  }

  public getAnalytics(): AdminAnalytics {
    const publishedGames = this.data.games.filter((g) => g.status === 'published');
    const activeRooms = this.data.rooms.filter((r) => r.status !== 'finished');
    const activePlayers = activeRooms.reduce((sum, r) => sum + r.playerCount, 0);
    const popularGames = [...this.data.games]
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 5)
      .map((g) => ({
        id: g.id,
        title: g.title,
        slug: g.slug,
        playCount: g.playCount,
        rating: g.rating,
      }));

    return {
      totalUsers: this.data.users.length,
      totalGames: this.data.games.length,
      publishedGames: publishedGames.length,
      totalSessions: this.data.sessions.length,
      activePlayers,
      activeMultiplayerRooms: activeRooms.length,
      popularGames,
      recentRooms: this.data.rooms.slice(0, 10),
    };
  }
}
