import { parseLevel, type LevelDef } from '../sim/level';

// Levels are plain-text files bundled at build time (sorted by filename prefix).
const files = import.meta.glob('./*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const LEVELS: LevelDef[] = Object.keys(files)
  .sort()
  .map((path) => parseLevel(path.replace(/^\.\/|\.txt$/g, ''), files[path]));

export function levelIndexFromParam(q: string | null): number {
  if (!q) return -1;
  const n = Number(q);
  if (Number.isInteger(n) && n >= 1 && n <= LEVELS.length) return n - 1;
  return LEVELS.findIndex((l) => l.id === q || l.id.startsWith(q));
}
