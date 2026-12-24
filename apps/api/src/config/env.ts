export interface ApiEnv {
  port: number;
  host: string;
  jwtSecret: string;
  internalServiceSecret: string;
  corsOrigins: string[];
  allowedGameOrigins: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  databaseUrl: string;
  localDevMode: boolean;
  localDbPath: string;
}

export function loadEnv(): ApiEnv {
  const supabaseUrl = process.env.SUPABASE_URL ?? '';
  const databaseUrl = process.env.DATABASE_URL ?? '';
  const explicitLocal = process.env.LOCAL_DEV_MODE === 'true';

  return {
    port: Number(process.env.API_PORT ?? 4000),
    host: process.env.API_HOST ?? '0.0.0.0',
    jwtSecret: process.env.JWT_SECRET ?? 'dev-local-jwt-secret-change-me-in-production-32chars',
    internalServiceSecret: process.env.INTERNAL_SERVICE_SECRET ?? 'dev-internal-service-secret-change-me',
    corsOrigins: (
      process.env.CORS_ORIGIN ??
      'http://localhost:3000,http://localhost:3001,http://localhost:3005,http://localhost:3006'
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    allowedGameOrigins: (
      process.env.ALLOWED_GAME_ORIGINS ??
      'http://localhost:3000,http://localhost:3005,https://cdn.playgrid.gg'
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    supabaseUrl,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    databaseUrl,
    localDevMode: explicitLocal || !databaseUrl || !supabaseUrl,
    localDbPath: process.env.LOCAL_DB_PATH ?? '.local-db/playgrid-store.json',
  };
}
