import { Application, Container, Graphics } from 'pixi.js';
import { FX, PALETTE, VIEW_H, VIEW_W } from '../config';
import type { SimEvent, World } from '../sim/world';
import { DebugOverlay } from './debug';
import { createBloom, createVignette } from './postfx';
import { KeyHints, TitleCard, Wordmark } from './title';
import { VolumePanel } from './volume';
import { BackgroundView } from './views/background';
import { DoorView } from './views/door';
import { HeartView } from './views/heart';
import { PlayerView } from './views/player';
import { ShardsView } from './views/shards';
import { TilesView } from './views/tiles';
import { WaveView } from './views/wave';

/** Owns the Pixi scene graph. Reads World state; never mutates it. */
export class Renderer {
  readonly app = new Application();
  /** Letterboxed 1920x1080 view root (read by the e2e centring test). */
  readonly root = new Container();
  private worldLayer = new Container();
  private overlay = new Container();
  private bg = new BackgroundView();
  private tiles = new TilesView();
  private door = new DoorView();
  private waveLayer = new Container();
  private heartLayer = new Container();
  private player = new PlayerView();
  private shards = new ShardsView();
  private waves: WaveView[] = [];
  private hearts: HeartView[] = [];
  private hints = new KeyHints();
  readonly title = new TitleCard();
  readonly volume = new VolumePanel();
  readonly debug = new DebugOverlay();
  private fade = new Graphics().rect(0, 0, VIEW_W, VIEW_H).fill(0x000000);
  private shake = 0;
  private shakeSeed = 0;
  reducedMotion = false;
  /** When true (freeze-frame screenshots), no camera shake or other non-deterministic motion. */
  deterministic = false;

  async init(): Promise<void> {
    await this.app.init({
      background: PALETTE.bgBottom,
      resizeTo: window,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
    });
    document.body.appendChild(this.app.canvas);
    this.worldLayer.addChild(
      this.bg.root,
      this.tiles.root,
      this.door.root,
      this.waveLayer,
      this.heartLayer,
      this.player.root,
      this.shards.root,
      this.debug.root,
    );
    this.worldLayer.filters = [createBloom(false)];
    this.overlay.addChild(createVignette(), new Wordmark().root, this.hints.root);
    this.title.root.visible = false;
    this.fade.alpha = 0;
    this.root.addChild(this.worldLayer, this.overlay, this.title.root, this.volume.root, this.fade);
    this.app.stage.addChild(this.root);
    // A clip mask keeps the letterboxed view crisp at any aspect ratio.
    const clip = new Graphics().rect(0, 0, VIEW_W, VIEW_H).fill(0xffffff);
    this.root.addChild(clip);
    this.root.mask = clip;
    this.app.renderer.on('resize', () => this.layout());
    this.layout();
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.worldLayer.filters = [createBloom(on)];
  }

  private layout(): void {
    // `screen` is in CSS pixels already (don't divide by resolution, or high-DPI displays mis-centre).
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const s = Math.min(w / VIEW_W, h / VIEW_H);
    this.root.scale.set(s);
    this.root.position.set(Math.round((w - VIEW_W * s) / 2), Math.round((h - VIEW_H * s) / 2));
  }

  setWorld(world: World): void {
    this.bg.setLevel(world);
    this.tiles.reset();
    this.door.setLevel(world);
    this.shards.reset();
    this.hints.setLevel(world);
    for (const v of this.waves) v.root.destroy({ children: true });
    for (const v of this.hearts) v.root.destroy({ children: true });
    this.waves = world.hearts.map((h) => new WaveView(h.index));
    this.hearts = world.hearts.map((h) => new HeartView(h));
    this.waves.forEach((v) => this.waveLayer.addChild(v.root));
    this.hearts.forEach((v) => this.heartLayer.addChild(v.root));
    this.shake = 0;
  }

  onEvents(world: World, events: SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'shatter') {
        const h = world.hearts[e.heart];
        this.shards.burst(world, e.tx + 0.5, e.ty + 0.5, h.x, h.y, e.t, 'weak');
      } else if (e.type === 'death') {
        const h = world.hearts[e.heart] ?? { x: e.x, y: e.y + 1 };
        this.shards.burst(world, e.x, e.y, h.x, h.y, e.t, 'player');
        this.addShake(FX.shakeOnDeath);
      } else if (e.type === 'wave') {
        this.addShake(FX.shakeOnBeat);
      }
    }
  }

  private addShake(amount: number): void {
    if (this.reducedMotion || this.deterministic) return;
    this.shake = Math.max(this.shake, amount);
  }

  /** @param px,py interpolated player position (tiles) */
  render(world: World, px: number, py: number, realDt: number, moved: boolean): void {
    const pulses = this.hearts.map((v) => v.update(world.t, this.reducedMotion));
    this.bg.update(world, pulses.map((p) => Math.min(1, p - 0.5)));
    this.tiles.update(world);
    this.door.update(world);
    for (const v of this.waves) v.update(world);
    this.player.update(world, px, py);
    this.shards.update(world.t);
    this.hints.update(world, moved);
    this.debug.update(world);

    this.shake *= Math.exp(-realDt * 9);
    if (this.shake < 0.05) this.shake = 0;
    this.shakeSeed += realDt * 60;
    this.worldLayer.position.set(Math.sin(this.shakeSeed * 1.7) * this.shake, Math.cos(this.shakeSeed * 2.3) * this.shake);
  }

  setFade(alpha: number): void {
    this.fade.alpha = Math.max(0, Math.min(1, alpha));
  }

  showTitle(visible: boolean): void {
    this.title.root.visible = visible;
  }
}
