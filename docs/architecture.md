# PlayGrid Architecture

## System Separation

PlayGrid separates the platform into four independently deployable layers inside a pnpm + Turborepo monorepo:

1. **Web Frontend (`apps/web`, `apps/admin`)**
   - Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Framer Motion, Zustand, TanStack Query.
   - Never bundles every game up front: `/play/[slug]` uses dynamic `import()` via `@playgrid/game-sdk` `GameLoader`.

2. **Reusable Game Runtime & Games (`packages/game-sdk`, `packages/game-registry`, `games/*`)**
   - Supports Babylon.js 3D (`games/racing-3d`, `games/endless-runner`), Phaser 3 2D (`games/multiplayer-arena`), sandboxed external HTML5 (`ExternalHtml5GameRuntime` with origin allowlisting), and future Unity WebGL (`UnityWebGLStubRuntime`).
   - Enforces a unified lifecycle (`init`, `start`, `pause`, `resume`, `restart`, `dispose`) so leaving `/play/[slug]` tears down WebGL/WebGPU contexts, animation loops, event listeners, Web Audio contexts, and Colyseus WebSocket rooms.

3. **Backend API (`apps/api`)**
   - Fastify + TypeScript + Zod validation (`@playgrid/validation`) + Prisma (`@playgrid/database`).
   - Handles authentication (Supabase Auth JWT or local dev HMAC-JWT), game catalog, sessions, leaderboards, favorites, developer submissions, and admin CRUD.
   - Security: Helmet headers, CORS allowlist, per-route rate limiting, strict admin role checks, external URL domain allowlisting, and server-verified score ingestion.

4. **Authoritative Multiplayer Server (`apps/multiplayer`)**
   - Colyseus + WebSocketTransport running `ArenaRoom`.
   - Server-authoritative 30Hz physics, projectile simulation, collision detection, rate-limited firing/dashing, 6-character private room codes, public matchmaking, and 15-second disconnect reconnection window.
   - Match results are persisted via `POST /api/rooms/internal-result` using `INTERNAL_SERVICE_SECRET` rather than trusting client-reported scores.
