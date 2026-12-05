import { Container, Graphics } from 'pixi.js';
import { PALETTE, TILE } from '../../config';
import { visibilityPolygon } from '../../sim/visibility';
import { waveFrontRadius } from '../../sim/wave';
import type { World } from '../../sim/world';

const SAMPLES = 200;

/**
 * Draws every live wave of one heart as a luminous ring, masked by the heart's
 * visibility polygon. The ring is drawn from `waveFrontRadius` (the same function
 * the sim hit-tests), and the mask uses the same occluders as `segmentBlocked`,
 * so the light you see stopping at a strong block is exactly what the sim does.
 */
export class WaveView {
  readonly root = new Container();
  private rings = new Graphics();
  private mask = new Graphics();
  private maskVersion = -1;

  constructor(readonly heartIndex: number) {
    this.rings.blendMode = 'add';
    this.root.addChild(this.rings, this.mask);
    this.rings.mask = this.mask;
  }

  reset(): void {
    this.maskVersion = -1;
  }

  update(world: World): void {
    const h = world.hearts[this.heartIndex];
    if (this.maskVersion !== world.occluderVersion) {
      const poly = visibilityPolygon(world, h.x, h.y).map((v) => v * TILE);
      this.mask.clear().poly(poly).fill(0xffffff);
      this.maskVersion = world.occluderVersion;
    }
    const g = this.rings.clear();
    const cx = h.x * TILE;
    const cy = h.y * TILE;
    for (const wv of world.waves) {
      if (wv.heart !== this.heartIndex) continue;
      const age = world.t - wv.emitT;
      if (age <= 0) continue;
      const front = (offset: number): number[] => {
        const pts: number[] = [];
        for (let i = 0; i < SAMPLES; i++) {
          const th = (i / SAMPLES) * Math.PI * 2;
          const r = Math.max(0, waveFrontRadius(h.speed, age, th, wv.seed) * TILE - offset);
          pts.push(cx + Math.cos(th) * r, cy + Math.sin(th) * r);
        }
        return pts;
      };
      const fade = Math.max(0.35, 1 - age * 0.12);
      // Faint lit interior: the shadow behind strong blocks reads as darker, calmer space.
      g.poly(front(0)).fill({ color: PALETTE.wave, alpha: 0.05 * fade });
      // Trailing falloff (wide, faint) -> glow band -> crisp leading edge.
      g.poly(front(0.75 * TILE)).stroke({ width: 1.3 * TILE, color: PALETTE.heartCore, alpha: 0.07 * fade, join: 'round' });
      g.poly(front(0.22 * TILE)).stroke({ width: 0.42 * TILE, color: PALETTE.wave, alpha: 0.28 * fade, join: 'round' });
      g.poly(front(0.04 * TILE)).stroke({ width: 0.09 * TILE, color: PALETTE.waveCore, alpha: 0.95 * fade, join: 'round' });
    }
  }
}
