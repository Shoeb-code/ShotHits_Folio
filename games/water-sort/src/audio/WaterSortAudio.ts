export class WaterSortAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.75;
  private disposed = false;

  public configure(muted: boolean, volume = 0.75): void {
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
    this.playTone(580, 0.055, 'sine', 0.14, 0, 740);
  }

  public playSelect(): void {
    // Crisp crystal glass clink when lifting a tube
    this.playTone(1180, 0.09, 'sine', 0.14, 0, 1420);
    this.playTone(2360, 0.07, 'sine', 0.06, 0.005);
  }

  public playDeselect(): void {
    this.playTone(760, 0.07, 'sine', 0.1, 0, 560);
  }

  public playInvalid(): void {
    // Soft low dull glass thud
    this.playTone(170, 0.12, 'triangle', 0.18, 0, 115);
    this.playTone(135, 0.12, 'sine', 0.14, 0.07, 95);
  }

  public playPour(amount: number, destEndHeight: number): void {
    // Rising liquid bubble droplets synchronized to pour volume
    const droplets = Math.max(2, amount + 1);
    const baseFreq = 320 + destEndHeight * 42;
    for (let i = 0; i < droplets; i++) {
      const delay = 0.12 + i * 0.085;
      const f = baseFreq + i * 58;
      this.playTone(f, 0.11, 'sine', 0.13, delay, f * 1.32);
    }
  }

  public playTubeComplete(): void {
    this.playTone(659.25, 0.16, 'triangle', 0.16, 0.02);
    this.playTone(987.77, 0.24, 'sine', 0.16, 0.1);
  }

  public playVictory(): void {
    this.playTone(523.25, 0.15, 'triangle', 0.18, 0.0);
    this.playTone(659.25, 0.15, 'triangle', 0.18, 0.08);
    this.playTone(783.99, 0.18, 'triangle', 0.18, 0.16);
    this.playTone(1046.5, 0.36, 'sine', 0.22, 0.25);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
