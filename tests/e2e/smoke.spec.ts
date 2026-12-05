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
