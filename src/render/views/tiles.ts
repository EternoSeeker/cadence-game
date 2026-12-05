import { Container, Graphics } from 'pixi.js';
import { PALETTE, TILE } from '../../config';
import { hash2 } from '../../core/rng';
import { T_STRONG, T_WEAK } from '../../sim/level';
import type { World } from '../../sim/world';

/**
 * Strong tiles render as merged, solid slabs with a clean bevelled rim.
 * Weak tiles render as separate, chipped, cracked bricks. The difference is carried
 * by SHAPE (segmentation, chips, cracks) as well as colour.
 */
export class TilesView {
  readonly root = new Container();
  private strong = new Graphics();
  private weak = new Graphics();
  private boxes = new Graphics();
  private version = -1;
  private occVersion = -1;

  constructor() {
    this.root.addChild(this.strong, this.weak, this.boxes);
  }

  reset(): void {
    this.version = -1;
    this.occVersion = -1;
  }

  update(world: World): void {
    if (this.version !== world.tilesVersion) {
      if (this.version === -1) this.drawStrong(world);
      this.drawWeak(world);
      this.version = world.tilesVersion;
    }
    const grab = world.player.grab;
    const key = world.occluderVersion * 4 + (grab ? 1 + grab.box : 0);
    if (key !== this.occVersion) {
      this.drawBoxes(world);
      this.occVersion = key;
    }
  }

  private drawStrong(world: World): void {
    const g = this.strong.clear();
    const T = TILE;
    const S = (x: number, y: number) =>
      x < 0 || y < 0 || x >= world.w || y >= world.h ? false : world.tiles[y * world.w + x] === T_STRONG;
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) {
        if (!S(x, y)) continue;
        g.rect(x * T, y * T, T, T).fill(PALETTE.strong);
      }
    }
    // Rims on exposed faces only, so neighbouring tiles read as one solid mass.
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) {
        if (!S(x, y)) continue;
        const px = x * T;
        const py = y * T;
        if (!S(x, y - 1)) {
          g.rect(px, py, T, 4).fill(PALETTE.strongRim);
          g.rect(px, py + 4, T, 10).fill({ color: PALETTE.strongRim, alpha: 0.25 });
        }
        if (!S(x - 1, y) && x > 0) g.rect(px, py, 3, T).fill({ color: PALETTE.strongRim, alpha: 0.7 });
        if (!S(x + 1, y) && x < world.w - 1) g.rect(px + T - 3, py, 3, T).fill({ color: PALETTE.strongShadow, alpha: 0.9 });
        if (!S(x, y + 1) && y < world.h - 1) g.rect(px, py + T - 4, T, 4).fill({ color: PALETTE.strongShadow, alpha: 0.9 });
        // Sparse strata seams deep inside the ground give texture without noise.
        if (S(x, y - 1) && S(x, y - 2) && hash2(x, y, 3) % 7 === 0) {
          g.rect(px + 6, py + T / 2, T - 12, 2).fill({ color: PALETTE.strongRim, alpha: 0.18 });
        }
      }
    }
  }

  private drawWeak(world: World): void {
    const g = this.weak.clear();
    const T = TILE;
    const inset = 3;
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) {
        if (world.tiles[y * world.w + x] !== T_WEAK) continue;
        const h = hash2(x, y, 11);
        const x0 = x * T + inset;
        const y0 = y * T + inset;
        const x1 = (x + 1) * T - inset;
        const y1 = (y + 1) * T - inset;
        const chip = 8 + (h % 7);
        const corner = h % 4;
        // Brick with one chipped corner.
        const pts = [x0, y0, x1, y0, x1, y1, x0, y1];
        const cut: number[] = [];
        for (let i = 0; i < 4; i++) {
          const px = pts[i * 2];
          const py = pts[i * 2 + 1];
          if (i === corner) {
            const nx = pts[((i + 1) % 4) * 2];
            const ny = pts[((i + 1) % 4) * 2 + 1];
            const bx = pts[((i + 3) % 4) * 2];
            const by = pts[((i + 3) % 4) * 2 + 1];
            cut.push(px + Math.sign(bx - px) * chip, py + Math.sign(by - py) * chip);
            cut.push(px + Math.sign(nx - px) * chip, py + Math.sign(ny - py) * chip);
          } else cut.push(px, py);
        }
        g.poly(cut).fill(PALETTE.weak);
        g.rect(x0 + 2, y0, x1 - x0 - 4, 4).fill({ color: PALETTE.weakLight, alpha: 0.8 });
        g.rect(x0 + 2, y1 - 5, x1 - x0 - 4, 5).fill({ color: PALETTE.weakDark, alpha: 0.9 });
        // Hairline crack.
        const sx = x0 + 6 + ((h >> 4) % (T - 18));
        const mx = x0 + 10 + ((h >> 9) % (T - 26));
        const my = y0 + 14 + ((h >> 13) % (T - 30));
        const ex = x0 + 6 + ((h >> 17) % (T - 18));
        g.moveTo(sx, y0 + 4)
          .lineTo(mx, my)
          .lineTo(ex, y1 - 6)
          .stroke({ width: 2, color: PALETTE.weakCrack, alpha: 0.9 });
        g.moveTo(mx, my)
          .lineTo(mx + ((h >> 20) % 2 ? 12 : -12), my + 8)
          .stroke({ width: 1.5, color: PALETTE.weakCrack, alpha: 0.7 });
      }
    }
  }

  private drawBoxes(world: World): void {
    const g = this.boxes.clear();
    const T = TILE;
    const grab = world.player.grab;
    for (const b of world.boxes) {
      const x = b.x * T;
      const y = b.y * T;
      g.rect(x, y, T, T).fill(PALETTE.strong);
      g.rect(x + 1.5, y + 1.5, T - 3, T - 3).stroke({ width: 3, color: PALETTE.movableRim, alpha: 1 });
      g.rect(x, y, T, 4).fill(PALETTE.strongRim);
      // Grip notches: an affordance that this slab can be held.
      g.rect(x + T * 0.3, y + T * 0.42, T * 0.4, 3).fill({ color: PALETTE.movableRim });
      g.rect(x + T * 0.3, y + T * 0.56, T * 0.4, 3).fill({ color: PALETTE.movableRim });
      if (grab && grab.box === b.id) {
        g.rect(x + 1.5, y + 1.5, T - 3, T - 3).stroke({ width: 2, color: PALETTE.player, alpha: 0.55 });
      }
    }
  }
}
