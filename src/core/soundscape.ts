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

  /**
   * Death knell — a slow, heavy single church-bell toll played when a tombstone is selected.
   * Works even when the ambient soundscape is OFF (uses a fresh short-lived AudioContext).
   */
  public playDeathKnell(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Fundamental bell tone: low D2 (73.4 Hz) + strong 2nd partial D3 (146.8 Hz)
      const freqs = [73.42, 146.83, 220.0, 293.66];
      const decays = [4.8, 3.6, 2.4, 1.8];
      const gains  = [0.22, 0.14, 0.07, 0.04];

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.9, now + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 5.5);
      master.connect(ctx.destination);

      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const g   = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        g.gain.setValueAtTime(gains[i], now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + decays[i]);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + decays[i] + 0.1);
      }

      // Low rumble clunk — the stone lid closing
      const bufSize = ctx.sampleRate * 0.18;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(180, now);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      noise.start(now);

      window.setTimeout(() => ctx.close().catch(() => {}), 6500);
    } catch {
      // Silently ignore if AudioContext is blocked (e.g. autoplay policy)
    }
  }

  /**
   * Resurrection chime — a rising ethereal chord played when resurrection output is ready.
   * Uses a fresh short-lived AudioContext so it works independent of the ambient soundscape.
   */
  public playResurrectionChime(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      master.connect(ctx.destination);

      // Rising arpeggio: D4 → F#4 → A4 → D5 (D-major — life restored)
      const notes = [293.66, 369.99, 440.0, 587.33];
      notes.forEach((freq, i) => {
        const osc  = ctx.createOscillator();
        const g    = ctx.createGain();
        const startT = now + i * 0.11;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startT);
        g.gain.setValueAtTime(0.0001, startT);
        g.gain.exponentialRampToValueAtTime(0.12 - i * 0.015, startT + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, startT + 2.6 - i * 0.1);
        osc.connect(g);
        g.connect(master);
        osc.start(startT);
        osc.stop(startT + 2.8);
      });

      // Shimmer overtone — high teal sparkle
      const shimmer = ctx.createOscillator();
      const shimG   = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1174.66, now + 0.3); // D6
      shimG.gain.setValueAtTime(0.0001, now + 0.3);
      shimG.gain.exponentialRampToValueAtTime(0.06, now + 0.38);
      shimG.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      shimmer.connect(shimG);
      shimG.connect(master);
      shimmer.start(now + 0.3);
      shimmer.stop(now + 2.3);

      window.setTimeout(() => ctx.close().catch(() => {}), 3500);
    } catch {
      // Silently ignore
    }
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
