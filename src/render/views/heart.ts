import { Container, Graphics, Sprite } from 'pixi.js';
import { PALETTE, TILE, WAVE } from '../../config';
import type { HeartState } from '../../sim/world';
import { glowTexture } from '../textures';

export function heartPath(g: Graphics, size: number, cx = 0, cy = 0): Graphics {
  // Classic parametric heart, normalised to ~size wide, centred.
  const pts: number[] = [];
  const n = 72;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push(cx + (x / 34) * size, cy + ((y + 2.5) / 34) * size);
  }
  return g.poly(pts);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Beat envelope for a heart at sim time t: swell before emission, kick after. */
export function heartPulse(h: HeartState, t: number): { scale: number; glow: number; kick: number; swell: number } {
  const until = h.nextEmit - t;
  const since = t - h.lastEmit;
  const swell = 1 - smooth(0, WAVE.telegraph, until);
  const sinceLub = WAVE.lubLead - until;
  const lub = sinceLub >= 0 && sinceLub < 0.4 ? Math.exp(-sinceLub * 14) : 0;
  const kick = since >= 0 ? Math.exp(-since * 8) : 0;
  const idle = Math.sin(t * 2.2 + h.index) * 0.025;
  return {
    scale: 1 + idle + 0.1 * swell + 0.08 * lub + 0.24 * kick,
    glow: 0.5 + 0.35 * swell + 0.2 * lub + 0.8 * kick,
    kick,
    swell,
  };
}

/** The heart: the strongest focal point. Crimson body, coral core, rings, bloom-fed glow. */
export class HeartView {
  readonly root = new Container();
  private glow = new Sprite(glowTexture());
  private rings = new Graphics();
  private body = new Graphics();

  constructor(readonly heart: HeartState) {
    this.root.position.set(heart.x * TILE, heart.y * TILE);
    this.glow.anchor.set(0.5);
    this.glow.tint = PALETTE.heartGlow;
    this.glow.blendMode = 'add';
    this.root.addChild(this.glow, this.rings, this.body);
    const s = TILE * 1.05;
    heartPath(this.body, s).fill(PALETTE.heartCore);
    heartPath(this.body, s * 0.62, 0, s * 0.02).fill({ color: PALETTE.heartInner, alpha: 0.9 });
    heartPath(this.body, s * 0.28, 0, s * 0.02).fill({ color: 0xffd8cc, alpha: 0.85 });
  }

  update(t: number, reduced: boolean): number {
    const p = heartPulse(this.heart, t);
    this.body.scale.set(p.scale);
    this.glow.width = this.glow.height = TILE * (3.2 + 1.6 * p.glow);
    this.glow.alpha = Math.min(1, (reduced ? 0.5 : 0.65) * p.glow);
    const g = this.rings.clear();
    const r0 = TILE * 0.95;
    g.circle(0, 0, r0 * (1 + 0.1 * p.swell + 0.25 * p.kick)).stroke({ width: 2, color: PALETTE.heartInner, alpha: 0.35 + 0.3 * p.swell });
    g.circle(0, 0, r0 * 1.45 * (1 + 0.35 * p.kick)).stroke({ width: 1.5, color: PALETTE.heartInner, alpha: 0.18 + 0.2 * p.kick });
    return p.glow;
  }
}
