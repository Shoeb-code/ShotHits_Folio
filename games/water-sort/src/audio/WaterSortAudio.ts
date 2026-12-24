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
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(580, 0.055, 'sine', 0.14, 0, 760);
  }

  public playSelect(): void {
    // Crisp borosilicate glass chime & soft upward whoosh
    this.playTone(1240, 0.095, 'sine', 0.13, 0, 1480);
    this.playTone(2480, 0.075, 'sine', 0.055, 0.008);
  }

  public playDeselect(): void {
    this.playTone(740, 0.075, 'sine', 0.095, 0, 540);
  }

  public playInvalid(): void {
    // Soft muted glass thud
    this.playTone(170, 0.11, 'triangle', 0.16, 0, 112);
    this.playTone(130, 0.11, 'sine', 0.12, 0.06, 92);
  }

  public playUndo(): void {
    this.playTone(620, 0.08, 'sine', 0.11, 0, 440);
    this.playTone(460, 0.09, 'sine', 0.08, 0.05, 360);
  }

  public playHint(): void {
    this.playTone(880, 0.11, 'sine', 0.11, 0, 1120);
    this.playTone(1320, 0.16, 'triangle', 0.09, 0.07);
  }

  public playPour(amount: number, destEndHeight: number): void {
    // Bottle swoosh into position + pitched liquid stream droplets + soft settle ripple
    this.playTone(340, 0.14, 'sine', 0.05, 0, 520);
    const droplets = Math.max(3, amount + 2);
    const baseFreq = 310 + destEndHeight * 44;
    for (let i = 0; i < droplets; i++) {
      const delay = 0.17 + i * 0.085;
      const f = baseFreq + i * 54;
      this.playTone(f, 0.12, 'sine', 0.12, delay, f * 1.35);
    }
    // Gentle final liquid settle resonance
    const settleDelay = 0.22 + droplets * 0.085;
    this.playTone(baseFreq + droplets * 48, 0.14, 'triangle', 0.08, settleDelay, baseFreq + droplets * 38);
  }

  public playTubeComplete(): void {
    this.playTone(659.25, 0.16, 'triangle', 0.15, 0.02);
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
