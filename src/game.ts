import { AUDIO, DT, FLOW, SIM_HZ } from './config';
import type { Keyboard } from './core/keyboard';
import type { Sound } from './audio/heartbeat';
import { stepVolume } from './audio/mix';
import type { Renderer } from './render/renderer';
import type { VolumeKind } from './render/volume';
import { compressMasks, expandReplay, type InputMask, type Replay } from './sim/input';
import type { LevelDef } from './sim/level';
import { World, type SimEvent } from './sim/world';

type Mode = 'title' | 'play' | 'frozen' | 'end';

export interface GameOptions {
  startLevel: number;
  /** Freeze the sim at this time (screenshots). */
  freezeT: number | null;
  /** Inputs to drive the sim with (freeze-frame or autoplay). */
  replay: Replay | null;
  /** Play the replay in real time, then hand control to the keyboard. */
  autoplay: boolean;
  skipTitle: boolean;
}

const STORE_UNLOCKED = 'cadence.unlocked';
const STORE_REDUCED = 'cadence.reducedMotion';
const STORE_MUSIC = 'cadence.musicVolume';
const STORE_SFX = 'cadence.sfxVolume';

/** Physical keys (layout-independent) for the volume sliders: [ ] music, - = effects. */
const VOLUME_KEYS: Record<string, [VolumeKind, 1 | -1]> = {
  BracketLeft: ['music', -1],
  BracketRight: ['music', 1],
  Minus: ['sfx', -1],
  Equal: ['sfx', 1],
  NumpadSubtract: ['sfx', -1],
  NumpadAdd: ['sfx', 1],
};

function store(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function loadVolume(key: string, fallback: number): number {
  const raw = store(key);
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

export class Game {
  mode: Mode = 'title';
  world!: World;
  index = 0;
  private acc = 0;
  private prevX = 0;
  private prevY = 0;
  private recording: InputMask[] = [];
  private autoplay: InputMask[] | null = null;
  private moved = false;
  private realT = 0;
  private fading: { dir: 1 | -1; t: number; then?: () => void } | null = null;
  private unlocked: number;
  private selected = 0;
  /** Set once a frame has been rendered after setup; Playwright waits on it. */
  ready = false;

  constructor(
    private readonly levels: LevelDef[],
    readonly renderer: Renderer,
    private readonly sound: Sound,
    private readonly keys: Keyboard,
    private readonly opts: GameOptions,
  ) {
    this.unlocked = Math.max(1, Math.min(levels.length, Number(store(STORE_UNLOCKED)) || 1));
    this.renderer.setReducedMotion(store(STORE_REDUCED) === '1');
    this.setVolume('music', loadVolume(STORE_MUSIC, AUDIO.defaultMusic));
    this.setVolume('sfx', loadVolume(STORE_SFX, AUDIO.defaultSfx));
    this.renderer.volume.onInput = (kind, v) => this.setVolume(kind, v);
    // Browsers only allow audio after a user gesture; a click on the canvas counts too.
    this.renderer.volume.onGesture = () => this.sound.unlock();
    window.addEventListener('pointerdown', () => this.sound.unlock());
  }

  /** Apply, show and remember one volume (slider position 0..1). */
  private setVolume(kind: VolumeKind, v: number): void {
    if (kind === 'music') this.sound.setMusicVolume(v);
    else this.sound.setSfxVolume(v);
    this.renderer.volume.setValue(kind, v);
    store(kind === 'music' ? STORE_MUSIC : STORE_SFX, String(v));
  }

  start(): void {
    const { startLevel, freezeT, replay, autoplay, skipTitle } = this.opts;
    const idx = startLevel >= 0 ? startLevel : Math.min(this.unlocked, this.levels.length) - 1;
    this.selected = idx;
    if (freezeT !== null) {
      this.renderer.deterministic = true;
      this.loadLevel(idx);
      const masks = replay ? expandReplay(replay.steps, SIM_HZ) : [];
      const ticks = Math.round(freezeT / DT);
      for (let i = 0; i < ticks; i++) this.tick(masks[i] ?? 0, false);
      this.mode = 'frozen';
      return;
    }
    if (skipTitle || startLevel >= 0) {
      this.loadLevel(idx);
      if (autoplay && replay) this.autoplay = expandReplay(replay.steps, SIM_HZ);
      this.mode = 'play';
      return;
    }
    this.loadLevel(idx);
    this.mode = 'title';
    this.renderer.showTitle(true);
    this.renderer.title.setProgress(this.unlocked, this.levels.length, this.selected);
  }

  private loadLevel(i: number): void {
    this.index = i;
    this.world = new World(this.levels[i]);
    this.prevX = this.world.player.x;
    this.prevY = this.world.player.y;
    this.recording = [];
    this.moved = false;
    this.acc = 0;
    this.renderer.setWorld(this.world);
  }

  private fadeTo(then: () => void): void {
    if (this.fading?.dir === 1) return;
    this.fading = { dir: 1, t: 0, then };
  }

  private restart(): void {
    this.fadeTo(() => this.loadLevel(this.index));
  }

  private handleCommands(): void {
    const pressed = this.keys.drainPressed();
    if (pressed.length) this.sound.unlock();
    for (const code of pressed) {
      if (code === 'KeyM') {
        const on = !this.renderer.reducedMotion;
        this.renderer.setReducedMotion(on);
        store(STORE_REDUCED, on ? '1' : '0');
        continue;
      }
      const vol = VOLUME_KEYS[code];
      if (vol) {
        const [kind, dir] = vol;
        const now = kind === 'music' ? this.sound.musicVolume : this.sound.sfxVolume;
        this.setVolume(kind, stepVolume(now, dir, AUDIO.volumeStep));
        this.renderer.volume.flash(this.realT);
        if (kind === 'sfx') this.sound.lub(0); // let them hear the new level
        continue;
      }
      if (code === 'Backquote') {
        this.renderer.debug.enabled = !this.renderer.debug.enabled;
        continue;
      }
      if (this.mode === 'title' || this.mode === 'end') {
        const digit = /^Digit([1-9])$/.exec(code);
        if (digit) {
          const n = Number(digit[1]) - 1;
          if (n < this.unlocked) this.selected = n;
          this.renderer.title.setProgress(this.unlocked, this.levels.length, this.selected);
          continue;
        }
        if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'KeyA' || code === 'KeyD') {
          const d = code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1;
          this.selected = Math.max(0, Math.min(this.unlocked - 1, this.selected + d));
          this.renderer.title.setProgress(this.unlocked, this.levels.length, this.selected);
          continue;
        }
        const target = this.mode === 'end' ? 0 : this.selected;
        this.fadeTo(() => {
          this.renderer.showTitle(false);
          this.loadLevel(target);
          this.mode = 'play';
        });
        continue;
      }
      if (this.mode === 'play') {
        if (code === 'KeyR') this.restart();
        else if (code === 'Escape') {
          this.fadeTo(() => {
            this.mode = 'title';
            this.selected = this.index;
            this.renderer.title.setProgress(this.unlocked, this.levels.length, this.selected);
            this.renderer.showTitle(true);
          });
        }
      }
    }
  }

  private tick(mask: InputMask, live: boolean): void {
    const p = this.world.player;
    this.prevX = p.x;
    this.prevY = p.y;
    if (mask !== 0) this.moved = true;
    this.recording.push(mask);
    this.world.step(mask);
    const events = this.world.drainEvents();
    this.renderer.onEvents(this.world, events);
    if (live) this.playSounds(events);
  }

  private playSounds(events: SimEvent[]): void {
    const pan = (x: number) => (x / this.world.w) * 2 - 1;
    for (const e of events) {
      switch (e.type) {
        case 'lub':
          this.sound.lub(pan(this.world.hearts[e.heart].x));
          break;
        case 'wave':
          this.sound.dub(pan(this.world.hearts[e.heart].x));
          break;
        case 'shatter':
          this.sound.shatter(pan(e.tx));
          break;
        case 'death':
          this.sound.death(pan(e.x));
          break;
        case 'win':
          this.sound.win();
          break;
        case 'grab':
          this.sound.grab(pan(this.world.player.x));
          break;
      }
    }
  }

  private afterTick(): void {
    const w = this.world;
    if (w.status === 'dead' && w.t - w.statusT >= FLOW.deathDelay) this.restart();
    if (w.status === 'won' && w.t - w.statusT >= FLOW.winDelay) {
      if (import.meta.env.DEV) {
        const replay: Replay = { level: w.level.id, steps: compressMasks(this.recording, SIM_HZ) };
        (window as unknown as { __lastReplay: Replay }).__lastReplay = replay;
        console.info(`[cadence] winning replay for ${w.level.id}:\n${JSON.stringify(replay)}`);
      }
      const next = this.index + 1;
      this.unlocked = Math.max(this.unlocked, Math.min(this.levels.length, next + 1));
      store(STORE_UNLOCKED, String(this.unlocked));
      this.fadeTo(() => {
        if (next < this.levels.length) this.loadLevel(next);
        else {
          this.mode = 'end';
          this.selected = 0;
          this.renderer.title.setProgress(this.unlocked, this.levels.length, -1);
          this.renderer.showTitle(true);
        }
      });
    }
  }

  frame(realDt: number): void {
    realDt = Math.min(realDt, 0.25);
    this.realT += realDt;
    this.handleCommands();

    if (this.mode === 'play' || this.mode === 'title' || this.mode === 'end') {
      // The title screen keeps the level beating behind it (attract mode, no input).
      this.acc += realDt;
      while (this.acc >= DT) {
        this.acc -= DT;
        let mask = 0;
        if (this.mode === 'play') {
          if (this.autoplay && this.autoplay.length) mask = this.autoplay.shift()!;
          else {
            this.autoplay = null;
            mask = this.keys.mask();
          }
        }
        this.tick(mask, this.mode === 'play');
        if (this.mode === 'play') this.afterTick();
        else if (this.world.status !== 'playing') this.loadLevel(this.index);
      }
    }

    if (this.fading) {
      const f = this.fading;
      f.t += realDt / FLOW.fadeTime;
      if (f.dir === 1 && f.t >= 1) {
        f.then?.();
        this.fading = { dir: -1, t: 0 };
      } else if (f.dir === -1 && f.t >= 1) this.fading = null;
      this.renderer.setFade(this.fading ? (this.fading.dir === 1 ? this.fading.t : 1 - this.fading.t) : 0);
    }

    const alpha = this.mode === 'frozen' ? 1 : this.acc / DT;
    const p = this.world.player;
    const px = this.prevX + (p.x - this.prevX) * alpha;
    const py = this.prevY + (p.y - this.prevY) * alpha;
    this.renderer.title.update(this.realT);
    const onCard = this.mode === 'title' || this.mode === 'end';
    this.sound.setScene(onCard ? 'title' : 'play');
    this.renderer.volume.update(this.realT, onCard);
    this.renderer.render(this.world, px, py, realDt, this.moved || this.keys.anyPressed);
    this.ready = true;
  }
}
