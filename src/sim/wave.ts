import { WAVE } from '../config';
import { mulberry32 } from '../core/rng';
import { T_STRONG } from './level';

/**
 * INVARIANT: `waveFrontRadius` is the single source of truth for where a wave is.
 * The renderer draws exactly this curve and the sim hit-tests exactly this curve.
 */

const HARMONICS = [
  { k: 2, a: 0.5, w: 0.7 },
  { k: 3, a: 0.3, w: -0.9 },
  { k: 5, a: 0.2, w: 1.1 },
  { k: 7, a: 0.12, w: -0.6 },
];
const NORM = HARMONICS.reduce((s, h) => s + h.a, 0);
const phaseCache = new Map<number, number[]>();

function phasesFor(seed: number): number[] {
  let p = phaseCache.get(seed);
  if (!p) {
    const r = mulberry32(seed);
    p = HARMONICS.map(() => r() * Math.PI * 2);
    phaseCache.set(seed, p);
  }
  return p;
}

/** Periodic noise in [-1, 1] over angle, slowly evolving with age. */
export function frontNoise(theta: number, age: number, seed: number): number {
  const p = phasesFor(seed);
  let s = 0;
  for (let i = 0; i < HARMONICS.length; i++) {
    const h = HARMONICS[i];
    s += h.a * Math.sin(h.k * theta + p[i] + h.w * age);
  }
  return s / NORM;
}

/** Radius (tiles) of a wave's front at angle `theta`, `age` seconds after emission. */
export function waveFrontRadius(speed: number, age: number, theta: number, seed: number): number {
  if (age <= 0) return 0;
  return speed * age * (1 + WAVE.amplitude * frontNoise(theta, age, seed));
}

/**
 * Swept crossing test: did the front pass over a point between two ticks?
 * Handles both the front moving and the point moving (no tunnelling at any dt).
 */
export function frontCrossed(
  hx: number,
  hy: number,
  speed: number,
  seed: number,
  agePrev: number,
  ageNow: number,
  px0: number,
  py0: number,
  px1: number,
  py1: number,
): boolean {
  const d0 = Math.hypot(px0 - hx, py0 - hy);
  const d1 = Math.hypot(px1 - hx, py1 - hy);
  const r0 = waveFrontRadius(speed, agePrev, Math.atan2(py0 - hy, px0 - hx), seed);
  const r1 = waveFrontRadius(speed, ageNow, Math.atan2(py1 - hy, px1 - hx), seed);
  return d0 > r0 && d1 <= r1;
}

export interface OccluderSource {
  w: number;
  h: number;
  tiles: Uint8Array;
  boxes: ReadonlyArray<{ x: number; y: number }>;
}

/**
 * True if the segment from (x0,y0) to (x1,y1) passes through a strong occluder
 * (strong tile or movable block). Weak tiles never occlude. The cells containing
 * the two endpoints are not tested (the heart sits in its own cell).
 */
export function segmentBlocked(o: OccluderSource, x0: number, y0: number, x1: number, y1: number): boolean {
  // Grid DDA (Amanatides & Woo).
  let tx = Math.floor(x0);
  let ty = Math.floor(y0);
  const ex = Math.floor(x1);
  const ey = Math.floor(y1);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx !== 0 ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * tDeltaX : Infinity;
  let tMaxY = dy !== 0 ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * tDeltaY : Infinity;

  for (let guard = 0; guard < 4096; guard++) {
    if (tx === ex && ty === ey) break;
    if (Math.min(tMaxX, tMaxY) > 1) break;
    if (tMaxX < tMaxY) {
      tMaxX += tDeltaX;
      tx += stepX;
    } else {
      tMaxY += tDeltaY;
      ty += stepY;
    }
    if (tx === ex && ty === ey) break;
    if (tx >= 0 && ty >= 0 && tx < o.w && ty < o.h && o.tiles[ty * o.w + tx] === T_STRONG) return true;
  }

  for (const b of o.boxes) {
    if (segmentHitsRect(x0, y0, x1, y1, b.x, b.y, 1, 1)) return true;
  }
  return false;
}

/** Slab test; true only for a proper (non-grazing) intersection. */
export function segmentHitsRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const eps = 1e-7;
  let tmin = 0;
  let tmax = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (Math.abs(dx) < eps) {
    if (x0 <= rx || x0 >= rx + rw) return false;
  } else {
    let t1 = (rx - x0) / dx;
    let t2 = (rx + rw - x0) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dy) < eps) {
    if (y0 <= ry || y0 >= ry + rh) return false;
  } else {
    let t1 = (ry - y0) / dy;
    let t2 = (ry + rh - y0) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  return tmax - tmin > 1e-6;
}
