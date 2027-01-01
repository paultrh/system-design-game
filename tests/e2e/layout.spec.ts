import { expect, test } from '@playwright/test';

/** The last level sells every part, and has the longest wave card. */
const CROWDED = '/#/level/prime-time';

for (const [width, height] of [
  [1440, 860],
  [1280, 720],
  [1100, 700],
] as const) {
  test(`the fullest level fits in ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(CROWDED);
    await page.getByTestId('begin').click();
    // Headless browsers hide their scrollbars, so what would need one is measured.
    const spill = await page.evaluate(() => {
      const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
      return [scrollWidth - clientWidth, scrollHeight - clientHeight];
    });
    expect(spill).toEqual([0, 0]);
    await expect(page.getByRole('button', { name: 'Go live' })).toBeInViewport({ ratio: 1 });
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('the users of the lowest region can be pulled out from under the wave', async ({ page }) => {
    await page.goto(CROWDED);
    await page.getByTestId('begin').click();
    await page.locator('.ops__scroll').evaluate((e) => e.scrollBy(0, 1000));
    const pill = (await page.getByTestId('wave-pill').boundingBox())!;
    const board = (await page.locator('.ops__board canvas').boundingBox())!;
    const cell = Math.min(board.width / 18, board.height / 10);
    const lowest = board.y + board.height / 2 + (8 - 4.5) * cell + cell * 0.37;
    expect(pill.y).toBeGreaterThan(lowest);
  });
});
