import { AUDIO, MUSIC } from '../config';
import { crossfadeLoop, volumeToGain } from './mix';
import playMusicUrl from './music/play-drone.mp3';
import titleMusicUrl from './music/title-drone.mp3';

export type MusicScene = 'title' | 'play';

const MUSIC_URL: Record<MusicScene, string> = { title: titleMusicUrl, play: playMusicUrl };

/**
 * WebAudio sound. Two buses, each with its own user volume:
 *  - effects: the heartbeat is the game's metronome ("lub" telegraph, "dub" on emission), plus
 *    glassy shatters, a death burst and a door chime. All synthesised, no files.
 *  - music: two looping ambient drones (`music/*-drone.mp3`), one for the title/end card and one for
 *    play, cross-faded when the scene changes. Started on the first user gesture.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastShatter = 0;
  private shatterBudget = 0;
  private musicStarted = false;
  private scene: MusicScene = 'title';
  private sceneFades: Partial<Record<MusicScene, GainNode>> = {};
  muted = false;
  /** True once the music clip has decoded and started looping. */
  musicPlaying = false;
  /** Slider positions, 0..1. Set before or after unlock; applied when the context exists. */
  sfxVolume: number = AUDIO.defaultSfx;
  musicVolume: number = AUDIO.defaultMusic;

  /** Must be called from a user gesture (keydown, pointerdown) before anything is audible. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.sfxBus = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.sfxBus.connect(comp).connect(ctx.destination);
    // Music skips the compressor so the heartbeat never pumps it.
    this.musicBus = ctx.createGain();
    this.musicBus.connect(ctx.destination);
    this.applyVolumes(true);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // A hidden tab should be silent.
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
    void this.startMusic();
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = v;
    this.applyVolumes(false);
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    this.applyVolumes(false);
  }

  private applyVolumes(immediate: boolean): void {
    if (!this.ctx || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    const set = (g: GainNode, value: number) =>
      immediate ? (g.gain.value = value) : g.gain.setTargetAtTime(value, t, AUDIO.gainSmoothing);
    set(this.sfxBus, AUDIO.sfxBase * volumeToGain(this.sfxVolume));
    set(this.musicBus, AUDIO.musicBase * volumeToGain(this.musicVolume));
  }

  /** Which music bed is audible. Cheap to call every frame; cross-fades when it changes. */
  setScene(scene: MusicScene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    for (const s of ['title', 'play'] as const) this.fadeScene(s, AUDIO.sceneFade);
  }

  private fadeScene(scene: MusicScene, seconds: number): void {
    const fade = this.sceneFades[scene];
    if (!fade || !this.ctx) return;
    // setTarget (never a linear ramp) so a change mid-fade just bends toward the new target.
    fade.gain.setTargetAtTime(scene === this.scene ? 1 : 0, this.ctx.currentTime, seconds / 3);
  }

  /** Fetch, decode and loop both beds, the current scene's first. Failure leaves the game silent but playable. */
  private async startMusic(): Promise<void> {
    if (!this.ctx || this.musicStarted) return;
    this.musicStarted = true;
    const first = this.scene;
    await this.startBed(first);
    await this.startBed(first === 'title' ? 'play' : 'title');
  }

  private async startBed(scene: MusicScene): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    try {
      const res = await fetch(MUSIC_URL[scene]);
      const clip = await ctx.decodeAudioData(await res.arrayBuffer());
      const channels = Array.from({ length: clip.numberOfChannels }, (_, c) => clip.getChannelData(c));
      const looped = crossfadeLoop(channels, MUSIC[scene].crossfade * clip.sampleRate);
      const buffer = ctx.createBuffer(looped.length, looped[0].length, clip.sampleRate);
      looped.forEach((data, c) => buffer.copyToChannel(data as Float32Array<ArrayBuffer>, c));
      const level = ctx.createGain();
      level.gain.value = MUSIC[scene].gain;
      const fade = ctx.createGain();
      fade.gain.value = 0;
      this.sceneFades[scene] = fade;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(level).connect(fade).connect(this.musicBus);
      src.start();
      // The first bed fades in slowly; a bed that finishes loading later joins at the scene's current state.
      this.fadeScene(scene, this.musicPlaying ? AUDIO.sceneFade : AUDIO.musicFadeIn);
      this.musicPlaying = true;
    } catch (e) {
      console.warn(`[cadence] ${scene} music failed to load`, e);
    }
  }

  private out(pan: number): AudioNode | null {
    if (!this.ctx || !this.sfxBus || this.muted) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.sfxBus);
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
    this.thump(pan * 0.5, 58, 38, 0.13, 0.5 * AUDIO.heartGain);
  }

  dub(pan: number): void {
    this.thump(pan * 0.5, 72, 40, 0.17, 0.85 * AUDIO.heartGain);
    this.noiseBurst(pan * 0.5, 'bandpass', 520, 110, 0.55, 0.12 * AUDIO.heartGain); // the wave's breath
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
      setTimeout(() => this.ping(0, f, 1.4, 0.07 * AUDIO.doorGain, 'sine'), i * 90);
    });
  }

  grab(pan: number): void {
    this.thump(pan, 180, 120, 0.06, 0.12);
  }
}
