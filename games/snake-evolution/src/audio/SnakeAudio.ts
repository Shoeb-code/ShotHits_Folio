export class SnakeAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.72;
  private disposed = false;

  public configure(muted: boolean, volume = 0.72): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public unlock(): void {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    gainScale: number,
    delaySec = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    const peak = Math.max(0.001, this.volume * gainScale);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 0.055, 'sine', 0.14, 0, 720);
  }

  public playStart(): void {
    this.playTone(392, 0.1, 'triangle', 0.16, 0, 493.88);
    this.playTone(587.33, 0.12, 'triangle', 0.16, 0.06, 783.99);
  }

  public playTurn(): void {
    this.playTone(230, 0.04, 'sine', 0.055, 0, 270);
  }

  public playEat(combo: number): void {
    const pitch = Math.min(920, 440 + combo * 48);
    this.playTone(pitch, 0.09, 'triangle', 0.18, 0, pitch * 1.25);
  }

  public playGolden(): void {
    this.playTone(587.33, 0.12, 'sine', 0.2, 0);
    this.playTone(880, 0.16, 'triangle', 0.18, 0.06);
    this.playTone(1174.66, 0.22, 'sine', 0.16, 0.12);
  }

  public playPowerup(kind: 'speed' | 'shield' | 'multiplier' | 'slowmo' | 'magnet'): void {
    if (kind === 'speed') {
      this.playTone(440, 0.18, 'sawtooth', 0.11, 0, 960);
    } else if (kind === 'multiplier') {
      this.playTone(523.25, 0.12, 'triangle', 0.16, 0, 783.99);
      this.playTone(1046.5, 0.18, 'sine', 0.14, 0.07);
    } else if (kind === 'slowmo') {
      this.playTone(660, 0.2, 'sine', 0.15, 0, 330);
    } else if (kind === 'magnet') {
      this.playTone(340, 0.14, 'triangle', 0.15, 0, 680);
      this.playTone(880, 0.14, 'sine', 0.12, 0.07);
    } else {
      this.playTone(392, 0.16, 'sine', 0.18, 0, 587);
      this.playTone(784, 0.2, 'sine', 0.12, 0.08);
    }
  }

  public playPortal(): void {
    this.playTone(320, 0.2, 'sine', 0.16, 0, 920);
    this.playTone(680, 0.18, 'triangle', 0.1, 0.05, 420);
  }

  public playShieldAbsorb(): void {
    this.playTone(280, 0.16, 'triangle', 0.2, 0, 140);
    this.playTone(520, 0.12, 'sine', 0.12, 0.04, 340);
  }

  public playBossHit(): void {
    this.playTone(150, 0.2, 'sawtooth', 0.2, 0, 75);
    this.playTone(620, 0.16, 'triangle', 0.16, 0.04, 880);
  }

  public playVictory(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.18, 0.0);
    this.playTone(659.25, 0.14, 'triangle', 0.18, 0.08);
    this.playTone(783.99, 0.16, 'triangle', 0.18, 0.16);
    this.playTone(1046.5, 0.34, 'sine', 0.2, 0.24);
  }

  public playGameOver(): void {
    this.playTone(260, 0.22, 'triangle', 0.2, 0, 175);
    this.playTone(170, 0.34, 'sawtooth', 0.12, 0.14, 82);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
