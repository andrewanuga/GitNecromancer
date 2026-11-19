/**
 * Procedural Web Audio API Gothic Ambient Soundscape.
 * Strictly OFF by default (per `.kiro/steering/spooky-ux-accessibility.md`).
 * Generates subtle midnight wind (bandpass-filtered pink/white noise) and rare distant
 * cathedral chime harmonics with zero external audio assets.
 */
export class GothicSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private chimeTimer: number | null = null;
  private active = false;

  public isRunning(): boolean {
    return this.active;
  }

  public start(): void {
    if (this.active || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 1.8);
    master.connect(ctx.destination);

    // Wind layer: looping noise buffer through slow-modulated bandpass filter
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, ctx.currentTime);
    filter.Q.setValueAtTime(2.6, ctx.currentTime);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
    lfoGain.gain.setValueAtTime(110, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.35, ctx.currentTime);

    noise.connect(filter);
    filter.connect(windGain);
    windGain.connect(master);

    noise.start();
    lfo.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.active = true;

    // Subtle distant gothic chime every 8-14 seconds
    const scheduleChime = () => {
      if (!this.active || !this.ctx || !this.masterGain) return;
      this.playDistantChime();
      const delayMs = 8000 + Math.random() * 6500;
      this.chimeTimer = window.setTimeout(scheduleChime, delayMs);
    };
    this.chimeTimer = window.setTimeout(scheduleChime, 2400);
  }

  private playDistantChime(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Haunted D-minor pentatonic harmonics
    const notes = [293.66, 349.23, 440.0, 523.25, 587.33];
    const freq = notes[Math.floor(Math.random() * notes.length)];

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.01, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 4.3);
    overtone.stop(now + 4.3);
  }

  public stop(): void {
    this.active = false;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      } catch {
        // Ignore ramp errors on suspended context
      }
      const ctxToClose = this.ctx;
      window.setTimeout(() => {
        ctxToClose.close().catch(() => {});
      }, 420);
    }
    this.ctx = null;
    this.masterGain = null;
  }

  public toggle(): boolean {
    if (this.active) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }
}
