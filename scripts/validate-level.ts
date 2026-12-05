// Level validator + exposure map.
//   pnpm validate            -> validate all levels
//   pnpm validate 02 --map   -> also print the exposure map for each heart
//
// Exposure map legend (on standing spots only):
//   S  safe standing (fully shadowed)     c  safe only while crouched
//   x  exposed (a wave will hit you here) P/D spawn/door   H heart
import { PLAYER } from '../src/config';
import { T_STRONG, T_WEAK, type LevelDef } from '../src/sim/level';
import { World, playerSamplePoints } from '../src/sim/world';
import { segmentBlocked } from '../src/sim/wave';
import { levelIds, loadLevel, resolveLevelId } from './lib';

const args = process.argv.slice(2);
const showMap = args.includes('--map');
const targets = args.filter((a) => !a.startsWith('--'));
const ids = targets.length ? targets.map(resolveLevelId) : levelIds();

let failed = false;
for (const id of ids) {
  let level: LevelDef;
  try {
    level = loadLevel(id);
  } catch (e) {
    console.log(`✗ ${id}: ${(e as Error).message}`);
    failed = true;
    continue;
  }
  const problems: string[] = [];
  const warnings: string[] = [];
  const world = new World(level);

  const solidAt = (tx: number, ty: number, weakSolid: boolean) => {
    if (tx < 0 || tx >= level.w) return true;
    if (ty < 0) return true;
    if (ty >= level.h) return false;
    if (level.hearts.some((h) => h.tx === tx && h.ty === ty)) return true;
    const t = level.tiles[ty * level.w + tx];
    return t === T_STRONG || (weakSolid && t === T_WEAK);
  };

  // ---- reachability (coarse): standing spots + walk / step up to 2 / drop / jump gaps
  const reach = (weakSolid: boolean) => {
    const stand = (tx: number, ty: number) =>
      !solidAt(tx, ty, weakSolid) && !solidAt(tx, ty - 1, weakSolid) && solidAt(tx, ty + 1, weakSolid);
    const sx = Math.floor(level.spawn.x);
    const sy = Math.floor(level.spawn.y) - 1;
    const seen = new Set<string>();
    const q: [number, number][] = [[sx, sy]];
    seen.add(`${sx},${sy}`);
    const extraRise = level.movables.length ? 1 : 0; // boxes can be used as steps
    while (q.length) {
      const [x, y] = q.shift()!;
      for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -(2 + extraRise); dy <= level.h; dy++) {
          const nx = x + dx;
          const ny = y + dy;
          if (dx === 0 && dy === 0) continue;
          if (ny < 0 || ny >= level.h || nx < 0 || nx >= level.w) continue;
          if (!stand(nx, ny)) continue;
          if (dy < 0 && Math.abs(dx) > 3) continue; // rising jumps are shorter
          const key = `${nx},${ny}`;
          if (seen.has(key)) continue;
          seen.add(key);
          q.push([nx, ny]);
        }
      }
    }
    return seen.has(`${level.door.tx},${level.door.ty}`);
  };
  if (!reach(true) && !reach(false)) problems.push('door not reachable from spawn (coarse check)');

  // ---- door must be visible: not boxed in by strong tiles on both sides
  if (solidAt(level.door.tx, level.door.ty - 1, true)) problems.push('door top tile is solid');
  if (!solidAt(level.door.tx, level.door.ty + 1, true)) warnings.push('door is floating (no ground below)');

  // ---- spawn safety for the first beat
  const p = world.player;
  const spawnPts = playerSamplePoints(p);
  for (const h of level.hearts) {
    let exposed = false;
    for (let i = 0; i < spawnPts.length; i += 2) {
      if (!segmentBlocked(world, h.x, h.y, spawnPts[i], spawnPts[i + 1])) exposed = true;
    }
    if (exposed) {
      const d = Math.hypot(level.spawn.x - h.x, level.spawn.y - 1 - h.y);
      const arrival = h.delay + d / h.speed;
      if (arrival < 2.5) problems.push(`spawn exposed to heart at ${h.tx},${h.ty}; first wave arrives at t=${arrival.toFixed(2)}s (< 2.5s)`);
      else warnings.push(`spawn exposed to heart at ${h.tx},${h.ty}; first wave arrives at t=${arrival.toFixed(2)}s`);
    }
  }

  // ---- tiles directly around hearts
  for (const h of level.hearts) {
    if (!solidAt(h.tx, h.ty + 1, false)) warnings.push(`heart at ${h.tx},${h.ty} is not resting on strong ground`);
  }

  const status = problems.length ? '✗' : '✓';
  if (problems.length) failed = true;
  console.log(`${status} ${id} "${level.name}"  hearts=${level.hearts.length} boxes=${level.movables.length}`);
  problems.forEach((m) => console.log(`    ERROR  ${m}`));
  warnings.forEach((m) => console.log(`    warn   ${m}`));

  if (showMap) {
    for (const h of level.hearts) {
      console.log(`\n  exposure map, heart @ ${h.tx},${h.ty} (period ${h.period}s, speed ${h.speed})`);
      for (let ty = 0; ty < level.h; ty++) {
        let row = '';
        for (let tx = 0; tx < level.w; tx++) {
          const t = level.tiles[ty * level.w + tx];
          if (level.hearts.some((o) => o.tx === tx && o.ty === ty)) row += 'H';
          else if (tx === level.door.tx && (ty === level.door.ty || ty === level.door.ty - 1)) row += 'D';
          else if (level.movables.some((m) => m.tx === tx && m.ty === ty)) row += 'M';
          else if (t === T_STRONG) row += '#';
          else if (t === T_WEAK) row += '=';
          else if (solidAt(tx, ty + 1, true) && !solidAt(tx, ty, true)) {
            const at = (hgt: number) => {
              const r = { x: tx + 0.5 - PLAYER.width / 2, y: ty + 1 - hgt, w: PLAYER.width, h: hgt };
              const pts = playerSamplePoints(r);
              for (let i = 0; i < pts.length; i += 2) if (!segmentBlocked(world, h.x, h.y, pts[i], pts[i + 1])) return false;
              return true;
            };
            row += at(PLAYER.height) ? 'S' : at(PLAYER.crouchHeight) ? 'c' : 'x';
          } else row += ' ';
        }
        console.log('  ' + row);
      }
    }
  }
}
process.exit(failed ? 1 : 0);
