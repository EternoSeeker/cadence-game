import { GRID_H, GRID_W, WAVE } from '../config';
import { hashString } from '../core/rng';

/**
 * Level format (see .claude/skills/level-design/SKILL.md):
 *
 *   @name Shelter
 *   @heart period=2.8 delay=1.5 speed=9     (one line per H, in reading order; optional)
 *   @hint keys                              (optional flags)
 *   ................................        (GRID_H rows of GRID_W chars)
 *
 * Legend:  . empty   # strong   = weak   M movable strong block
 *          H heart   P player spawn   D door (bottom tile; door is 1x2)
 */

export const T_EMPTY = 0;
export const T_STRONG = 1;
export const T_WEAK = 2;
export type TileType = typeof T_EMPTY | typeof T_STRONG | typeof T_WEAK;

export interface HeartDef {
  tx: number;
  ty: number;
  /** Centre in tile units. */
  x: number;
  y: number;
  period: number;
  delay: number;
  speed: number;
  seed: number;
}

export interface LevelDef {
  id: string;
  name: string;
  w: number;
  h: number;
  tiles: Uint8Array;
  hearts: HeartDef[];
  /** Spawn: bottom-centre of the player. */
  spawn: { x: number; y: number };
  /** Door bottom tile. The door occupies (tx, ty-1)..(tx, ty). */
  door: { tx: number; ty: number };
  movables: { tx: number; ty: number }[];
  flags: Set<string>;
}

export class LevelParseError extends Error {}

export function parseLevel(id: string, text: string): LevelDef {
  const lines = text.replace(/\r/g, '').split('\n');
  const heartOpts: Record<string, number>[] = [];
  const flags = new Set<string>();
  let name = id;
  const rows: string[] = [];

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('@')) {
      const [key, ...rest] = line.slice(1).trim().split(/\s+/);
      if (key === 'name') name = rest.join(' ');
      else if (key === 'heart') {
        const opts: Record<string, number> = {};
        for (const kv of rest) {
          const [k, v] = kv.split('=');
          const n = Number(v);
          if (!k || Number.isNaN(n)) throw new LevelParseError(`${id}: bad @heart option "${kv}"`);
          opts[k] = n;
        }
        heartOpts.push(opts);
      } else if (key === 'hint') rest.forEach((f) => flags.add(f));
      else throw new LevelParseError(`${id}: unknown header "@${key}"`);
      continue;
    }
    if (line.length === 0) continue;
    rows.push(line);
  }

  if (rows.length !== GRID_H) {
    throw new LevelParseError(`${id}: expected ${GRID_H} rows, got ${rows.length}`);
  }

  const tiles = new Uint8Array(GRID_W * GRID_H);
  const hearts: HeartDef[] = [];
  const movables: { tx: number; ty: number }[] = [];
  let spawn: { x: number; y: number } | null = null;
  let door: { tx: number; ty: number } | null = null;
  const seedBase = hashString(id);

  rows.forEach((row, ty) => {
    if (row.length !== GRID_W) {
      throw new LevelParseError(`${id}: row ${ty} has ${row.length} chars, expected ${GRID_W}`);
    }
    for (let tx = 0; tx < GRID_W; tx++) {
      const ch = row[tx];
      const i = ty * GRID_W + tx;
      switch (ch) {
        case '.':
        case ' ':
          break;
        case '#':
          tiles[i] = T_STRONG;
          break;
        case '=':
          tiles[i] = T_WEAK;
          break;
        case 'M':
          movables.push({ tx, ty });
          break;
        case 'H': {
          const o = heartOpts[hearts.length] ?? {};
          hearts.push({
            tx,
            ty,
            x: tx + 0.5,
            y: ty + 0.5,
            period: o.period ?? WAVE.defaultPeriod,
            delay: o.delay ?? WAVE.defaultDelay,
            speed: o.speed ?? WAVE.defaultSpeed,
            seed: (seedBase + hearts.length * 7919) >>> 0,
          });
          break;
        }
        case 'P':
          if (spawn) throw new LevelParseError(`${id}: more than one P`);
          spawn = { x: tx + 0.5, y: ty + 1 };
          break;
        case 'D':
          if (door) throw new LevelParseError(`${id}: more than one D`);
          door = { tx, ty };
          break;
        default:
          throw new LevelParseError(`${id}: unknown tile "${ch}" at ${tx},${ty}`);
      }
    }
  });

  if (!spawn) throw new LevelParseError(`${id}: missing P (spawn)`);
  if (!door) throw new LevelParseError(`${id}: missing D (door)`);
  if (hearts.length === 0) throw new LevelParseError(`${id}: needs at least one H (heart)`);
  if (heartOpts.length > hearts.length) {
    throw new LevelParseError(`${id}: ${heartOpts.length} @heart lines but only ${hearts.length} H tiles`);
  }

  return { id, name, w: GRID_W, h: GRID_H, tiles, hearts, spawn, door, movables, flags };
}
