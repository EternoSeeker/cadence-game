import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { AUDIO, PALETTE, VIEW_W } from '../config';

export type VolumeKind = 'music' | 'sfx';

const TRACK_X = 28; // track starts this far right of the icon centre
const TRACK_W = 150;
const ROW_GAP = 46;
const MARGIN = 44; // matches the wordmark's margin on the left
const TOP = 47; // centre of the first row, level with the wordmark

/**
 * Two icon-only volume sliders in the top-right corner (music, effects). No text, per the UI rules.
 * Always shown on the title / end card, and flashed briefly in play when a volume key is pressed.
 * Drag or click a bar with the mouse, or use the keys (handled in `game.ts`).
 */
export class VolumePanel {
  readonly root = new Container();
  /** Called whenever the user moves a slider with the pointer. */
  onInput: (kind: VolumeKind, value: number) => void = () => {};
  /** Called on the first pointer press (a user gesture, so audio can start). */
  onGesture: () => void = () => {};
  private sliders: Record<VolumeKind, Slider>;
  private holdUntil = 0;
  private shown = 0;
  private lastT = 0;

  constructor() {
    this.sliders = {
      music: new Slider('music', 0, (v) => this.input('music', v)),
      sfx: new Slider('sfx', ROW_GAP, (v) => this.input('sfx', v)),
    };
    this.root.position.set(VIEW_W - MARGIN - TRACK_X - TRACK_W, TOP);
    this.root.addChild(this.sliders.music.root, this.sliders.sfx.root);
    this.root.visible = false;
  }

  private input(kind: VolumeKind, value: number): void {
    this.onGesture();
    this.onInput(kind, value);
  }

  setValue(kind: VolumeKind, value: number): void {
    this.sliders[kind].setValue(value);
  }

  /** Reveal the panel for `AUDIO.panelHold` seconds (in-game volume key feedback). */
  flash(realT: number): void {
    this.holdUntil = realT + AUDIO.panelHold;
  }

  get dragging(): boolean {
    return this.sliders.music.dragging || this.sliders.sfx.dragging;
  }

  /** @param pinned keep it shown (title and end cards) */
  update(realT: number, pinned: boolean): void {
    const dt = Math.min(0.1, Math.max(0, realT - this.lastT));
    this.lastT = realT;
    const show = pinned || this.dragging || realT < this.holdUntil;
    this.shown += ((show ? 1 : 0) - this.shown) * Math.min(1, dt * 9);
    if (!show && this.shown < 0.02) this.shown = 0;
    this.root.visible = this.shown > 0;
    this.root.alpha = this.shown;
  }
}

class Slider {
  readonly root = new Container();
  dragging = false;
  private value = 0;
  private hot = false;
  private icon = new Graphics();
  private bar = new Graphics();

  constructor(
    private readonly kind: VolumeKind,
    y: number,
    private readonly onInput: (v: number) => void,
  ) {
    this.root.position.set(0, y);
    this.root.addChild(this.icon, this.bar);
    this.root.eventMode = 'static';
    this.root.cursor = 'pointer';
    this.root.hitArea = new Rectangle(-18, -20, TRACK_X + TRACK_W + 34, 40);
    this.root.on('pointerdown', (e: FederatedPointerEvent) => {
      this.dragging = true;
      this.fromPointer(e);
    });
    this.root.on('globalpointermove', (e: FederatedPointerEvent) => {
      if (this.dragging) this.fromPointer(e);
    });
    const release = () => (this.dragging = false);
    this.root.on('pointerup', release);
    this.root.on('pointerupoutside', release);
    this.root.on('pointerover', () => {
      this.hot = true;
      this.draw();
    });
    this.root.on('pointerout', () => {
      this.hot = false;
      this.draw();
    });
    this.draw();
  }

  setValue(v: number): void {
    this.value = Math.max(0, Math.min(1, v));
    this.draw();
  }

  private fromPointer(e: FederatedPointerEvent): void {
    const x = this.bar.toLocal(e.global).x - TRACK_X;
    // Snap the ends so "all the way left" is a true zero (mute) and "all the way right" is full.
    const v = Math.round(Math.max(0, Math.min(1, x / TRACK_W)) * 100) / 100;
    this.setValue(v);
    this.onInput(v);
  }

  private draw(): void {
    const c = PALETTE.ui;
    const lit = this.hot || this.dragging;
    const g = this.bar.clear();
    g.roundRect(TRACK_X, -1.5, TRACK_W, 3, 1.5).fill({ color: c, alpha: 0.22 });
    if (this.value > 0) g.roundRect(TRACK_X, -1.5, TRACK_W * this.value, 3, 1.5).fill({ color: c, alpha: lit ? 0.9 : 0.62 });
    g.circle(TRACK_X + TRACK_W * this.value, 0, lit ? 8 : 6).fill({ color: c, alpha: lit ? 1 : 0.8 });
    this.drawIcon(c, lit ? 0.95 : 0.7);
  }

  private drawIcon(color: number, alpha: number): void {
    const g = this.icon.clear();
    if (this.kind === 'sfx') {
      g.poly([-10, -4, -5, -4, 0, -9, 0, 9, -5, 4, -10, 4]).fill({ color, alpha });
      // Sound arcs grow with the level; none when muted.
      const arcs = this.value <= 0 ? 0 : this.value < 0.5 ? 1 : 2;
      for (let i = 1; i <= arcs; i++) {
        const r = 4 + i * 4.5;
        g.moveTo(r * Math.cos(-0.85), r * Math.sin(-0.85))
          .arc(0, 0, r, -0.85, 0.85)
          .stroke({ width: 1.8, color, alpha, cap: 'round' });
      }
    } else {
      // An eighth note.
      g.ellipse(-4, 6, 5, 3.6).fill({ color, alpha });
      g.rect(0.2, -10, 1.9, 16).fill({ color, alpha });
      g.moveTo(2.1, -10)
        .bezierCurveTo(8, -8, 10, -3, 7, 2)
        .stroke({ width: 1.8, color, alpha, cap: 'round' });
    }
    if (this.value <= 0) g.moveTo(-11, -11).lineTo(11, 11).stroke({ width: 2, color, alpha, cap: 'round' });
  }
}
