# PlayGrid Testing Strategy

## Automated Test Suites

Run all workspace unit and integration tests:

```bash
pnpm test
```

### Coverage Areas

1. **Game Registry & SDK Tests (`packages/game-sdk`, `packages/game-registry`)**
   - Registry completeness, unique slugs/IDs, engine metadata.
   - `GameLoader` lazy resolution, single active instance guarantee, external HTML5 URL allowlist enforcement, and clean `disposeActive()` lifecycle verification.
2. **Backend API Integration Tests (`apps/api`)**
   - Auth registration, login, duplicate checks, invalid credentials, protected `/api/profile` & `/api/admin/*` authorization boundaries (401/403).
   - Game discovery filtering, pagination, session tracking, score verification (rejecting client-forged multiplayer scores), and admin CRUD + upload validation.
3. **Multiplayer Room & WebSocket Tests (`apps/multiplayer`)**
   - Real Colyseus server boot, WebSocket connection, `ArenaRoom` state initialization, player movement/firing synchronization between two real clients, private room code lookup, and clean disconnect handling.
4. **Browser & E2E Verification**
   - Homepage, Discovery filters, Category routing, Game Details, `/play/[slug]` runtime lifecycle (load, start, keyboard controls, pause/resume, restart, exit disposal), Login/Profile, and Admin Dashboard.
