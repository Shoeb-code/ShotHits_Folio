import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const nodeEnv =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.NODE_ENV ?? 'production';

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
}

export * from '@prisma/client';
