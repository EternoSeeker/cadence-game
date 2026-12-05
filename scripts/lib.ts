// Node-side helpers shared by scripts and tests (the browser uses src/levels/index.ts).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DT, SIM_HZ } from '../src/config';
import { expandReplay, type Replay } from '../src/sim/input';
import { parseLevel, type LevelDef } from '../src/sim/level';
import { World } from '../src/sim/world';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LEVEL_DIR = join(ROOT, 'src', 'levels');
export const REPLAY_DIR = join(ROOT, 'tests', 'replays');

export function levelIds(): string[] {
  return readdirSync(LEVEL_DIR)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => f.replace(/\.txt$/, ''))
    .sort();
}

/** Accepts a full id ("02-shelter") or a prefix ("02", "2"). */
export function resolveLevelId(q: string): string {
  const ids = levelIds();
  const padded = /^\d$/.test(q) ? `0${q}` : q;
  const hit = ids.find((id) => id === q) ?? ids.find((id) => id.startsWith(padded));
  if (!hit) throw new Error(`No level matching "${q}". Levels: ${ids.join(', ')}`);
  return hit;
}

export function loadLevel(id: string): LevelDef {
  return parseLevel(id, readFileSync(join(LEVEL_DIR, `${id}.txt`), 'utf8'));
}

export function replayPath(id: string): string {
  return join(REPLAY_DIR, `${id}.json`);
}

export function loadReplay(id: string): Replay | null {
  const p = replayPath(id);
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Replay) : null;
}

export interface RunResult {
  world: World;
  status: World['status'];
  t: number;
  trace: string[];
}

/** Run a replay headlessly; stops at death/win or after the inputs (+ optional idle tail). */
export function runReplay(level: LevelDef, replay: Replay, opts: { traceEvery?: number; tail?: number } = {}): RunResult {
  const world = new World(level);
  const masks = expandReplay(replay.steps, SIM_HZ);
  const tailTicks = Math.round((opts.tail ?? 0) / DT);
  const trace: string[] = [];
  const every = opts.traceEvery ? Math.max(1, Math.round(opts.traceEvery / DT)) : 0;
  for (let i = 0; i < masks.length + tailTicks; i++) {
    const mask = i < masks.length ? masks[i] : 0;
    world.step(mask);
    for (const e of world.drainEvents()) {
      if (e.type === 'shatter') continue;
      trace.push(`  t=${e.t.toFixed(2)} ${e.type}${'heart' in e ? ` (heart ${e.heart})` : ''}`);
    }
    if (every && world.tick % every === 0) {
      const p = world.player;
      trace.push(
        `t=${world.t.toFixed(2)} x=${(p.x + p.w / 2).toFixed(2)} feet=${(p.y + p.h).toFixed(2)} ` +
          `${p.crouched ? 'crouch' : 'stand'}${p.grounded ? '' : ' air'}${p.grab ? ' grab' : ''} vx=${p.vx.toFixed(1)}`,
      );
    }
    if (world.status !== 'playing') break;
  }
  return { world, status: world.status, t: world.t, trace };
}
