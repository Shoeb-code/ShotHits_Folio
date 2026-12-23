import type { PlacementGrade } from '../types.js';

// Major pentatonic ascending scale for musical combo satisfaction
const COMBO_FREQS = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class TowerAudio {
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
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 0.06, 'sine', 0.14, 0, 720);
  }

  public playSwingTurn(): void {
    // Very subtle airy movement pulse on sweep reversal
    this.playTone(190, 0.07, 'sine', 0.035, 0, 230);
  }

  public playPlacement(grade: PlacementGrade, combo: number): void {
    if (grade === 'perfect') {
      const idx = Math.min(COMBO_FREQS.length - 1, Math.max(0, combo - 1));
      const root = COMBO_FREQS[idx];
      this.playTone(root, 0.24, 'triangle', 0.22);
      this.playTone(root * 1.5, 0.28, 'sine', 0.14, 0.025);
      if (combo >= 5 && combo % 5 === 0) {
        this.playComboMilestone();
      }
      return;
    }

    if (grade === 'good') {
      this.playTone(290, 0.14, 'triangle', 0.18, 0, 230);
      this.playTone(435, 0.12, 'sine', 0.1, 0.01);
      this.playCutSlice();
    } else if (grade === 'close') {
      this.playTone(240, 0.15, 'triangle', 0.18, 0, 175);
      this.playCutSlice();
    } else if (grade === 'normal') {
      this.playTone(255, 0.14, 'triangle', 0.17, 0, 195);
      this.playCutSlice();
    }
  }

  private playCutSlice(): void {
    // Crisp ceramic/timber slice off + subtle falling descent
    this.playTone(420, 0.16, 'sine', 0.08, 0.04, 150);
  }

  public playComboMilestone(): void {
    this.playTone(523.25, 0.16, 'sine', 0.16, 0.04);
    this.playTone(659.25, 0.18, 'sine', 0.16, 0.1);
    this.playTone(783.99, 0.24, 'triangle', 0.16, 0.16);
  }

  public playLevelUp(): void {
    this.playTone(392.0, 0.14, 'triangle', 0.18, 0);
    this.playTone(493.88, 0.14, 'triangle', 0.18, 0.08);
    this.playTone(587.33, 0.16, 'triangle', 0.18, 0.16);
    this.playTone(783.99, 0.3, 'sine', 0.2, 0.24);
  }

  public playGameOver(): void {
    this.playTone(246.94, 0.22, 'triangle', 0.2, 0, 196.0);
    this.playTone(174.61, 0.36, 'sawtooth', 0.11, 0.14, 98.0);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
