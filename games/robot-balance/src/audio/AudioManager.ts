export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.75;
  private disposed = false;
  private lastStepTime = 0;
  private lastWarnTime = 0;

  public configure(muted: boolean, volume = 0.75): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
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
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, gainAmt: number, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    const peak = Math.max(0.0001, this.volume * gainAmt);
    g.gain.setValueAtTime(peak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  public playFootstep(speed: number): void {
    const now = performance.now();
    const interval = Math.max(190, 420 - speed * 22);
    if (now - this.lastStepTime < interval) return;
    this.lastStepTime = now;
    this.tone(160, 110, 0.045, 'triangle', 0.06);
  }

  public playJump(): void {
    this.tone(250, 540, 0.14, 'triangle', 0.13);
  }

  public playLand(): void {
    this.tone(145, 70, 0.09, 'sine', 0.12);
  }

  public playSpring(): void {
    this.tone(300, 880, 0.22, 'sine', 0.15);
  }

  public playBalanceWarning(): void {
    const now = performance.now();
    if (now - this.lastWarnTime < 750) return;
    this.lastWarnTime = now;
    this.tone(480, 420, 0.08, 'sawtooth', 0.07);
  }

  public playCrystal(): void {
    this.tone(880, 1320, 0.09, 'sine', 0.13);
    this.tone(1320, 1760, 0.11, 'triangle', 0.09, 0.04);
  }

  public playCheckpoint(): void {
    this.tone(523, 659, 0.09, 'triangle', 0.13, 0);
    this.tone(659, 880, 0.14, 'sine', 0.14, 0.08);
  }

  public playFall(): void {
    this.tone(340, 85, 0.35, 'sawtooth', 0.14);
  }

  public playVictory(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, f * 1.01, 0.2, 'triangle', 0.15, i * 0.085);
    });
  }

  public playClick(): void {
    this.tone(620, 740, 0.04, 'sine', 0.07);
  }

  public dispose(): void {
    this.disposed = true;
    try {
      void this.ctx?.close();
    } catch {
      // Ignore close error
    }
    this.ctx = null;
  }
}
