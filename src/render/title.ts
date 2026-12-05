import { Container, Graphics, Text } from 'pixi.js';
import { PALETTE, TILE, VIEW_H, VIEW_W } from '../config';
import type { World } from '../sim/world';
import { heartPath } from './views/heart';

const FONT = '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

/** The only text in the game: the small "CADENCE" wordmark (and a bigger one on the title). */
export class Wordmark {
  readonly root = new Text({
    text: 'CADENCE',
    style: { fontFamily: FONT, fontSize: 22, fontWeight: '300', letterSpacing: 11, fill: PALETTE.ui },
  });
  constructor() {
    this.root.alpha = 0.32;
    this.root.position.set(44, 34);
  }
}

/**
 * Faint keycaps carved into the ground under the spawn (level 1 only). No words:
 * the player already knows the controls; this is a quiet reminder that fades
 * once they start moving.
 */
export class KeyHints {
  readonly root = new Container();
  private shownAt = -1;

  setLevel(world: World): void {
    this.root.removeChildren();
    this.shownAt = -1;
    if (!world.level.flags.has('keys')) return;
    const s = 34;
    const gap = 6;
    const ox = Math.max(12, world.level.spawn.x * TILE - s * 1.5);
    const oy = 14.8 * TILE;
    const keys: [string, number, number][] = [
      ['W', 1, 0],
      ['A', 0, 1],
      ['S', 1, 1],
      ['D', 2, 1],
      ['F', 3.4, 1],
    ];
    for (const [k, cx, cy] of keys) {
      const cap = new Container();
      cap.position.set(ox + cx * (s + gap), oy + cy * (s + gap));
      const g = new Graphics().roundRect(0, 0, s, s, 6).stroke({ width: 1.5, color: PALETTE.ui, alpha: 0.5 });
      const t = new Text({ text: k, style: { fontFamily: FONT, fontSize: 15, fill: PALETTE.ui } });
      t.anchor.set(0.5);
      t.position.set(s / 2, s / 2 + 1);
      t.alpha = 0.7;
      cap.addChild(g, t);
      this.root.addChild(cap);
    }
    this.root.alpha = 0.55;
  }

  update(world: World, moved: boolean): void {
    if (this.root.children.length === 0) return;
    if (moved && this.shownAt < 0) this.shownAt = world.t;
    const a = this.shownAt < 0 ? 1 : Math.max(0, 1 - (world.t - this.shownAt - 2.5) / 1.5);
    this.root.alpha = 0.55 * a;
  }
}

/** Title / end card: wordmark, a beating heart, and level dots (unlocked = filled). */
export class TitleCard {
  readonly root = new Container();
  private heart = new Graphics();
  private dots = new Graphics();
  private word: Text;

  constructor() {
    const bg = new Graphics().rect(0, 0, VIEW_W, VIEW_H).fill({ color: PALETTE.bgBottom, alpha: 0.86 });
    this.word = new Text({
      text: 'CADENCE',
      style: { fontFamily: FONT, fontSize: 92, fontWeight: '200', letterSpacing: 34, fill: PALETTE.ui },
    });
    this.word.anchor.set(0.5);
    this.word.position.set(VIEW_W / 2 + 17, VIEW_H * 0.4);
    this.word.alpha = 0.9;
    this.heart.position.set(VIEW_W / 2, VIEW_H * 0.58);
    heartPath(this.heart, 64).fill(PALETTE.heartCore);
    heartPath(this.heart, 40, 0, 1).fill({ color: PALETTE.heartInner, alpha: 0.9 });
    this.dots.position.set(VIEW_W / 2, VIEW_H * 0.72);
    this.root.addChild(bg, this.word, this.heart, this.dots);
  }

  setProgress(unlocked: number, total: number, selected: number): void {
    const g = this.dots.clear();
    const gap = 30;
    const x0 = -((total - 1) * gap) / 2;
    for (let i = 0; i < total; i++) {
      const x = x0 + i * gap;
      if (i < unlocked) g.circle(x, 0, i === selected ? 6 : 4).fill({ color: PALETTE.ui, alpha: i === selected ? 0.85 : 0.45 });
      else g.circle(x, 0, 4).stroke({ width: 1.5, color: PALETTE.ui, alpha: 0.25 });
    }
  }

  update(realT: number): void {
    const beat = realT % 1.6;
    const k = Math.exp(-beat * 7) + 0.5 * Math.exp(-Math.max(0, beat - 0.28) * 9) * (beat > 0.28 ? 1 : 0);
    this.heart.scale.set(1 + 0.12 * k);
  }
}
