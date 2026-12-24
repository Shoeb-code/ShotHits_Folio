import type { MarblePowerupKind } from '../types.js';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private rollOsc: OscillatorNode | null = null;
  private rollGain: GainNode | null = null;
  private muted = false;
  private musicEnabled = false;
  private volume = 0.75;
  private disposed = false;

  public configure(muted: boolean, volume = 0.75, musicEnabled = false): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    this.musicEnabled = musicEnabled;
    if (this.muted && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  public unlock(): void {
    this.ensureCtx();
  }

  private ensureCtx(): AudioContext | null {
    if (this.disposed || this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public updateRollingAudio(speed: number, grounded: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    if (!this.rollOsc || !this.rollGain) {
      this.rollOsc = ctx.createOscillator();
      this.rollGain = ctx.createGain();
      this.rollOsc.type = 'sine';
      this.rollOsc.frequency.value = 65;
      this.rollGain.gain.value = 0.0001;
      this.rollOsc.connect(this.rollGain);
      this.rollGain.connect(ctx.destination);
      this.rollOsc.start();
    }

    const active = grounded && !this.muted && speed > 1.2;
    const targetFreq = Math.min(195, 58 + speed * 5.0);
    const targetVol = active ? Math.min(0.075, (speed / 24) * 0.07) * this.volume : 0.0001;
    this.rollOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.08);
    this.rollGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.08);
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, peak: number, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, peak * this.volume), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public playJump(): void {
    this.tone(240, 540, 0.14, 'triangle', 0.13);
  }

  public playLanding(intensity = 0.5): void {
    const k = Math.max(0.2, Math.min(1, intensity));
    this.tone(130, 55, 0.09, 'sine', 0.12 * k);
  }

  public playCollision(intensity = 0.5): void {
    const k = Math.max(0.2, Math.min(1, intensity));
    this.tone(180 + k * 90, 75, 0.11, 'triangle', 0.15 * k);
  }

  public playBoost(): void {
    this.tone(420, 980, 0.18, 'sawtooth', 0.09);
  }

  public playPowerup(kind: MarblePowerupKind): void {
    if (kind === 'speed') {
      this.tone(440, 960, 0.18, 'sawtooth', 0.1);
    } else if (kind === 'magnet') {
      this.tone(360, 740, 0.15, 'triangle', 0.13);
      this.tone(880, 1080, 0.14, 'sine', 0.1, 0.07);
    } else {
      this.tone(392, 587.33, 0.16, 'sine', 0.14);
      this.tone(783.99, 880, 0.18, 'triangle', 0.1, 0.07);
    }
  }

  public playShieldAbsorb(): void {
    this.tone(320, 160, 0.16, 'triangle', 0.16);
    this.tone(620, 420, 0.12, 'sine', 0.1, 0.04);
  }

  public playGem(isStar = false): void {
    this.tone(880, 1320, 0.09, 'sine', 0.12);
    if (isStar) this.tone(1320, 1760, 0.12, 'triangle', 0.11, 0.05);
  }

  public playCheckpoint(): void {
    this.tone(523.25, 659.25, 0.1, 'triangle', 0.13, 0);
    this.tone(659.25, 880, 0.14, 'sine', 0.14, 0.08);
  }

  public playFall(): void {
    this.tone(360, 80, 0.34, 'sawtooth', 0.13);
  }

  public playVictory(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.22, 'triangle', 0.15, idx * 0.085);
    });
  }

  public playClick(): void {
    this.tone(620, 760, 0.04, 'sine', 0.07);
    void this.musicEnabled;
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.rollOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.rollOsc = null;
    this.rollGain = null;
    this.ctx = null;
  }
}
