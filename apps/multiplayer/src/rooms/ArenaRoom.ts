import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import colyseusPkg, { type Client } from 'colyseus';
const { Room } = colyseusPkg;
import { z } from 'zod';
import { ArenaState, PlayerState, ProjectileState } from './ArenaState.js';

const InputSchema = z.object({
  moveX: z.number().min(-1).max(1),
  moveY: z.number().min(-1).max(1),
  angle: z.number().min(-Math.PI * 2).max(Math.PI * 2),
  fire: z.boolean().optional(),
  dash: z.boolean().optional(),
});

const JoinOptionsSchema = z.object({
  username: z.string().min(2).max(24).optional(),
  isPrivate: z.boolean().optional(),
  roomCode: z.string().max(10).optional(),
  token: z.string().optional(),
  matchDurationSeconds: z.number().int().min(20).max(300).optional(),
});

const PLAYER_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#38bdf8', '#a855f7', '#fb7185', '#14b8a6'];

const ARENA_OBSTACLES = [
  { x: 300, y: 210, w: 100, h: 100 },
  { x: 800, y: 210, w: 100, h: 100 },
  { x: 300, y: 460, w: 100, h: 100 },
  { x: 800, y: 460, w: 100, h: 100 },
  { x: 560, y: 340, w: 80, h: 80 },
];

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return code;
}

function verifyJwtIfPresent(token: string | undefined, secret: string): { username?: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, sig] = parts;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${h}.${b}`).digest())
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  const a = Buffer.from(sig);
  const c = Buffer.from(expected);
  if (a.length !== c.length || !timingSafeEqual(a, c)) return null;
  try {
    const padded = b + '='.repeat((4 - (b.length % 4)) % 4);
    const payload = JSON.parse(Buffer.from(padded.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8'));
    return { username: payload.username };
  } catch {
    return null;
  }
}

interface InternalPlayerInput {
  moveX: number;
  moveY: number;
  angle: number;
  lastFireAt: number;
  lastDashAt: number;
  respawnAt: number;
}

export class ArenaRoom extends Room<ArenaState> {
  public maxClients = 8;
  private inputs = new Map<string, InternalPlayerInput>();
  private projectileOwners = new Map<string, number>();
  private projectileSeq = 0;
  private matchDurationSeconds = 120;
  private tickAccumulator = 0;
  private hostUsername = '';
  private emptyRoomTimer: ReturnType<typeof setTimeout> | null = null;

  public onCreate(options: Record<string, unknown>): void {
    const parsed = JoinOptionsSchema.safeParse(options);
    const data = parsed.success ? parsed.data : {};

    const state = new ArenaState();
    state.roomCode = data.roomCode ? data.roomCode.toUpperCase() : makeRoomCode();
    state.isPrivate = Boolean(data.isPrivate);
    this.matchDurationSeconds = data.matchDurationSeconds ?? 120;
    state.timeRemaining = this.matchDurationSeconds;
    state.phase = 'waiting';

    // Keep pre-created lobby rooms alive for up to 5 minutes until first player joins
    this.autoDispose = false;
    this.emptyRoomTimer = setTimeout(() => {
      if (this.state.players.size === 0) {
        void this.disconnect();
      }
    }, 5 * 60_000);

    this.setState(state);
    this.setPrivate(state.isPrivate);
    void this.setMetadata({ roomCode: state.roomCode, isPrivate: state.isPrivate, players: [] });

    this.onMessage('input', (client, raw) => {
      const check = InputSchema.safeParse(raw);
      if (!check.success) return;
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.phase !== 'active') return;

      const input = this.inputs.get(client.sessionId) ?? {
        moveX: 0,
        moveY: 0,
        angle: 0,
        lastFireAt: 0,
        lastDashAt: 0,
        respawnAt: 0,
      };
      input.moveX = check.data.moveX;
      input.moveY = check.data.moveY;
      input.angle = check.data.angle;
      player.angle = check.data.angle;

      const now = Date.now();
      if (check.data.dash && now - input.lastDashAt >= 1800) {
        input.lastDashAt = now;
        const mag = Math.hypot(input.moveX, input.moveY) || 1;
        player.x = this.clampX(player.x + (input.moveX / mag) * 95);
        player.y = this.clampY(player.y + (input.moveY / mag) * 95);
      }

      if (check.data.fire && now - input.lastFireAt >= 200) {
        input.lastFireAt = now;
        this.spawnProjectile(client.sessionId, player);
      }

      this.inputs.set(client.sessionId, input);
    });

    this.onMessage('ready', (client, ready: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      player.ready = Boolean(ready);
      this.checkStartCondition();
    });

    this.onMessage('start_match', () => {
      if (this.state.phase === 'waiting' && this.state.players.size >= 1) {
        this.startMatch();
      }
    });

    this.onMessage('restart_match', () => {
      if (this.state.phase === 'finished') {
        this.resetAndStartMatch();
      }
    });

    this.setSimulationInterval((deltaMs) => this.updateSimulation(deltaMs), 1000 / 30);
  }

  public onAuth(_client: Client, options: Record<string, unknown>) {
    const secret = process.env.JWT_SECRET ?? 'dev-local-jwt-secret-change-me-in-production-32chars';
    const verified = verifyJwtIfPresent(typeof options.token === 'string' ? options.token : undefined, secret);
    return {
      username: verified?.username ?? (typeof options.username === 'string' ? options.username : undefined),
    };
  }

  public onJoin(client: Client, options: Record<string, unknown>, auth?: { username?: string }): void {
    if (this.emptyRoomTimer) {
      clearTimeout(this.emptyRoomTimer);
      this.emptyRoomTimer = null;
    }
    this.autoDispose = true;

    const idx = this.state.players.size;
    const rawName = auth?.username ?? (typeof options.username === 'string' ? options.username : `Pilot-${client.sessionId.slice(0, 4)}`);
    const username = rawName.slice(0, 20);
    if (!this.hostUsername) this.hostUsername = username;

    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.username = username;
    player.color = PLAYER_COLORS[idx % PLAYER_COLORS.length];
    const spawn = this.getSpawnPosition(idx);
    player.x = spawn.x;
    player.y = spawn.y;
    player.ready = true;
    player.connected = true;
    player.alive = true;

    this.state.players.set(client.sessionId, player);
    this.inputs.set(client.sessionId, {
      moveX: 0,
      moveY: 0,
      angle: 0,
      lastFireAt: 0,
      lastDashAt: 0,
      respawnAt: 0,
    });

    if (!this.state.isPrivate && this.state.phase === 'waiting') {
      this.startMatch();
    } else {
      this.checkStartCondition();
    }
    void this.setMetadata({
      roomCode: this.state.roomCode,
      isPrivate: this.state.isPrivate,
      phase: this.state.phase,
      players: Array.from(this.state.players.values()).map((p) => p.username),
    });
    void this.syncRoomState('waiting');
  }

  public async onLeave(client: Client, consented: boolean): Promise<void> {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    player.connected = false;

    try {
      if (consented) {
        throw new Error('Consented leave');
      }
      await this.allowReconnection(client, 15);
      player.connected = true;
    } catch {
      this.state.players.delete(client.sessionId);
      this.inputs.delete(client.sessionId);
      void this.setMetadata({
        roomCode: this.state.roomCode,
        isPrivate: this.state.isPrivate,
        phase: this.state.phase,
        players: Array.from(this.state.players.values()).map((p) => p.username),
      });
    }
  }

  public onDispose(): void {
    if (this.emptyRoomTimer) {
      clearTimeout(this.emptyRoomTimer);
      this.emptyRoomTimer = null;
    }
    this.inputs.clear();
    this.state.projectiles.clear();
  }

  private getSpawnPosition(index: number): { x: number; y: number } {
    const spawns = [
      { x: 120, y: 120 },
      { x: 1080, y: 640 },
      { x: 1080, y: 120 },
      { x: 120, y: 640 },
      { x: 600, y: 100 },
      { x: 600, y: 660 },
      { x: 140, y: 380 },
      { x: 1060, y: 380 },
    ];
    return spawns[index % spawns.length];
  }

  private checkStartCondition(): void {
    if (this.state.phase !== 'waiting') return;
    const players = Array.from(this.state.players.values());
    if (players.length >= 1 && players.every((p) => p.ready)) {
      this.startMatch();
    }
  }

  private startMatch(): void {
    this.state.phase = 'active';
    this.state.timeRemaining = this.matchDurationSeconds;
    this.state.winnerUsername = '';
    void this.syncRoomState('in_progress');
  }

  private resetAndStartMatch(): void {
    let idx = 0;
    this.state.players.forEach((p, sid) => {
      const spawn = this.getSpawnPosition(idx++);
      p.x = spawn.x;
      p.y = spawn.y;
      p.health = p.maxHealth;
      p.score = 0;
      p.kills = 0;
      p.deaths = 0;
      p.alive = true;
      const inp = this.inputs.get(sid);
      if (inp) inp.respawnAt = 0;
    });
    this.state.projectiles.clear();
    this.startMatch();
  }

  private spawnProjectile(ownerId: string, player: PlayerState): void {
    const id = `proj-${++this.projectileSeq}`;
    const proj = new ProjectileState();
    proj.id = id;
    proj.ownerId = ownerId;
    proj.x = player.x + Math.cos(player.angle) * 26;
    proj.y = player.y + Math.sin(player.angle) * 26;
    proj.vx = Math.cos(player.angle) * 620;
    proj.vy = Math.sin(player.angle) * 620;
    this.state.projectiles.set(id, proj);
    this.projectileOwners.set(id, Date.now() + 1800);
  }

  private clampX(x: number): number {
    return Math.max(28, Math.min(this.state.arenaWidth - 28, x));
  }

  private clampY(y: number): number {
    return Math.max(28, Math.min(this.state.arenaHeight - 28, y));
  }

  private collidesWithObstacle(x: number, y: number, radius: number): boolean {
    for (const obs of ARENA_OBSTACLES) {
      if (
        x + radius > obs.x &&
        x - radius < obs.x + obs.w &&
        y + radius > obs.y &&
        y - radius < obs.y + obs.h
      ) {
        return true;
      }
    }
    return false;
  }

  private updateSimulation(deltaMs: number): void {
    if (this.state.phase !== 'active') return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const now = Date.now();

    // Update timer once per second
    this.tickAccumulator += deltaMs;
    if (this.tickAccumulator >= 1000) {
      this.tickAccumulator -= 1000;
      this.state.timeRemaining = Math.max(0, this.state.timeRemaining - 1);
      if (this.state.timeRemaining === 0) {
        this.finishMatch();
        return;
      }
    }

    // Move players & check respawns
    let idx = 0;
    this.state.players.forEach((player, sid) => {
      const inp = this.inputs.get(sid);
      if (!inp) return;

      if (!player.alive) {
        if (inp.respawnAt > 0 && now >= inp.respawnAt) {
          const spawn = this.getSpawnPosition(idx);
          player.x = spawn.x;
          player.y = spawn.y;
          player.health = player.maxHealth;
          player.alive = true;
          inp.respawnAt = 0;
        }
        idx += 1;
        return;
      }

      const speed = 265;
      const mag = Math.hypot(inp.moveX, inp.moveY);
      const nx = mag > 1 ? inp.moveX / mag : inp.moveX;
      const ny = mag > 1 ? inp.moveY / mag : inp.moveY;
      player.vx = nx * speed;
      player.vy = ny * speed;

      const nextX = this.clampX(player.x + player.vx * dt);
      if (!this.collidesWithObstacle(nextX, player.y, 18)) {
        player.x = nextX;
      }
      const nextY = this.clampY(player.y + player.vy * dt);
      if (!this.collidesWithObstacle(player.x, nextY, 18)) {
        player.y = nextY;
      }
      idx += 1;
    });

    // Move projectiles & resolve hits
    const toDelete: string[] = [];
    this.state.projectiles.forEach((proj, pid) => {
      const expiresAt = this.projectileOwners.get(pid) ?? 0;
      if (now > expiresAt) {
        toDelete.push(pid);
        return;
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (
        proj.x < 0 ||
        proj.x > this.state.arenaWidth ||
        proj.y < 0 ||
        proj.y > this.state.arenaHeight ||
        this.collidesWithObstacle(proj.x, proj.y, 5)
      ) {
        toDelete.push(pid);
        return;
      }

      this.state.players.forEach((target, targetId) => {
        if (targetId === proj.ownerId || !target.alive) return;
        const dist = Math.hypot(target.x - proj.x, target.y - proj.y);
        if (dist <= 24) {
          toDelete.push(pid);
          target.health = Math.max(0, target.health - 25);
          const attacker = this.state.players.get(proj.ownerId);
          if (attacker) {
            attacker.score += 25;
          }
          if (target.health <= 0) {
            target.alive = false;
            target.deaths += 1;
            const targetInp = this.inputs.get(targetId);
            if (targetInp) targetInp.respawnAt = now + 2200;
            if (attacker) {
              attacker.kills += 1;
              attacker.score += 100;
            }
          }
        }
      });
    });

    for (const pid of toDelete) {
      this.state.projectiles.delete(pid);
      this.projectileOwners.delete(pid);
    }
  }

  private finishMatch(): void {
    this.state.phase = 'finished';
    const sorted = Array.from(this.state.players.values()).sort((a, b) => b.score - a.score);
    this.state.winnerUsername = sorted[0]?.username ?? 'Draw';
    void this.syncRoomState('finished', sorted);
  }

  private async syncRoomState(
    status: 'waiting' | 'in_progress' | 'finished',
    sortedPlayers?: PlayerState[]
  ): Promise<void> {
    const apiUrl = process.env.API_INTERNAL_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`;
    const secret = process.env.INTERNAL_SERVICE_SECRET ?? 'dev-internal-service-secret-change-me';
    try {
      await fetch(`${apiUrl}/api/rooms/internal-result`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': secret,
        },
        body: JSON.stringify({
          roomId: this.roomId,
          roomCode: this.state.roomCode,
          gameSlug: 'strike-sector-arena',
          isPrivate: this.state.isPrivate,
          status,
          playerCount: this.state.players.size,
          maxPlayers: this.maxClients,
          hostUsername: this.hostUsername || 'ArenaHost',
          results: sortedPlayers?.map((p, idx) => ({
            username: p.username,
            score: p.score,
            won: idx === 0 && p.score > 0,
          })),
        }),
      });
    } catch {
      // Non-fatal if API is restarting during local dev
    }
  }
}
