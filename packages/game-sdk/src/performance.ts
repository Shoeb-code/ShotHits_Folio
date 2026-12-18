import type { GraphicsBackend, GraphicsQuality } from '@playgrid/shared-types';
import type { GraphicsSettings, PerformanceMetrics } from './types.js';

export function buildGraphicsSettings(
  quality: GraphicsQuality,
  preferredBackend: GraphicsBackend = 'webgl2',
  adaptiveResolution = true
): GraphicsSettings {
  switch (quality) {
    case 'low':
      return {
        quality,
        adaptiveResolution,
        preferredBackend,
        hardwareScalingLevel: 1.5,
        shadowsEnabled: false,
        particleDensity: 0.35,
      };
    case 'high':
      return {
        quality,
        adaptiveResolution,
        preferredBackend,
        hardwareScalingLevel: 1.0,
        shadowsEnabled: true,
        particleDensity: 1.0,
      };
    case 'medium':
    default:
      return {
        quality: 'medium',
        adaptiveResolution,
        preferredBackend,
        hardwareScalingLevel: 1.15,
        shadowsEnabled: true,
        particleDensity: 0.65,
      };
  }
}

export async function detectWebGPUSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
  if (!nav.gpu) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    window.innerWidth < 768;
}

export class PerformanceMonitor {
  private frames = 0;
  private lastSample = 0;
  private fps = 60;
  private frameTimeMs = 16.6;
  private droppedFrames = 0;
  private adaptiveScale = 1.0;
  private backend: GraphicsBackend = 'webgl2';

  constructor(backend: GraphicsBackend = 'webgl2', initialScale = 1.0) {
    this.backend = backend;
    this.adaptiveScale = initialScale;
    this.lastSample = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  public setBackend(backend: GraphicsBackend): void {
    this.backend = backend;
  }

  public recordFrame(deltaMs: number, adaptiveEnabled: boolean): PerformanceMetrics | null {
    this.frames += 1;
    if (deltaMs > 34) {
      this.droppedFrames += 1;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const elapsed = now - this.lastSample;
    if (elapsed < 500) return null;

    this.fps = Math.round((this.frames * 1000) / elapsed);
    this.frameTimeMs = Number((elapsed / Math.max(1, this.frames)).toFixed(1));
    this.frames = 0;
    this.lastSample = now;

    if (adaptiveEnabled) {
      if (this.fps < 40 && this.adaptiveScale < 1.75) {
        this.adaptiveScale = Number(Math.min(1.75, this.adaptiveScale + 0.15).toFixed(2));
      } else if (this.fps >= 56 && this.adaptiveScale > 1.0) {
        this.adaptiveScale = Number(Math.max(1.0, this.adaptiveScale - 0.1).toFixed(2));
      }
    }

    return this.snapshot();
  }

  public snapshot(): PerformanceMetrics {
    return {
      fps: this.fps,
      frameTimeMs: this.frameTimeMs,
      backend: this.backend,
      adaptiveScale: this.adaptiveScale,
      droppedFrames: this.droppedFrames,
    };
  }
}
