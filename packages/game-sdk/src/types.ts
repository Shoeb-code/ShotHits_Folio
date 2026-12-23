import type { GraphicsBackend, GraphicsQuality } from '@playgrid/shared-types';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  adaptiveResolution: boolean;
  preferredBackend: GraphicsBackend;
  hardwareScalingLevel: number;
  shadowsEnabled: boolean;
  particleDensity: number;
}

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  backend: GraphicsBackend;
  adaptiveScale: number;
  droppedFrames: number;
}

export interface TouchInputState {
  steer: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  jump: boolean;
  slide: boolean;
  laneDelta: -1 | 0 | 1;
  moveX: number; // -1..1
  moveY: number; // -1..1
  fire: boolean;
  dash: boolean;
}

export interface GameHudState {
  score?: number;
  speedKmh?: number;
  lap?: number;
  totalLaps?: number;
  lapTimeMs?: number;
  bestLapMs?: number;
  coins?: number;
  health?: number;
  maxHealth?: number;
  timeRemainingSec?: number;
  roomCode?: string;
  playerCount?: number;
  statusText?: string;
  isPaused?: boolean;
  isGameOver?: boolean;
  winnerName?: string;
  leaderboard?: Array<{ username: string; score: number; kills?: number; isSelf?: boolean }>;
}

export interface MultiplayerJoinOptions {
  serverUrl: string;
  mode: 'matchmaking' | 'private_create' | 'private_join';
  roomCode?: string;
  username: string;
  token?: string;
}

export interface GameContext {
  container: HTMLElement;
  graphics: GraphicsSettings;
  muted: boolean;
  volume: number;
  multiplayer?: MultiplayerJoinOptions;
  onReady?: () => void;
  onHudUpdate?: (hud: GameHudState) => void;
  onScore?: (score: number, metadata?: Record<string, string | number | boolean>) => void;
  onGameOver?: (finalScore: number, summary?: Record<string, string | number | boolean>) => void;
  onError?: (error: Error) => void;
  onMetrics?: (metrics: PerformanceMetrics) => void;
}

export interface GameInstance {
  readonly id: string;
  init(context: GameContext): Promise<void>;
  start(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  dispose(): Promise<void> | void;
  setGraphics?(settings: Partial<GraphicsSettings>): void;
  setMuted?(muted: boolean, volume?: number): void;
  setTouchInput?(input: Partial<TouchInputState>): void;
  isDisposed(): boolean;
}

export type GameModuleFactory = () => GameInstance;
