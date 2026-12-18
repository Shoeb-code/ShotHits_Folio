# PlayGrid Deployment & Free-Tier Infrastructure Guide

## Zero-Budget / Free-Tier Stack

| Component | Recommended Host | Free-Tier Constraints |
|---|---|---|
| Frontend (`apps/web`) | Cloudflare Pages / Vercel | Unlimited static/edge bandwidth on Cloudflare Pages; configure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_COLYSEUS_URL`. |
| PostgreSQL + Auth | Supabase Free | 500 MB database, 50,000 MAUs, 2 paused-after-inactivity projects. Run Prisma migrations via `DIRECT_URL`. |
| Game Assets (GLB/Textures) | Cloudflare R2 + CDN | 10 GB storage, 10M Class B reads/month free, zero egress fees. |
| API & Multiplayer (`apps/api`, `apps/multiplayer`) | Oracle Cloud Always Free VM (ARM Ampere / E2.1.Micro) or Docker host | Subject to regional VM capacity; run behind Nginx reverse proxy (`infrastructure/nginx/nginx.conf`) with TLS (Certbot / Cloudflare Proxied DNS). |

## Docker Deployment

```bash
cp .env.example .env
docker compose -f infrastructure/docker/docker-compose.yml up --build -d
```

## Database Migration & Seeding

```bash
pnpm --filter @playgrid/database db:generate
pnpm --filter @playgrid/database db:migrate
pnpm --filter @playgrid/database db:seed
```
