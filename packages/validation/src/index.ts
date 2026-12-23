import { z } from 'zod';

export const GameEngineSchema = z.enum(['babylonjs', 'threejs', 'phaser3', 'html5', 'unity-webgl']);
export const GameDimensionSchema = z.enum(['2d', '3d']);
export const PlayerModeSchema = z.enum(['singleplayer', 'multiplayer', 'both']);
export const GameStatusSchema = z.enum(['draft', 'published', 'archived', 'maintenance']);

export const RegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username may only contain letters, numbers, underscores, and hyphens'),
  displayName: z.string().min(2).max(40).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email().max(255),
});

export const GameQuerySchema = z.object({
  search: z.string().max(100).optional(),
  category: z.string().max(64).optional(),
  playerMode: z.enum(['singleplayer', 'multiplayer', 'all']).optional(),
  gameType: z.enum(['2d', '3d', 'all']).optional(),
  sort: z.enum(['popular', 'recent', 'most_played', 'rating']).optional().default('popular'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(60).optional().default(20),
  includeUnpublished: z.coerce.boolean().optional().default(false),
});

export const ControlBindingSchema = z.object({
  action: z.string().min(1).max(60),
  keys: z.array(z.string().min(1).max(32)).min(1).max(6),
  touchLabel: z.string().max(24).optional(),
});

export const CreateGameSchema = z.object({
  title: z.string().min(2).max(80),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  shortDescription: z.string().min(10).max(180),
  description: z.string().min(20).max(4000),
  instructions: z.string().min(5).max(2000),
  thumbnail: z.string().min(1).max(500),
  bannerImage: z.string().max(500).optional(),
  engine: GameEngineSchema,
  gameType: GameDimensionSchema,
  playerMode: PlayerModeSchema,
  assetLocation: z.string().min(1).max(500),
  iframeUrl: z.string().max(500).optional(),
  categories: z.array(z.string().min(1).max(64)).min(1).max(6),
  primaryCategory: z.string().min(1).max(64),
  controls: z.array(ControlBindingSchema).min(1).max(16),
  supportedDevices: z.array(z.enum(['desktop', 'mobile', 'tablet'])).min(1),
  version: z.string().min(1).max(32).default('1.0.0'),
  status: GameStatusSchema.default('draft'),
  featured: z.boolean().optional().default(false),
  trending: z.boolean().optional().default(false),
});

export const UpdateGameSchema = CreateGameSchema.partial();

export const CreateCategorySchema = z.object({
  name: z.string().min(2).max(50),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().min(5).max(300),
  icon: z.string().min(1).max(40).default('Gamepad2'),
});

export const StartSessionSchema = z.object({
  gameSlug: z.string().min(1).max(80),
});

export const EndSessionSchema = z.object({
  sessionId: z.string().min(1).max(120),
  durationSeconds: z.number().int().min(0).max(86400),
  score: z.number().int().min(0).max(10_000_000).optional(),
});

export const SubmitScoreSchema = z.object({
  gameSlug: z.string().min(1).max(80),
  score: z.number().int().min(0).max(10_000_000),
  sessionId: z.string().min(1).max(120).optional(),
  metadata: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const LeaderboardQuerySchema = z.object({
  period: z.enum(['global', 'weekly', 'monthly']).optional().default('global'),
  gameSlug: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const CreateRoomSchema = z.object({
  gameSlug: z.string().min(1).max(80),
  isPrivate: z.boolean().default(false),
  maxPlayers: z.number().int().min(2).max(16).optional(),
});

export const JoinRoomCodeSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'Room code must be 6 alphanumeric characters'),
});

export const DeveloperSubmissionSchema = z.object({
  developerName: z.string().min(2).max(80),
  developerEmail: z.string().email().max(255),
  gameTitle: z.string().min(2).max(80),
  gameSlug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/),
  engine: GameEngineSchema,
  assetUrl: z.string().url().max(500),
  licenseType: z.string().min(2).max(80),
  notes: z.string().max(1000).optional(),
});

export const UpdateSubmissionStatusSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
  notes: z.string().max(1000).optional(),
});

/**
 * Validates that an external HTML5 game URL belongs to the explicit origin allowlist
 * or is a relative internal path under /external-games/.
 */
export function isAllowedGameUrl(urlString: string, allowedOrigins: string[]): boolean {
  if (urlString.startsWith('/external-games/')) {
    return !urlString.includes('..');
  }
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return false;
    }
    return allowedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

export function validateUploadMetadata(filename: string, mimeType: string, sizeBytes: number): { valid: boolean; error?: string } {
  const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!allowedMime.includes(mimeType)) {
    return { valid: false, error: 'Unsupported image format. Allowed: PNG, JPEG, WebP, SVG.' };
  }
  if (sizeBytes <= 0 || sizeBytes > 5 * 1024 * 1024) {
    return { valid: false, error: 'File size must be between 1 byte and 5 MB.' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return { valid: false, error: 'Filename contains disallowed characters.' };
  }
  return { valid: true };
}
