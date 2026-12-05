import { expect, test, type Page } from '@playwright/test';

async function boot(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => (window as unknown as { __cadence?: { ready: boolean } }).__cadence?.ready === true);
  return errors;
}

test('title screen boots without console errors', async ({ page }) => {
  const errors = await boot(page, '');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  await expect(page.locator('canvas')).toBeVisible();
});

test('hero freeze-frame renders (level 2)', async ({ page }, info) => {
  const errors = await boot(page, 'level=2&hero');
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => {
    const g = (window as unknown as { __cadence: { world: { status: string; player: { crouched: boolean }; waves: unknown[] } } }).__cadence;
    return { status: g.world.status, crouched: g.world.player.crouched, waves: g.world.waves.length };
  });
  expect(state).toEqual({ status: 'playing', crouched: true, waves: 1 });
  await info.attach('hero', { body: await page.screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('every level plays its replay to the door in real time', async ({ page }) => {
  test.setTimeout(360_000);
  for (let level = 1; level <= 5; level++) {
    const errors = await boot(page, `level=${level}&autoplay`);
    await page.waitForFunction(
      () => (window as unknown as { __cadence: { world: { status: string } } }).__cadence.world.status === 'won',
      null,
      { timeout: 60_000 },
    );
    expect(errors, `level ${level}`).toEqual([]);
  }
});

test.describe('high-DPI, odd-aspect window', () => {
  test.use({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.5 });
  test('the 16:9 view is centred with equal margins', async ({ page }) => {
    await boot(page, 'level=2&hero');
    const m = await page.evaluate(() => {
      const r = (window as unknown as { __cadence: { renderer: { root: { x: number; y: number; scale: { x: number } } } } }).__cadence.renderer.root;
      const w = 1920 * r.scale.x;
      const h = 1080 * r.scale.x;
      return { left: r.x, right: innerWidth - (r.x + w), top: r.y, bottom: innerHeight - (r.y + h) };
    });
    expect(Math.abs(m.left - m.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.top - m.bottom)).toBeLessThanOrEqual(1);
    expect(Math.min(m.top, m.bottom, m.left, m.right)).toBeGreaterThanOrEqual(-1);
  });
});
