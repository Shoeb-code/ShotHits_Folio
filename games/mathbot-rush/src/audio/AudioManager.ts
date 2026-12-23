export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private musicEnabled = false;
  private sfxVolume = 0.7;
  private musicVolume = 0.28;
  private disposed = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  public configure(opts: { sfxMuted?: boolean; musicEnabled?: boolean; sfxVolume?: number; musicVolume?: number }): void {
    if (typeof opts.sfxMuted === 'boolean') this.sfxMuted = opts.sfxMuted;
    if (typeof opts.musicEnabled === 'boolean') this.musicEnabled = opts.musicEnabled;
    if (typeof opts.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    if (typeof opts.musicVolume === 'number') this.musicVolume = Math.max(0, Math.min(1, opts.musicVolume));
    if (!this.musicEnabled || this.sfxMuted) {
      this.stopMusicLoop();
    }
  }

  public unlock(): void {
    const ctx = this.ensureCtx(true);
    if (ctx && this.musicEnabled && !this.sfxMuted && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  private ensureCtx(allowWhenSfxMuted = false): AudioContext | null {
    if (this.disposed) return null;
    if (!allowWhenSfxMuted && this.sfxMuted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private tone(freqStart: number, freqEnd: number, dur: number, type: OscillatorType, gainPeak: number, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }
    const peak = Math.max(0.0001, gainPeak * this.sfxVolume);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public startMusicLoop(): void {
    if (this.disposed || !this.musicEnabled || this.sfxMuted || this.musicTimer) return;
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23];
    this.musicTimer = setInterval(() => {
      if (this.disposed || !this.musicEnabled || this.sfxMuted) return;
      const ctx = this.ensureCtx(true);
      if (!ctx || ctx.state !== 'running') return;
      const freq = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const vol = Math.max(0.0001, 0.055 * this.musicVolume);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    }, 360);
  }

  public stopMusicLoop(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playCorrect(combo = 1): void {
    const pitchBoost = Math.min(260, combo * 22);
    this.tone(523 + pitchBoost, 659 + pitchBoost, 0.1, 'triangle', 0.15, 0);
    this.tone(659 + pitchBoost, 880 + pitchBoost, 0.16, 'sine', 0.15, 0.07);
  }

  public playWrong(): void {
    this.tone(240, 125, 0.22, 'sawtooth', 0.12, 0);
  }

  public playCoin(isCrystal = false): void {
    if (isCrystal) {
      this.tone(880, 1320, 0.1, 'sine', 0.13, 0);
      this.tone(1320, 1760, 0.11, 'triangle', 0.1, 0.04);
    } else {
      this.tone(987, 1318, 0.09, 'sine', 0.11, 0);
    }
  }

  public playJump(): void {
    this.tone(240, 520, 0.13, 'triangle', 0.12, 0);
  }

  public playBossCrack(): void {
    this.tone(440, 880, 0.14, 'square', 0.12, 0);
    this.tone(660, 1320, 0.18, 'triangle', 0.14, 0.08);
  }

  public playPortalEnter(correct = true): void {
    if (correct) {
      this.tone(420, 1080, 0.16, 'sine', 0.12, 0);
    } else {
      this.tone(310, 175, 0.18, 'triangle', 0.11, 0);
    }
  }

  public playFootstep(speedRatio = 1): void {
    const pitch = 115 + Math.min(80, speedRatio * 35);
    this.tone(pitch, pitch * 0.65, 0.032, 'triangle', 0.035, 0);
  }

  public playLevelComplete(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, idx) => {
      this.tone(n, n * 1.03, 0.24, 'triangle', 0.15, idx * 0.085);
    });
  }

  public playVictory(): void {
    this.playLevelComplete();
  }

  public playClick(): void {
    this.tone(640, 780, 0.045, 'sine', 0.08, 0);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopMusicLoop();
    try {
      this.ctx?.close();
    } catch {
      // Ignore close error
    }
    this.ctx = null;
  }
}
