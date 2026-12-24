import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const COLS = 18;
const ROWS = 10;
const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 13'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile: true, hasTouch: true });

/** Where a square of the board is on the screen now, which may be outside of it. */
async function square(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('.ops__board canvas').boundingBox())!;
  return { x: box.x + ((x + 0.5) * box.width) / COLS, y: box.y + ((y + 0.5) * box.height) / ROWS };
}

async function tap(page: Page, x: number, y: number): Promise<void> {
  const at = await square(page, x, y);
  await page.touchscreen.tap(at.x, at.y);
}

/** Playwright can only tap, so the finger is moved through the browser itself. */
async function finger(page: Page) {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  return {
    down: (at: { x: number; y: number }) => send('touchStart', at),
    move: (at: { x: number; y: number }) => send('touchMove', at),
    up: () => send('touchEnd'),
  };
}

const scrolled = (page: Page) => page.locator('.ops__scroll').evaluate((e) => e.scrollLeft);

test('a first level can be played with one thumb', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').tap();
  const hint = page.getByTestId('hint');

  await page.locator('[data-kind=server]').tap();
  await expect(page.locator('.part-info')).toContainText('Runs your blog');
  await tap(page, 5, 4);
  await expect(hint).toContainText('2/5');

  // The arrow follows the finger.
  const thumb = await finger(page);
  await thumb.down(await square(page, 1, 4));
  await thumb.move(await square(page, 3, 4));
  await thumb.move(await square(page, 5, 4));
  await thumb.up();
  await expect(hint).toContainText('3/5');

  // The part is still selected, and the button to go on is in sight.
  const start = page.getByLabel('Start the wave');
  await expect(start).toBeInViewport();
  await start.tap();
  await expect(page.locator('.forecast')).toContainText('Live, wave 1');
});

test('an arrow can reach a part that is off the screen', async ({ page }) => {
  await page.goto('/#/builder');
  await page.getByTestId('new-stage').tap();
  await page.locator('[data-kind=server]').tap();
  await tap(page, 5, 4);

  // One finger on empty ground pans the board.
  const thumb = await finger(page);
  await thumb.down({ x: 300, y: 120 });
  await thumb.move({ x: 200, y: 120 });
  await thumb.move({ x: 20, y: 120 });
  await thumb.up();
  expect(await scrolled(page)).toBeGreaterThan(100);
  await page.locator('[data-kind=db]').tap();
  await tap(page, 16, 4);
  await page.locator('.ops__scroll').evaluate((e) => (e.scrollLeft = 0));
  expect((await square(page, 16, 4)).x).toBeGreaterThan(viewport.width);

  const dot = await square(page, 5.37, 4);
  await tap(page, 5, 4);
  await thumb.down(dot);
  await thumb.move({ x: 300, y: dot.y });
  await thumb.move({ x: viewport.width - 10, y: dot.y });
  await expect.poll(() => scrolled(page)).toBeGreaterThan(100);
  await expect.poll(async () => (await square(page, 16, 4)).x).toBeLessThan(viewport.width - 10);
  await thumb.move(await square(page, 16, 4));
  await thumb.up();
  const links = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('five-nines-stage:'))!;
    return JSON.parse(localStorage.getItem(key)!).prebuilt.links as unknown[];
  });
  expect(links).toHaveLength(1);
});

test('the campaign is played from the bottom of the screen', async ({ page }) => {
  await page.goto('/#/campaign');
  await expect(page.getByTestId('play')).toBeInViewport();
  await page.getByRole('button', { name: ': Hug of Death, ' }).tap();
  await expect(page.locator('.campaign__panel')).toContainText('Hug of Death');

  // The rest is one tap away.
  const mode = page.locator('.campaign__bar .btn');
  await mode.tap();
  await page.getByText('Chaos monkey', { exact: true }).last().tap();
  await page.getByRole('button', { name: 'Back to the map' }).tap();
  await expect(page.locator('.campaign__settings')).toBeHidden();
  await expect(mode).toContainText('Chaos monkey');
});

for (const screen of [
  '',
  'campaign',
  'codex',
  'interview',
  'library',
  'library/uber',
  'builder',
  'level/prime-time',
]) {
  test(`fits a small phone: ${screen || 'home'}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/#/${screen}`);
    await expect(page.locator('nines-app h1, nines-app h2').first()).toBeVisible();
    // A phone zooms out to fit what is too wide, so the window itself grows.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}
