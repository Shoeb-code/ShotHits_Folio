export class RunnerAudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.75;
  private disposed = false;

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

  public unlock(): void {
    this.ensureCtx();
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

  public playCoin(): void {
    this.tone(880, 1320, 0.09, 'sine', 0.14);
    this.tone(1320, 1760, 0.11, 'triangle', 0.09, 0.045);
  }

  public playJump(): void {
    this.tone(240, 580, 0.14, 'triangle', 0.14);
  }

  public playLand(): void {
    this.tone(140, 62, 0.08, 'sine', 0.11);
  }

  public playSlide(): void {
    this.tone(420, 180, 0.18, 'triangle', 0.1);
  }

  public playPowerUp(): void {
    this.tone(523, 659, 0.09, 'triangle', 0.14, 0);
    this.tone(659, 784, 0.09, 'triangle', 0.14, 0.07);
    this.tone(784, 1046, 0.18, 'sine', 0.16, 0.14);
  }

  public playShieldBreak(): void {
    this.tone(620, 180, 0.22, 'sawtooth', 0.14);
  }

  public playCrash(): void {
    this.tone(220, 75, 0.28, 'sawtooth', 0.18);
    this.tone(150, 55, 0.34, 'triangle', 0.14, 0.06);
  }

  public playMissionComplete(): void {
    this.tone(587, 587, 0.08, 'triangle', 0.12, 0);
    this.tone(880, 880, 0.14, 'triangle', 0.14, 0.08);
  }

  public playVictory(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, f * 1.01, 0.2, 'triangle', 0.16, i * 0.085);
    });
  }

  public playUnlock(): void {
    [440, 554.37, 659.25, 880, 1108.7].forEach((f, i) => {
      this.tone(f, f, 0.16, 'sine', 0.13, i * 0.07);
    });
  }

  public playUiClick(): void {
    this.tone(660, 780, 0.045, 'sine', 0.08);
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
