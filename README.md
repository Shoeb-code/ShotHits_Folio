# PlayGrid — Browser-Based Online Gaming Platform

A modular, production-oriented browser gaming platform built with **Next.js App Router**, **Babylon.js** (3D), **Phaser 3** (2D), **Fastify**, **Colyseus** (authoritative real-time multiplayer), and **Prisma / PostgreSQL / Supabase**.

## Monorepo Structure

```text
apps/
  web/           # Next.js 15 frontend & reusable game player (/play/[slug])
  admin/         # Standalone admin console (port 3001)
  api/           # Fastify REST API (port 4000)
  multiplayer/   # Colyseus WebSocket multiplayer server (port 2567)
games/
  racing-3d/         # Apex Circuit 3D (Babylon.js)
  endless-runner/    # Stratos Runner 3D (Babylon.js)
  multiplayer-arena/ # Strike Sector Arena (Phaser 3 + Colyseus)
packages/
  shared-types/  # Shared TypeScript contracts
  validation/    # Zod schemas & external URL allowlisting
  database/      # PostgreSQL Prisma schema, migrations, seed
  game-sdk/      # GameLoader, lifecycle interfaces, WebGPU/WebGL2 perf monitor, audio
  game-registry/ # Central game metadata & category definitions
  ui/            # Reusable dark-mode design system components
infrastructure/
  docker/        # Dockerfiles & docker-compose.yml
  nginx/         # Reverse proxy with WebSocket upgrade support
docs/            # Architecture, deployment, and testing documentation
```

## Running Locally

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   > By default `LOCAL_DEV_MODE="true"` enables a persistent file-backed repository (`.local-db/playgrid-store.json`) and local HMAC JWT auth so every feature runs immediately without external Supabase/PostgreSQL credentials. To connect PostgreSQL/Supabase, set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `LOCAL_DEV_MODE="false"`.

3. **Run individual services:**
   - **Backend API (`http://localhost:4000`):**
     ```bash
     pnpm --filter @playgrid/api dev
     ```
   - **Colyseus Multiplayer Server (`ws://localhost:2567`):**
     ```bash
     pnpm --filter @playgrid/multiplayer dev
     ```
   - **Next.js Web Frontend (`http://localhost:3000`):**
     ```bash
     pnpm --filter @playgrid/web dev
     ```
   - **Standalone Admin Console (`http://localhost:3001`):**
     ```bash
     pnpm --filter @playgrid/admin dev
     ```
   - Or run all via Turborepo:
     ```bash
     pnpm dev
     ```

## Verification & Tests

```bash
pnpm typecheck
pnpm test
pnpm build
```
