import { Container, Graphics, Sprite, TilingSprite } from 'pixi.js';
import { PALETTE, TILE, VIEW_H, VIEW_W } from '../../config';
import { mulberry32 } from '../../core/rng';
import type { World } from '../../sim/world';
import { glowTexture, grainTexture, verticalGradient } from '../textures';

/** Sky gradient, distant geometric silhouettes, warm ambient light from hearts, drifting motes. */
export class BackgroundView {
  readonly root = new Container();
  private silhouettes = new Graphics();
  private ambient: Sprite[] = [];
  private motes = new Graphics();
  private moteSeeds: { x: number; y: number; s: number; sp: number; ph: number }[] = [];

  constructor() {
    const sky = new Sprite(verticalGradient(VIEW_W, VIEW_H, PALETTE.bgTop, PALETTE.bgBottom));
    sky.width = VIEW_W;
    sky.height = VIEW_H;
    this.root.addChild(sky, this.silhouettes);
    const grain = new TilingSprite({ texture: grainTexture(), width: VIEW_W, height: VIEW_H });
    grain.alpha = 0.025;
    grain.blendMode = 'add';
    this.root.addChild(grain, this.motes);
  }

  setLevel(world: World): void {
    const r = mulberry32(world.level.id.length * 977 + world.level.name.charCodeAt(0));
    const g = this.silhouettes.clear();
    // Distant monoliths and arches: large, dim, simple. They give depth without detail.
    for (let i = 0; i < 7; i++) {
      const w = (1.2 + r() * 2.6) * TILE;
      const h = (5 + r() * 8) * TILE;
      const x = r() * VIEW_W;
      const y = VIEW_H - 4 * TILE - h + r() * TILE;
      g.rect(x, y, w, h + 4 * TILE).fill({ color: PALETTE.bgSilhouette, alpha: 0.55 + r() * 0.3 });
      if (r() < 0.4) {
        g.circle(x + w / 2, y, w / 2).fill({ color: PALETTE.bgSilhouette, alpha: 0.6 });
      }
    }
    for (let i = 0; i < 3; i++) {
      const cx = r() * VIEW_W;
      const rad = (2.5 + r() * 2.5) * TILE;
      const y = VIEW_H - 4 * TILE;
      g.circle(cx, y, rad).stroke({ width: 0.5 * TILE, color: PALETTE.bgSilhouette, alpha: 0.5 });
    }

    for (const s of this.ambient) s.destroy();
    this.ambient = world.hearts.map((h) => {
      const s = new Sprite(glowTexture());
      s.anchor.set(0.5);
      s.tint = PALETTE.heartGlow;
      s.blendMode = 'add';
      s.position.set(h.x * TILE, h.y * TILE);
      s.width = s.height = 22 * TILE;
      s.alpha = 0.16;
      this.root.addChildAt(s, 2);
      return s;
    });

    this.moteSeeds = Array.from({ length: 40 }, () => ({
      x: r() * VIEW_W,
      y: r() * VIEW_H * 0.8,
      s: 1 + r() * 2.2,
      sp: 4 + r() * 10,
      ph: r() * Math.PI * 2,
    }));
  }

  update(world: World, pulse: number[]): void {
    this.ambient.forEach((s, i) => (s.alpha = 0.12 + 0.1 * (pulse[i] ?? 0)));
    const t = world.t;
    const g = this.motes.clear();
    for (const m of this.moteSeeds) {
      const x = (m.x + Math.sin(t * 0.3 + m.ph) * 20 + VIEW_W) % VIEW_W;
      const y = (m.y - t * m.sp + VIEW_H * 10) % (VIEW_H * 0.8);
      g.circle(x, y, m.s).fill({ color: PALETTE.ui, alpha: 0.06 + 0.05 * Math.sin(t + m.ph) });
    }
  }
}
