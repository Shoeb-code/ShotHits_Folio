export class GameAudioController {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.7;
  private disposed = false;

  public configure(muted: boolean, volume = 0.7): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'triangle', gainScale = 0.18): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(this.volume * gainScale, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec);
  }

  public playPickup(): void {
    this.playTone(660, 0.08, 'sine', 0.16);
    setTimeout(() => this.playTone(990, 0.12, 'sine', 0.14), 50);
  }

  public playCheckpoint(): void {
    this.playTone(523.25, 0.1, 'triangle', 0.18);
    setTimeout(() => this.playTone(783.99, 0.18, 'triangle', 0.18), 80);
  }

  public playImpact(): void {
    this.playTone(110, 0.18, 'sawtooth', 0.22);
  }

  public playLaser(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.11);
    gain.gain.setValueAtTime(this.volume * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
