import { expect, test, type Page } from '@playwright/test';

type G = {
  mode: string;
  renderer: { root: { x: number; y: number; scale: { x: number } }; volume: { root: { x: number; y: number; visible: boolean } } };
  sound: {
    musicPlaying: boolean;
    musicVolume: number;
    sfxVolume: number;
    sceneFades: { title?: { gain: { value: number } }; play?: { gain: { value: number } } };
  };
};

async function boot(page: Page, query: string) {
  const errors: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || m.text().startsWith('[cadence]')) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => (window as unknown as { __cadence?: { ready: boolean } }).__cadence?.ready === true);
  return errors;
}

/** Client coordinates of a point on a slider track (frac 0..1 along it). row 0 = music, 1 = effects. */
async function trackPoint(page: Page, row: 0 | 1, frac: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([row, frac]) => {
      const r = (window as unknown as { __cadence: G }).__cadence.renderer;
      const s = r.root.scale.x;
      return { x: r.root.x + (r.volume.root.x + 28 + 150 * frac) * s, y: r.root.y + (r.volume.root.y + row * 46) * s };
    },
    [row, frac] as const,
  );
}

const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

test('volume keys change the mix, are remembered, and do not start the game', async ({ page }) => {
  const errors = await boot(page, '');
  await page.keyboard.press('BracketLeft'); // music 0.7 -> 0.6
  await page.keyboard.press('Equal'); // effects stay at 1 (already full)
  await page.keyboard.press('Minus'); // effects 1 -> 0.9
  await page.waitForTimeout(150); // keys are applied on the next frame
  expect(await page.evaluate(() => (window as unknown as { __cadence: G }).__cadence.mode)).toBe('title');
  expect(await stored(page, 'cadence.musicVolume')).toBe('0.6');
  expect(await stored(page, 'cadence.sfxVolume')).toBe('0.9');
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __cadence?: { ready: boolean } }).__cadence?.ready === true);
  const vols = await page.evaluate(() => {
    const s = (window as unknown as { __cadence: G }).__cadence.sound;
    return [s.musicVolume, s.sfxVolume];
  });
  expect(vols).toEqual([0.6, 0.9]);
  expect(errors).toEqual([]);
});

test('the music loads and loops once the player interacts', async ({ page }) => {
  const errors = await boot(page, '');
  const playing = () => page.evaluate(() => (window as unknown as { __cadence: G }).__cadence.sound.musicPlaying);
  expect(await playing()).toBe(false); // nothing before a gesture
  await page.keyboard.press('BracketRight');
  await page.waitForFunction(() => (window as unknown as { __cadence: G }).__cadence.sound.musicPlaying, null, { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('sliders respond to the mouse: click, drag and mute', async ({ page }) => {
  const errors = await boot(page, '');
  const mid = await trackPoint(page, 0, 0.5);
  await page.mouse.click(mid.x, mid.y);
  expect(Number(await stored(page, 'cadence.musicVolume'))).toBeCloseTo(0.5, 1);

  const from = await trackPoint(page, 1, 1);
  const to = await trackPoint(page, 1, 0.2);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  expect(Number(await stored(page, 'cadence.sfxVolume'))).toBeCloseTo(0.2, 1);

  const left = await trackPoint(page, 1, -0.5); // dragging past the end clamps to a true zero
  await page.mouse.move(to.x, to.y);
  await page.mouse.down();
  await page.mouse.move(left.x, left.y, { steps: 5 });
  await page.mouse.up();
  expect(await stored(page, 'cadence.sfxVolume')).toBe('0');
  expect(errors).toEqual([]);
});

test('in play the panel flashes on a volume key, then hides', async ({ page }) => {
  await boot(page, 'level=1&play');
  const visible = () => page.evaluate(() => (window as unknown as { __cadence: G }).__cadence.renderer.volume.root.visible);
  expect(await visible()).toBe(false);
  await page.keyboard.press('BracketRight');
  await page.waitForTimeout(150);
  expect(await visible()).toBe(true);
  await page.waitForTimeout(2800); // panelHold 1.8 s + fade
  expect(await visible()).toBe(false);
});

/** Audible level (0..1) of each music bed; null until that bed has loaded. */
const beds = (page: Page) =>
  page.evaluate(() => {
    const f = (window as unknown as { __cadence: G }).__cadence.sound.sceneFades;
    return { title: f.title?.gain.value ?? null, play: f.play?.gain.value ?? null };
  });

test('title music on the title card, play music in a level, cross-faded between them', async ({ page }) => {
  test.setTimeout(40_000);
  const errors = await boot(page, '');
  await page.keyboard.press('BracketRight'); // first gesture: starts loading both beds
  await page.waitForFunction(() => {
    const f = (window as unknown as { __cadence: G }).__cadence.sound.sceneFades;
    return !!f.title && !!f.play;
  }, null, { timeout: 15_000 });
  await page.waitForTimeout(5000);
  let b = await beds(page);
  expect(b.title).toBeGreaterThan(0.85);
  expect(b.play).toBeLessThan(0.1);

  await page.keyboard.press('Space'); // leave the title card
  await page.waitForTimeout(6000);
  b = await beds(page);
  expect(b.play).toBeGreaterThan(0.85);
  expect(b.title).toBeLessThan(0.15);
  expect(errors).toEqual([]);
});
