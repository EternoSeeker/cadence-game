// Gzipped bundle-size budget for dist/ (run after `pnpm build`).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './lib';

const BUDGET_KB = 400;
const dist = join(ROOT, 'dist');
const files: string[] = [];
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
};
try {
  walk(dist);
} catch {
  console.error('dist/ not found: run `pnpm build` first');
  process.exit(2);
}
let jsTotal = 0;
for (const f of files.sort()) {
  const raw = readFileSync(f);
  const gz = gzipSync(raw).length;
  if (f.endsWith('.js')) jsTotal += gz;
  console.log(`${(gz / 1024).toFixed(1).padStart(8)} KB gz  ${(raw.length / 1024).toFixed(1).padStart(8)} KB  ${f.slice(dist.length + 1)}`);
}
console.log(`\nJS total: ${(jsTotal / 1024).toFixed(1)} KB gzipped (budget ${BUDGET_KB} KB)`);
process.exit(jsTotal / 1024 > BUDGET_KB ? 1 : 0);
