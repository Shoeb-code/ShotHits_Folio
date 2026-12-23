export type GameEngine = 'babylonjs' | 'threejs' | 'phaser3' | 'html5' | 'unity-webgl';

export type GameDimension = '2d' | '3d';

export type PlayerMode = 'singleplayer' | 'multiplayer' | 'both';

export type GameStatus = 'draft' | 'published' | 'archived' | 'maintenance';

export type UserRole = 'player' | 'developer' | 'admin';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GraphicsBackend = 'webgl2' | 'webgpu';

export interface ControlBinding {
  action: string;
  keys: string[];
  touchLabel?: string;
}

export interface MultiplayerConfig {
  roomName: string;
  minPlayers: number;
  maxPlayers: number;
  supportsPrivateRooms: boolean;
  supportsMatchmaking: boolean;
  tickRateHz: number;
  matchDurationSeconds: number;
}

export interface LaunchConfig {
  entryModule?: string;
  iframeUrl?: string;
  allowFullscreen: boolean;
  aspectRatio?: string;
  recommendedBackend?: GraphicsBackend;
  supportsWebGPU?: boolean;
  sandboxPermissions?: string[];
}

export interface GameRegistryEntry {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  instructions: string;
  thumbnail: string;
  bannerImage?: string;
  engine: GameEngine;
  gameType: GameDimension;
  playerMode: PlayerMode;
  launchConfig: LaunchConfig;
  assetLocation: string;
  controls: ControlBinding[];
  categories: string[];
  primaryCategory: string;
  supportedDevices: ('desktop' | 'mobile' | 'tablet')[];
  multiplayerConfig?: MultiplayerConfig;
  version: string;
  status: GameStatus;
  featured?: boolean;
  trending?: boolean;
  rating: number;
  playCount: number;
  createdAt: string;
}

export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  gameCount?: number;
}

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
  stats: {
    gamesPlayed: number;
    totalPlaytimeSeconds: number;
    multiplayerMatches: number;
    multiplayerWins: number;
    bestScore: number;
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  gameId: string;
  gameTitle: string;
  gameSlug: string;
  score: number;
  verified: boolean;
  achievedAt: string;
}

export interface AchievementItem {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  points: number;
  unlockedAt?: string;
}

export interface GameSessionRecord {
  id: string;
  userId: string;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  gameThumbnail: string;
  startedAt: string;
  endedAt?: string;
  durationSeconds: number;
  score?: number;
}

export interface RoomSummary {
  roomId: string;
  roomCode: string;
  gameSlug: string;
  hostUsername: string;
  isPrivate: boolean;
  status: 'waiting' | 'in_progress' | 'finished';
  playerCount: number;
  maxPlayers: number;
  createdAt: string;
}

export interface DeveloperSubmission {
  id: string;
  developerName: string;
  developerEmail: string;
  gameTitle: string;
  gameSlug: string;
  engine: GameEngine;
  assetUrl: string;
  licenseType: string;
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
  submittedAt: string;
}

export interface AdminAnalytics {
  totalUsers: number;
  totalGames: number;
  publishedGames: number;
  totalSessions: number;
  activePlayers: number;
  activeMultiplayerRooms: number;
  popularGames: Array<{
    id: string;
    title: string;
    slug: string;
    playCount: number;
    rating: number;
  }>;
  recentRooms: RoomSummary[];
}
