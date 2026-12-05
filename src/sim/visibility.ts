import { T_STRONG } from './level';
import type { OccluderSource } from './wave';

/**
 * 2D visibility polygon from a point against strong occluders. Used by the
 * renderer as the wave's mask; uses the same occluder set as `segmentBlocked`
 * so the drawn shadow matches the sim's line-of-sight exactly.
 */

type Seg = [number, number, number, number];

export function occluderSegments(o: OccluderSource, margin = 3): Seg[] {
  const segs: Seg[] = [];
  const strong = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < o.w && y < o.h && o.tiles[y * o.w + x] === T_STRONG;

  // Horizontal edges (top/bottom faces), merged into runs.
  for (let y = 0; y <= o.h; y++) {
    let runTop = -1;
    let runBot = -1;
    for (let x = 0; x <= o.w; x++) {
      const above = strong(x, y - 1);
      const below = strong(x, y);
      const top = below && !above; // top face of tile (x, y)
      const bot = above && !below; // bottom face of tile (x, y-1)
      if (top && runTop < 0) runTop = x;
      if (!top && runTop >= 0) {
        segs.push([runTop, y, x, y]);
        runTop = -1;
      }
      if (bot && runBot < 0) runBot = x;
      if (!bot && runBot >= 0) {
        segs.push([runBot, y, x, y]);
        runBot = -1;
      }
    }
  }
  // Vertical edges.
  for (let x = 0; x <= o.w; x++) {
    let runL = -1;
    let runR = -1;
    for (let y = 0; y <= o.h; y++) {
      const left = strong(x - 1, y);
      const right = strong(x, y);
      const lFace = right && !left;
      const rFace = left && !right;
      if (lFace && runL < 0) runL = y;
      if (!lFace && runL >= 0) {
        segs.push([x, runL, x, y]);
        runL = -1;
      }
      if (rFace && runR < 0) runR = y;
      if (!rFace && runR >= 0) {
        segs.push([x, runR, x, y]);
        runR = -1;
      }
    }
  }
  for (const b of o.boxes) {
    segs.push([b.x, b.y, b.x + 1, b.y], [b.x + 1, b.y, b.x + 1, b.y + 1]);
    segs.push([b.x + 1, b.y + 1, b.x, b.y + 1], [b.x, b.y + 1, b.x, b.y]);
  }
  const x0 = -margin;
  const y0 = -margin;
  const x1 = o.w + margin;
  const y1 = o.h + margin;
  segs.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
  return segs;
}

function castRay(ox: number, oy: number, dx: number, dy: number, segs: Seg[]): number {
  let best = Infinity;
  for (const [ax, ay, bx, by] of segs) {
    const sx = bx - ax;
    const sy = by - ay;
    const den = dx * sy - dy * sx;
    if (Math.abs(den) < 1e-12) continue;
    const qx = ax - ox;
    const qy = ay - oy;
    const t = (qx * sy - qy * sx) / den;
    const u = (qx * dy - qy * dx) / den;
    if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
  }
  return best;
}

/** Returns a flat [x0,y0,x1,y1,...] polygon in tile units, sorted by angle. */
export function visibilityPolygon(o: OccluderSource, ox: number, oy: number): number[] {
  const segs = occluderSegments(o);
  const angles: number[] = [];
  const seen = new Set<string>();
  for (const [ax, ay, bx, by] of segs) {
    for (const [px, py] of [
      [ax, ay],
      [bx, by],
    ]) {
      const key = `${px},${py}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = Math.atan2(py - oy, px - ox);
      angles.push(a - 1e-4, a, a + 1e-4);
    }
  }
  angles.sort((a, b) => a - b);
  const out: number[] = [];
  for (const a of angles) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const t = castRay(ox, oy, dx, dy, segs);
    if (!Number.isFinite(t)) continue;
    out.push(ox + dx * t, oy + dy * t);
  }
  return out;
}
