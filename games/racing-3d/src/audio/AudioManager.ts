export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterVolume = 0.75;
  private engineVolume = 0.65;
  private sfxVolume = 0.85;
  private disposed = false;

  private engineOscPrimary: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private skidNoiseNode: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  private lastGear = 1;

  public configure(muted: boolean, masterVolume = 0.75, engineVolume = 0.65, sfxVolume = 0.85): void {
    this.muted = muted;
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.engineVolume = Math.max(0, Math.min(1, engineVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (this.muted) {
      this.silenceContinuous();
    }
  }

  public getVolumes() {
    return {
      muted: this.muted,
      masterVolume: this.masterVolume,
      engineVolume: this.engineVolume,
      sfxVolume: this.sfxVolume,
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.muted || typeof window === 'undefined') return null;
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
  }

  public unlockFromUserGesture(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.engineOscPrimary) {
      this.setupContinuousLayers(ctx);
    }
  }

  private setupContinuousLayers(ctx: AudioContext): void {
    try {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 56;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 112;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start();
      osc2.start();

      this.engineOscPrimary = osc1;
      this.engineOscSub = osc2;
      this.engineFilter = filter;
      this.engineGain = gain;

      // Skid noise loop
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1250;
      skidFilter.Q.value = 2.4;

      const sGain = ctx.createGain();
      sGain.gain.value = 0.0001;

      noise.connect(skidFilter);
      skidFilter.connect(sGain);
      sGain.connect(ctx.destination);
      noise.start();

      this.skidNoiseNode = noise;
      this.skidGain = sGain;
    } catch {
      // Audio initialization is optional in restricted contexts
    }
  }

  public updateTelemetry(rpm: number, gear: number, speedKmh: number, isDrifting: boolean, active: boolean): void {
    if (!this.ctx || this.muted || !active) {
      this.silenceContinuous();
      return;
    }

    if (!this.engineOscPrimary) return;

    const now = this.ctx.currentTime;
    const normRpm = Math.max(0, Math.min(1, (rpm - 900) / 7000));
    const speedNorm = Math.max(0, Math.min(1.2, speedKmh / 200));
    const baseFreq = 48 + normRpm * 145 + speedNorm * 22;

    this.engineOscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engineOscSub?.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.035);
    this.engineFilter?.frequency.setTargetAtTime(260 + normRpm * 980 + speedNorm * 420, now, 0.045);

    const engVol = this.masterVolume * this.engineVolume * (0.045 + normRpm * 0.068 + speedNorm * 0.018);
    this.engineGain?.gain.setTargetAtTime(engVol, now, 0.045);

    if (gear !== this.lastGear && gear > this.lastGear && speedKmh > 25) {
      this.playTone(190, 0.05, 'triangle', 0.08);
    }
    this.lastGear = gear;

    // Subtle tire/wind rush scales smoothly past 100-200+ km/h; stronger screech during drifts
    const windVol = speedKmh > 70 ? Math.min(0.032, ((speedKmh - 70) / 140) * 0.032) : 0.0001;
    const targetSkid = this.masterVolume * this.sfxVolume * (isDrifting ? 0.095 : windVol);
    this.skidGain?.gain.setTargetAtTime(targetSkid, now, 0.06);
  }

  public silenceContinuous(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0.0001, now, 0.04);
    this.skidGain?.gain.setTargetAtTime(0.0001, now, 0.04);
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'triangle', gainScale = 0.18): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(Math.max(0.0001, this.masterVolume * this.sfxVolume * gainScale), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  public playCountdownBeep(isGo: boolean): void {
    this.playTone(isGo ? 880 : 440, isGo ? 0.28 : 0.12, 'triangle', isGo ? 0.24 : 0.16);
  }

  public playCheckpoint(): void {
    this.playTone(587.33, 0.08, 'triangle', 0.15);
    setTimeout(() => this.playTone(880, 0.15, 'triangle', 0.14), 65);
  }

  public playImpact(intensity = 0.6): void {
    this.playTone(95, 0.18, 'sawtooth', 0.14 + intensity * 0.14);
  }

  public playUiClick(): void {
    this.playTone(620, 0.04, 'sine', 0.07);
  }

  public playFinishFanfare(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.18), idx * 95);
    });
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.engineOscPrimary?.stop();
      this.engineOscSub?.stop();
      this.skidNoiseNode?.stop();
    } catch {
      // Already stopped
    }
    this.engineOscPrimary = null;
    this.engineOscSub = null;
    this.skidNoiseNode = null;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
