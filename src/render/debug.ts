import { Graphics } from 'pixi.js';
import { TILE } from '../config';
import { visibilityPolygon } from '../sim/visibility';
import { segmentBlocked, waveFrontRadius } from '../sim/wave';
import { playerSamplePoints, type World } from '../sim/world';

/**
 * Debug overlay (?debug or the backquote key): hitbox, hit sample points
 * (red = visible to a heart, green = shadowed), visibility outline, raw wavefronts.
 */
export class DebugOverlay {
  readonly root = new Graphics();
  enabled = false;

  update(world: World): void {
    const g = this.root.clear();
    if (!this.enabled) return;
    const T = TILE;
    for (const h of world.hearts) {
      const poly = visibilityPolygon(world, h.x, h.y).map((v) => v * T);
      g.poly(poly).stroke({ width: 1, color: 0xffff00, alpha: 0.35 });
    }
    for (const wv of world.waves) {
      const h = world.hearts[wv.heart];
      const pts: number[] = [];
      for (let i = 0; i < 120; i++) {
        const th = (i / 120) * Math.PI * 2;
        const r = waveFrontRadius(h.speed, world.t - wv.emitT, th, wv.seed);
        pts.push((h.x + Math.cos(th) * r) * T, (h.y + Math.sin(th) * r) * T);
      }
      g.poly(pts).stroke({ width: 1, color: 0x00ffff, alpha: 0.6 });
    }
    const p = world.player;
    g.rect(p.x * T, p.y * T, p.w * T, p.h * T).stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
    const pts = playerSamplePoints(p);
    for (let i = 0; i < pts.length; i += 2) {
      const exposed = world.hearts.some((h) => !segmentBlocked(world, h.x, h.y, pts[i], pts[i + 1]));
      g.circle(pts[i] * T, pts[i + 1] * T, 3.5).fill(exposed ? 0xff3344 : 0x33ff88);
    }
    const d = world.doorRect;
    g.rect(d.x * T, d.y * T, d.w * T, d.h * T).stroke({ width: 1, color: 0xffd700, alpha: 0.6 });
  }
}
