import { T_EMPTY } from './level';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const EPS = 1e-6;

/** Anything the physics needs to query for solidity. */
export interface SolidWorld {
  w: number;
  h: number;
  tiles: Uint8Array;
  heartRects: Rect[];
  boxes: ReadonlyArray<Rect & { id: number }>;
  playerRect(): Rect | null;
}

export interface SolidQuery {
  /** Movable box id to ignore (the one being moved). */
  excludeBox?: number;
  /** Whether the player counts as solid (true when moving boxes). */
  includePlayer?: boolean;
}

function tileSolid(world: SolidWorld, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= world.w || ty < 0) return true; // side walls + ceiling
  if (ty >= world.h) return false; // open below: falling out kills
  return world.tiles[ty * world.w + tx] !== T_EMPTY; // strong or intact weak
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS && a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS;
}

/** All solid rects overlapping `r` (strictly; touching is not overlapping). */
export function solidsOverlapping(world: SolidWorld, r: Rect, q: SolidQuery = {}): Rect[] {
  const out: Rect[] = [];
  const tx0 = Math.floor(r.x + EPS);
  const tx1 = Math.floor(r.x + r.w - EPS);
  const ty0 = Math.floor(r.y + EPS);
  const ty1 = Math.floor(r.y + r.h - EPS);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tileSolid(world, tx, ty)) out.push({ x: tx, y: ty, w: 1, h: 1 });
    }
  }
  for (const h of world.heartRects) if (rectsOverlap(r, h)) out.push(h);
  for (const b of world.boxes) if (b.id !== q.excludeBox && rectsOverlap(r, b)) out.push(b);
  if (q.includePlayer) {
    const p = world.playerRect();
    if (p && rectsOverlap(r, p)) out.push(p);
  }
  return out;
}

/** Move `r` horizontally by dx, stopping at solids. Returns the distance actually moved. */
export function moveX(world: SolidWorld, r: Rect, dx: number, q: SolidQuery = {}): number {
  if (dx === 0) return 0;
  const start = r.x;
  r.x += dx;
  const hits = solidsOverlapping(world, r, q);
  if (hits.length) {
    if (dx > 0) r.x = Math.min(...hits.map((h) => h.x)) - r.w;
    else r.x = Math.max(...hits.map((h) => h.x + h.w));
    // Never move backwards past the start because of an already-overlapping solid.
    if (dx > 0) r.x = Math.max(start, r.x);
    else r.x = Math.min(start, r.x);
  }
  return r.x - start;
}

/** Move `r` vertically by dy. Returns true if it hit something. */
export function moveY(world: SolidWorld, r: Rect, dy: number, q: SolidQuery = {}): boolean {
  if (dy === 0) return false;
  const start = r.y;
  r.y += dy;
  const hits = solidsOverlapping(world, r, q);
  if (!hits.length) return false;
  if (dy > 0) r.y = Math.max(start, Math.min(...hits.map((h) => h.y)) - r.h);
  else r.y = Math.min(start, Math.max(...hits.map((h) => h.y + h.h)));
  return true;
}

export function onGround(world: SolidWorld, r: Rect, q: SolidQuery = {}): boolean {
  return solidsOverlapping(world, { x: r.x, y: r.y + r.h, w: r.w, h: 0.03 }, q).length > 0;
}
