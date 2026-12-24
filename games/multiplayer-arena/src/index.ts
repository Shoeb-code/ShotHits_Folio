import * as Colyseus from 'colyseus.js';
import * as Phaser from 'phaser';
import {
  GameAudioController,
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type TouchInputState,
} from '@playgrid/game-sdk';

interface RemotePlayerSnapshot {
  sessionId: string;
  username: string;
  x: number;
  y: number;
  angle: number;
  health: number;
  maxHealth: number;
  score: number;
  kills: number;
  alive: boolean;
  connected: boolean;
  color: string;
}

interface RemoteProjectileSnapshot {
  id: string;
  x: number;
  y: number;
}

interface ArenaStateView {
  roomCode: string;
  phase: 'waiting' | 'active' | 'finished';
  timeRemaining: number;
  winnerUsername: string;
  players: {
    forEach: (cb: (p: RemotePlayerSnapshot, sid: string) => void) => void;
    get: (sid: string) => RemotePlayerSnapshot | undefined;
    size: number;
  };
  projectiles: {
    forEach: (cb: (proj: RemoteProjectileSnapshot, pid: string) => void) => void;
  };
}

const ARENA_OBSTACLES = [
  { x: 300, y: 210, w: 100, h: 100 },
  { x: 800, y: 210, w: 100, h: 100 },
  { x: 300, y: 460, w: 100, h: 100 },
  { x: 800, y: 460, w: 100, h: 100 },
  { x: 560, y: 340, w: 80, h: 80 },
];

export class MultiplayerArenaGame implements GameInstance {
  public readonly id = 'strike-sector-arena';
  private context: GameContext | null = null;
  private phaserGame: Phaser.Game | null = null;
  private client: Colyseus.Client | null = null;
  private room: Colyseus.Room<ArenaStateView> | null = null;
  private audio = new GameAudioController();
  private perf = new PerformanceMonitor('webgl2');

  private disposed = false;
  private paused = false;
  private touch: Partial<TouchInputState> = {};
  private lastHudEmit = 0;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.audio.configure(context.muted, context.volume);

    const mp = context.multiplayer ?? {
      serverUrl: 'ws://localhost:2567',
      mode: 'matchmaking',
      username: `Pilot-${Math.floor(100 + Math.random() * 899)}`,
    };

    try {
      this.client = new Colyseus.Client(mp.serverUrl);
      if (mp.mode === 'private_create') {
        this.room = await this.client.create<ArenaStateView>('arena_room', {
          username: mp.username,
          isPrivate: true,
          token: mp.token,
        });
      } else if (mp.mode === 'private_join' && mp.roomCode) {
        const httpBase = mp.serverUrl.replace(/^ws(s?):/, 'http$1:');
        const lookupRes = await fetch(`${httpBase}/rooms/lookup/${encodeURIComponent(mp.roomCode.toUpperCase())}`);
        if (!lookupRes.ok) {
          throw new Error(`Room code "${mp.roomCode.toUpperCase()}" was not found or has ended.`);
        }
        const info = (await lookupRes.json()) as { roomId: string };
        this.room = await this.client.joinById<ArenaStateView>(info.roomId, {
          username: mp.username,
          token: mp.token,
        });
      } else {
        this.room = await this.client.joinOrCreate<ArenaStateView>('arena_room', {
          username: mp.username,
          isPrivate: false,
          token: mp.token,
        });
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Unable to connect to Colyseus multiplayer server');
      context.onError?.(error);
      throw error;
    }

    if (this.disposed) {
      await this.room?.leave(true);
      return;
    }

    this.mountPhaser(context.container);
    context.onReady?.();
  }

  private mountPhaser(container: HTMLElement): void {
    container.innerHTML = '';
    const gameInstance = this;

    class ArenaScene extends Phaser.Scene {
      private graphics!: Phaser.GameObjects.Graphics;
      private playerSprites = new Map<string, {
        body: Phaser.GameObjects.Arc;
        barrel: Phaser.GameObjects.Rectangle;
        label: Phaser.GameObjects.Text;
        hpBg: Phaser.GameObjects.Rectangle;
        hpBar: Phaser.GameObjects.Rectangle;
      }>();
      private projectileSprites = new Map<string, Phaser.GameObjects.Arc>();
      private cursors!: {
        w: Phaser.Input.Keyboard.Key;
        a: Phaser.Input.Keyboard.Key;
        s: Phaser.Input.Keyboard.Key;
        d: Phaser.Input.Keyboard.Key;
        up: Phaser.Input.Keyboard.Key;
        left: Phaser.Input.Keyboard.Key;
        down: Phaser.Input.Keyboard.Key;
        right: Phaser.Input.Keyboard.Key;
        space: Phaser.Input.Keyboard.Key;
      };
      private lastSend = 0;

      constructor() {
        super('ArenaScene');
      }

      create() {
        this.cameras.main.setBackgroundColor('#090d16');
        this.graphics = this.add.graphics();

        // Tactical grid lines
        this.graphics.lineStyle(1, 0x1e293b, 0.45);
        for (let x = 0; x <= 1200; x += 60) {
          this.graphics.lineBetween(x, 0, x, 760);
        }
        for (let y = 0; y <= 760; y += 60) {
          this.graphics.lineBetween(0, y, 1200, y);
        }

        // Arena outer border
        this.graphics.lineStyle(3, 0x6366f1, 0.65);
        this.graphics.strokeRect(2, 2, 1196, 756);

        // Obstacles
        for (const obs of ARENA_OBSTACLES) {
          this.add
            .rectangle(obs.x + obs.w / 2, obs.y + obs.h / 2, obs.w, obs.h, 0x1e293b)
            .setStrokeStyle(2, 0x475569);
        }

        if (this.input.keyboard) {
          this.cursors = {
            w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
            a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
            s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
            d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
            up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
            left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
            down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
            right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
            space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
          };
        }
      }

      update(time: number, delta: number) {
        if (gameInstance.disposed) return;

        const metrics = gameInstance.perf.recordFrame(delta, false);
        if (metrics) gameInstance.context?.onMetrics?.(metrics);

        const room = gameInstance.room;
        if (!room || !room.state) return;

        // Send local player input at ~25Hz
        if (!gameInstance.paused && time - this.lastSend >= 40 && room.state.phase === 'active') {
          this.lastSend = time;
          const moveLeft = this.cursors?.a.isDown || this.cursors?.left.isDown ? 1 : 0;
          const moveRight = this.cursors?.d.isDown || this.cursors?.right.isDown ? 1 : 0;
          const moveUp = this.cursors?.w.isDown || this.cursors?.up.isDown ? 1 : 0;
          const moveDown = this.cursors?.s.isDown || this.cursors?.down.isDown ? 1 : 0;

          const moveX = Math.max(-1, Math.min(1, moveRight - moveLeft + (gameInstance.touch.moveX ?? 0)));
          const moveY = Math.max(-1, Math.min(1, moveDown - moveUp + (gameInstance.touch.moveY ?? 0)));

          const self = room.state.players.get(room.sessionId);
          const pointer = this.input.activePointer;
          const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
          const angle = self ? Math.atan2(worldPt.y - self.y, worldPt.x - self.x) : 0;
          const fire = pointer.isDown || Boolean(gameInstance.touch.fire);
          const dash = Boolean(this.cursors?.space.isDown || gameInstance.touch.dash);

          if (fire) {
            gameInstance.audio.playLaser();
          }

          room.send('input', { moveX, moveY, angle, fire, dash });
        }

        // Sync players from authoritative Colyseus state
        const activeIds = new Set<string>();
        const leaderboard: Array<{ username: string; score: number; kills?: number; isSelf?: boolean }> = [];

        room.state.players.forEach((p, sid) => {
          activeIds.add(sid);
          leaderboard.push({
            username: p.username,
            score: p.score,
            kills: p.kills,
            isSelf: sid === room.sessionId,
          });

          let visual = this.playerSprites.get(sid);
          if (!visual) {
            const colorNum = parseInt(p.color.replace('#', ''), 16) || 0x6366f1;
            const body = this.add.circle(p.x, p.y, 18, colorNum).setStrokeStyle(2, 0xffffff, 0.85);
            const barrel = this.add.rectangle(p.x, p.y, 24, 6, 0xe2e8f0).setOrigin(0, 0.5);
            const label = this.add
              .text(p.x, p.y - 34, p.username, {
                fontFamily: 'Inter, system-ui, sans-serif',
                fontSize: '12px',
                color: '#f8fafc',
              })
              .setOrigin(0.5);
            const hpBg = this.add.rectangle(p.x, p.y - 23, 38, 5, 0x0f172a);
            const hpBar = this.add.rectangle(p.x - 19, p.y - 23, 38, 5, 0x10b981).setOrigin(0, 0.5);
            visual = { body, barrel, label, hpBg, hpBar };
            this.playerSprites.set(sid, visual);
          }

          visual.body.setPosition(
            Phaser.Math.Linear(visual.body.x, p.x, 0.45),
            Phaser.Math.Linear(visual.body.y, p.y, 0.45)
          );
          visual.body.setAlpha(p.alive ? (p.connected ? 1 : 0.4) : 0.2);

          visual.barrel.setPosition(visual.body.x, visual.body.y);
          visual.barrel.setRotation(p.angle);
          visual.barrel.setVisible(p.alive);

          visual.label.setPosition(visual.body.x, visual.body.y - 36);
          visual.hpBg.setPosition(visual.body.x, visual.body.y - 24);
          visual.hpBar.setPosition(visual.body.x - 19, visual.body.y - 24);
          visual.hpBar.width = Math.max(0, (p.health / Math.max(1, p.maxHealth)) * 38);
          visual.hpBar.fillColor = p.health > 40 ? 0x10b981 : 0xef4444;
        });

        for (const [sid, visual] of this.playerSprites.entries()) {
          if (!activeIds.has(sid)) {
            visual.body.destroy();
            visual.barrel.destroy();
            visual.label.destroy();
            visual.hpBg.destroy();
            visual.hpBar.destroy();
            this.playerSprites.delete(sid);
          }
        }

        // Sync projectiles
        const activeProj = new Set<string>();
        room.state.projectiles.forEach((proj, pid) => {
          activeProj.add(pid);
          let sprite = this.projectileSprites.get(pid);
          if (!sprite) {
            sprite = this.add.circle(proj.x, proj.y, 5, 0x38bdf8);
            this.projectileSprites.set(pid, sprite);
          }
          sprite.setPosition(proj.x, proj.y);
        });

        for (const [pid, sprite] of this.projectileSprites.entries()) {
          if (!activeProj.has(pid)) {
            sprite.destroy();
            this.projectileSprites.delete(pid);
          }
        }

        if (time - gameInstance.lastHudEmit >= 120) {
          gameInstance.lastHudEmit = time;
          const self = room.state.players.get(room.sessionId);
          leaderboard.sort((a, b) => b.score - a.score);
          gameInstance.context?.onHudUpdate?.({
            score: self?.score ?? 0,
            health: self?.health ?? 0,
            maxHealth: self?.maxHealth ?? 100,
            timeRemainingSec: room.state.timeRemaining,
            roomCode: room.state.roomCode,
            playerCount: room.state.players.size,
            isGameOver: room.state.phase === 'finished',
            winnerName: room.state.winnerUsername || undefined,
            statusText:
              room.state.phase === 'waiting'
                ? `LOBBY (${room.state.roomCode})`
                : room.state.phase === 'finished'
                  ? `WINNER: ${room.state.winnerUsername}`
                  : `ROOM ${room.state.roomCode}`,
            leaderboard,
          });
        }
      }
    }

    this.phaserGame = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: 1200,
      height: 760,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [ArenaScene],
    });
  }

  public start(): void {
    this.paused = false;
    this.room?.send('start_match');
  }

  public pause(): void {
    this.paused = true;
    this.context?.onHudUpdate?.({ isPaused: true });
  }

  public resume(): void {
    this.paused = false;
    this.context?.onHudUpdate?.({ isPaused: false });
  }

  public restart(): void {
    this.paused = false;
    this.room?.send('restart_match');
  }

  public setMuted(muted: boolean, volume = 0.7): void {
    this.audio.configure(muted, volume);
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...input };
  }

  public async dispose(): Promise<void> {
    this.disposed = true;
    this.audio.dispose();
    if (this.room) {
      try {
        await this.room.leave(true);
      } catch {
        // Ignore disconnect errors during cleanup
      }
      this.room = null;
    }
    this.client = null;
    if (this.phaserGame) {
      this.phaserGame.destroy(true);
      this.phaserGame = null;
    }
    if (this.context) {
      this.context.container.innerHTML = '';
    }
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export function createMultiplayerArenaGame(): GameInstance {
  return new MultiplayerArenaGame();
}
