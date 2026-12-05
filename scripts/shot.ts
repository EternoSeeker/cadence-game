// Headless screenshot of the running game (spins up its own Vite dev server).
//   pnpm shot "level=2&hero"                      -> shots/level-2-hero.png
//   pnpm shot "level=4&t=9.1&freeze&replay&debug" --out shots/l4-debug.png
//   pnpm shot "level=1" --wait 3000              (live, not frozen: waits 3s of play)
// Options: --out <png> --wait <ms> --size 1920x1080 --dpr 1.5 --url <existing server>
// Exits non-zero if the page logged console errors.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { ROOT } from './lib';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const query = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? 'level=2&hero';
const slug = query.replace(/[&=]+/g, '-').replace(/[^\w.-]/g, '') || 'title';
const out = opt('out') ?? join(ROOT, 'shots', `${slug}.png`);
const wait = Number(opt('wait') ?? 600);
const [vw, vh] = (opt('size') ?? '1920x1080').split('x').map(Number);
const dpr = Number(opt('dpr') ?? 1);

let server: ViteDevServer | null = null;
let base = opt('url');
if (!base) {
  server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, strictPort: false } });
  await server.listen();
  base = server.resolvedUrls?.local[0] ?? 'http://localhost:5173/';
}

const browser = await chromium.launch({ channel: 'chromium', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
const errors: string[] = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

const url = `${base.replace(/\/$/, '')}/?${query}`;
await page.goto(url);
await page.waitForFunction(() => (window as unknown as { __cadence?: { ready: boolean } }).__cadence?.ready === true, null, {
  timeout: 30000,
});
await page.waitForTimeout(wait);
mkdirSync(dirname(out), { recursive: true });
await page.screenshot({ path: out });
await browser.close();
await server?.close();

console.log(`screenshot: ${out}`);
console.log(`url: ${url}`);
if (errors.length) {
  console.log(`console errors (${errors.length}):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('console errors: none');
