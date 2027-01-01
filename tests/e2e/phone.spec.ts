import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { Board } from './driver';

const COLS = 18;
const ROWS = 10;
const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 13'];
/** The same phone, turned. */
const SIDEWAYS = { width: 844, height: 390 };
test.use({ viewport, userAgent, deviceScaleFactor, isMobile: true, hasTouch: true });

/** A browser window that fills the screen cannot be resized, so these phones do not let a page do that. */
test.beforeEach(({ page }) =>
  page.addInitScript(() =>
    Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }),
  ),
);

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

test('a phone held upright is asked to turn, and may refuse', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').tap();
  await expect(page.getByTestId('turn')).toBeVisible();
  await page.setViewportSize(SIDEWAYS);
  await expect(page.getByTestId('turn')).toHaveCount(0);
  await expect(page.locator('.hud__play')).toBeVisible();
  await page.setViewportSize(viewport);
  await page.getByTestId('stay-upright').tap();
  await expect(page.getByTestId('turn')).toHaveCount(0);
});

test('on its side, the board fills the screen and the rest is one tap away', async ({ page }) => {
  await page.setViewportSize(SIDEWAYS);
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').tap();
  const canvas = (await page.locator('.ops__board canvas').boundingBox())!;
  expect(canvas.height).toBe(SIDEWAYS.height);
  expect(canvas.width).toBeGreaterThan(SIDEWAYS.width * 0.8);

  const board = new Board(page);
  const touch = async (x: number, y: number) => {
    const at = await board.pixel(x, y);
    await page.touchscreen.tap(at.x, at.y);
  };
  await page.locator('[data-kind=server]').tap();
  await touch(5, 4);
  const thumb = await finger(page);
  const connect = async (from: [number, number], to: [number, number]) => {
    await thumb.down(await board.pixel(...from));
    await thumb.move(await board.pixel((from[0] + to[0]) / 2, to[1]));
    await thumb.move(await board.pixel(...to));
    await thumb.up();
  };
  await connect([1, 4], [5, 4]);
  await page.locator('[data-kind=db]').tap();
  await touch(9, 4);
  await touch(5, 4);
  await connect([5.37, 4], [9, 4]);

  // A touched part offers what can be done with it, and its numbers one tap later.
  await expect(page.locator('.quick')).toContainText('Upgrade');
  await page.getByTestId('details').tap();
  await expect(page.locator('.inspector')).toContainText('Slots in use');
  await touch(2, 8);
  await expect(page.locator('.card')).toHaveCount(0);

  await page.getByTestId('hud-gear').tap();
  await expect(page.getByTestId('settings')).toContainText('Briefing');
  await page.getByTestId('wave-pill').waitFor({ state: 'detached' });
  await page.getByTestId('hud-wave').tap();
  await expect(page.locator('.forecast')).toContainText('Next, wave 1');
  await page.getByTestId('start-wave').tap();
  await expect(page.locator('.card')).toHaveCount(0);
  await expect(page.getByTestId('pause')).toBeVisible();
});

test('a first level can be played with one thumb', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').tap();
  await page.getByTestId('stay-upright').tap();
  const hint = page.getByTestId('hint');

  await page.locator('[data-kind=server]').tap();
  await expect(page.locator('.part-info')).toContainText('Runs your blog');
  await tap(page, 5, 4);
  await expect(hint).toContainText('2/6');

  // The arrow follows the finger.
  const thumb = await finger(page);
  await thumb.down(await square(page, 1, 4));
  await thumb.move(await square(page, 3, 4));
  await thumb.move(await square(page, 5, 4));
  await thumb.up();
  await expect(hint).toContainText('3/6');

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

  await page.getByLabel(': Hello, World, ').tap();
  await expect(page).toHaveURL(/#\/level\/hello-world$/);
});

for (const size of [viewport, SIDEWAYS]) {
  test(`the way forward stays in sight in an interview, ${size.width} pixels wide`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/#/interview/url-shortener');
    await page.getByTestId('iv-begin').tap();
    const next = page.getByTestId('iv-next');
    await expect(next).toBeInViewport({ ratio: 1 });
    for (const id of ['scale', 'ratio', 'priority', 'analytics']) {
      await page.locator(`.iv-questions [data-id=${id}]`).tap();
    }
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.tap();
    await expect(page.locator('input[name=guess]')).toBeInViewport({ ratio: 1 });
  });
}

for (const screen of [
  '',
  'campaign',
  'codex',
  'rapid',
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
    await page.setViewportSize({ width: 568, height: 320 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(568);
  });
}
