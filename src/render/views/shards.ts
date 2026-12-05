import { Container, Graphics } from 'pixi.js';
import { PALETTE, TILE } from '../../config';
import { hash2, mulberry32 } from '../../core/rng';
import { T_STRONG } from '../../sim/level';
import type { World } from '../../sim/world';

interface Shard {
  t0: number;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  rot0: number;
  vr: number;
  verts: number[];
  color: number;
  floorY: number;
  life: number;
}

const G = 30; // shard gravity (tiles/s^2)

/**
 * Geometric fragments. Each shard's motion is an analytic function of
 * (spawn event, time), so a frozen frame at time t is exactly reproducible.
 */
export class ShardsView {
  readonly root = new Container();
  private g = new Graphics();
  private shards: Shard[] = [];

  constructor() {
    this.root.addChild(this.g);
  }

  reset(): void {
    this.shards = [];
    this.g.clear();
  }

  private floorBelow(world: World, x: number, y: number): number {
    const tx = Math.floor(x);
    for (let ty = Math.max(0, Math.floor(y) + 1); ty < world.h; ty++) {
      // Only strong ground is permanent; resting on a weak tile that later shatters would leave shards floating.
      if (world.tileAt(tx, ty) === T_STRONG) return ty;
    }
    return world.h + 2;
  }

  burst(world: World, cx: number, cy: number, fromX: number, fromY: number, t: number, kind: 'weak' | 'player'): void {
    const rnd = mulberry32(hash2(Math.round(cx * 10), Math.round(cy * 10), Math.round(t * 60)));
    let dx = cx - fromX;
    let dy = cy - fromY;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const n = kind === 'player' ? 22 : 13;
    for (let i = 0; i < n; i++) {
      const sx = cx + (rnd() - 0.5) * (kind === 'player' ? 0.5 : 0.85);
      const sy = cy + (rnd() - 0.5) * (kind === 'player' ? 1.0 : 0.85);
      const sp = 2.5 + rnd() * 5.5;
      const size = (kind === 'player' ? 0.07 : 0.09) + rnd() * 0.13;
      const k = 3 + Math.floor(rnd() * 2);
      const verts: number[] = [];
      for (let v = 0; v < k; v++) {
        const a = (v / k) * Math.PI * 2 + rnd() * 0.8;
        const r = size * (0.6 + rnd() * 0.6);
        verts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      const palette = kind === 'player' ? [PALETTE.player, PALETTE.playerLight, PALETTE.player] : [PALETTE.weak, PALETTE.weakLight, PALETTE.weakDark];
      this.shards.push({
        t0: t,
        x0: sx,
        y0: sy,
        vx: dx * sp + (rnd() - 0.5) * 3,
        vy: dy * sp * 0.6 - 2.5 - rnd() * 4,
        rot0: rnd() * Math.PI,
        vr: (rnd() - 0.5) * 16,
        verts,
        color: palette[Math.floor(rnd() * palette.length)],
        floorY: this.floorBelow(world, sx, sy),
        life: 2.2 + rnd() * 1.4,
      });
    }
  }

  update(t: number): void {
    const g = this.g.clear();
    this.shards = this.shards.filter((s) => t - s.t0 < s.life);
    for (const s of this.shards) {
      const a = t - s.t0;
      if (a < 0) continue;
      // Time to reach the floor: y0 + vy*t + G/2 t^2 = floorY
      const disc = s.vy * s.vy + 2 * G * (s.floorY - s.y0);
      const tLand = disc >= 0 ? (-s.vy + Math.sqrt(disc)) / G : Infinity;
      const ta = Math.min(a, tLand);
      const slide = a > tLand ? Math.min(0.12, (a - tLand) * 0.4) * Math.sign(s.vx) : 0;
      const x = s.x0 + s.vx * ta + slide;
      const y = a >= tLand ? s.floorY - 0.04 : s.y0 + s.vy * ta + 0.5 * G * ta * ta;
      const rot = s.rot0 + s.vr * ta;
      const alpha = Math.min(1, (s.life - a) / 0.6);
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      const pts: number[] = [];
      for (let i = 0; i < s.verts.length; i += 2) {
        const vx = s.verts[i];
        const vy = s.verts[i + 1];
        pts.push((x + vx * c - vy * sn) * TILE, (y + vx * sn + vy * c) * TILE);
      }
      g.poly(pts).fill({ color: s.color, alpha });
    }
  }
}
