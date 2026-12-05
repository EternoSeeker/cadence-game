// Headless replay runner for authoring/debugging replays.
//   pnpm sim <level> [replay.json] [--trace 0.1] [--tail 5]
// Without a replay path it uses tests/replays/<level>.json.
import { readFileSync } from 'node:fs';
import type { Replay } from '../src/sim/input';
import { loadLevel, loadReplay, resolveLevelId, runReplay } from './lib';

const args = process.argv.slice(2);
const flag = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const positional = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!positional[0]) {
  console.error('usage: pnpm sim <level> [replay.json] [--trace 0.1] [--tail 5]');
  process.exit(2);
}
const id = resolveLevelId(positional[0]);
const replay: Replay | null = positional[1] ? JSON.parse(readFileSync(positional[1], 'utf8')) : loadReplay(id);
if (!replay) {
  console.error(`No replay for ${id}; pass a path or create tests/replays/${id}.json`);
  process.exit(2);
}
const res = runReplay(loadLevel(id), replay, { traceEvery: flag('trace', 0.25), tail: flag('tail', 3) });
console.log(res.trace.join('\n'));
console.log(`\n${id}: ${res.status.toUpperCase()} at t=${res.t.toFixed(2)}`);
process.exit(res.status === 'won' ? 0 : 1);
