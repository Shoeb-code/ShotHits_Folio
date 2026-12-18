import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { UserRole } from '@playgrid/shared-types';
import { createClient } from '@supabase/supabase-js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiEnv } from '../config/env.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  username: string;
  role: UserRole;
  exp: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthTokenPayload;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8');
}

export function signToken(payload: Omit<AuthTokenPayload, 'exp'>, secret: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest();
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

export function verifyLocalToken(token: string, secret: string): AuthTokenPayload | null {
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const [header, body, sig] = segments;
  const expected = base64UrlEncode(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function extractBearerOrCookieToken(req: FastifyRequest): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.playgrid_token;
  return cookieToken ?? null;
}

export function createAuthMiddleware(env: ApiEnv) {
  const supabase =
    env.supabaseUrl && env.supabaseServiceRoleKey
      ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey)
      : null;

  async function resolveUser(req: FastifyRequest): Promise<AuthTokenPayload | null> {
    const token = extractBearerOrCookieToken(req);
    if (!token) return null;

    const localPayload = verifyLocalToken(token, env.jwtSecret);
    if (localPayload) return localPayload;

    if (supabase) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data.user) {
        const meta = data.user.user_metadata as Record<string, string> | undefined;
        return {
          sub: data.user.id,
          email: data.user.email ?? '',
          username: meta?.username ?? (data.user.email?.split('@')[0] ?? 'player'),
          role: (meta?.role as UserRole) ?? 'player',
          exp: Math.floor(Date.now() / 1000) + 3600,
        };
      }
    }
    return null;
  }

  async function optionalAuth(req: FastifyRequest): Promise<void> {
    const user = await resolveUser(req);
    if (user) {
      req.authUser = user;
    }
  }

  async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = await resolveUser(req);
    if (!user) {
      await reply.status(401).send({ error: 'Authentication required' });
      return;
    }
    req.authUser = user;
  }

  async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = await resolveUser(req);
    if (!user) {
      await reply.status(401).send({ error: 'Authentication required' });
      return;
    }
    if (user.role !== 'admin') {
      await reply.status(403).send({ error: 'Admin privileges required' });
      return;
    }
    req.authUser = user;
  }

  return { optionalAuth, requireAuth, requireAdmin };
}
