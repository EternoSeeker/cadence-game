/**
 * Procedural WebAudio sound: the heartbeat is the game's metronome ("lub" telegraph,
 * "dub" on emission), plus glassy shatters, a death burst and a door chime.
 * No audio files: everything is synthesised, so the bundle stays tiny.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastShatter = 0;
  private shatterBudget = 0;
  muted = false;

  /** Must be called from a user gesture (keydown) before anything is audible. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private out(pan: number): AudioNode | null {
    if (!this.ctx || !this.master || this.muted) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.master);
    return p;
  }

  private thump(pan: number, f0: number, f1: number, dur: number, gain: number): void {
    const dest = this.out(pan);
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur * 1.7);
  }

  private noiseBurst(pan: number, type: BiquadFilterType, f0: number, f1: number, dur: number, gain: number): void {
    const dest = this.out(pan);
    if (!dest || !this.ctx || !this.noise) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  private ping(pan: number, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle'): void {
    const dest = this.out(pan);
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  lub(pan: number): void {
    this.thump(pan * 0.5, 58, 38, 0.13, 0.5);
  }

  dub(pan: number): void {
    this.thump(pan * 0.5, 72, 40, 0.17, 0.85);
    this.noiseBurst(pan * 0.5, 'bandpass', 520, 110, 0.55, 0.12); // the wave's breath
  }

  shatter(pan: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShatter > 0.06) this.shatterBudget = 3;
    if (this.shatterBudget-- <= 0) return;
    this.lastShatter = now;
    this.noiseBurst(pan, 'highpass', 2600, 1400, 0.16, 0.16);
    this.ping(pan, 1900 + Math.random() * 1400, 0.22, 0.05);
    this.ping(pan, 3100 + Math.random() * 900, 0.14, 0.03, 'sine');
  }

  death(pan: number): void {
    this.noiseBurst(pan, 'highpass', 3000, 900, 0.35, 0.28);
    for (let i = 0; i < 4; i++) this.ping(pan, 1500 + i * 520 + Math.random() * 200, 0.3 + i * 0.05, 0.05);
    const dest = this.out(pan);
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.5);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.6);
  }

  win(): void {
    [523.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.ping(0, f, 1.4, 0.07, 'sine'), i * 90);
    });
  }

  grab(pan: number): void {
    this.thump(pan, 180, 120, 0.06, 0.12);
  }
}
