import { GRID_H, GRID_W, SIM_HZ } from '../../src/config';
import { expandReplay, type ReplayStep } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { World } from '../../src/sim/world';

/**
 * Build a test level. `rows` are placed so the LAST row sits directly on a 4-row
 * strong floor (rows 14..17); rows are right-padded with '.' to GRID_W.
 */
export function mkLevel(rows: string[], headers: string[] = []): ReturnType<typeof parseLevel> {
  const grid: string[] = [];
  const top = 14 - rows.length;
  for (let y = 0; y < GRID_H; y++) {
    if (y >= 14) grid.push('#'.repeat(GRID_W));
    else if (y >= top) grid.push(rows[y - top].padEnd(GRID_W, '.'));
    else grid.push('.'.repeat(GRID_W));
  }
  // Tests that don't care about the door get an unreachable one in the sky.
  if (!rows.some((r) => r.includes('D'))) grid[1] = 'D' + grid[1].slice(1);
  return parseLevel('test', [...headers, ...grid].join('\n'));
}

export function run(world: World, steps: ReplayStep[]): World {
  for (const m of expandReplay(steps, SIM_HZ)) {
    world.step(m);
    if (world.status !== 'playing') break;
  }
  return world;
}

export function pointInPolygon(x: number, y: number, poly: number[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i];
    const yi = poly[i + 1];
    const xj = poly[j];
    const yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distToPolygon(x: number, y: number, poly: number[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const ax = poly[j];
    const ay = poly[j + 1];
    const bx = poly[i];
    const by = poly[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
