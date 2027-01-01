import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('under the hood of a board without zones, while the bots attack', async ({ page }) => {
  await page.goto('/#/level/script-kiddies');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  const hood = page.getByTestId('under-the-hood');
  await expect(hood).toHaveText('Under the hood');
  // The firewall stands alone on its square: there is nothing under it.
  await board.click(5, 5);
  await expect(page.locator('.inspector')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await board.link([1, 4], [5, 4]);
  await board.startWave();
  await hood.click();
  await expect(hood).toHaveText('Simple view');
  await board.click(5, 5);
  await expect(page.locator('.inspector')).toContainText('Web firewall');
  await page.keyboard.press('Escape');

  // Requests go through the machines: the picture between two of them never stands still.
  const between = async () => {
    const [a, b] = [await board.pixel(5, 3.6), await board.pixel(7, 5.4)];
    const clip = { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
    return (await page.screenshot({ clip })).toString('base64');
  };
  const before = await between();
  await expect.poll(async () => (await between()) !== before).toBe(true);

  await hood.click();
  await expect(hood).toHaveText('Under the hood');
});

test('the hood comes and goes with what the provider runs', async ({ page }) => {
  await page.goto('/#/level/hug-of-death');
  await page.getByTestId('begin').click();
  // The campaign has not said a word about the cloud yet.
  await expect(page.getByTestId('under-the-hood')).toHaveCount(0);

  await page.goto('/#/builder');
  await page.getByTestId('new-stage').click();
  const board = new Board(page);
  const hood = page.getByTestId('under-the-hood');
  await board.place('server', 8, 4);
  await page.keyboard.press('Escape');
  await expect(hood).toHaveCount(0);
  await board.place('waf', 5, 4);
  await page.keyboard.press('Escape');
  await expect(hood).toBeVisible();
  await page.getByTestId('undo').click();
  await expect(hood).toHaveCount(0);
});

test('a card shows how its component is done, and the game waits', async ({ page }) => {
  await page.goto('/#/level/script-kiddies');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.click(7, 4);
  const open = page.getByTestId('how-it-is-done');
  await open.focus();
  await page.keyboard.press('Enter');
  const inside = page.getByTestId('inside');
  await expect(inside).toContainText('Load balancer');
  await expect(inside.getByRole('img')).toHaveAccessibleName(/Your users → Balancer 1/);
  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(inside).toHaveCount(0);
  await expect(open).toBeFocused();
});

for (const [width, height] of [
  [390, 844],
  [844, 390],
  [320, 568],
] as const) {
  test(`every inside can be read on a phone, ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/codex');
    const buttons = page.getByTestId('how-it-is-done');
    await expect(buttons).toHaveCount(22);
    for (const button of await buttons.all()) {
      await button.click();
      const drawing = page.locator('.inside__drawing');
      await expect(drawing).toBeInViewport({ ratio: 1 });
      const { letters, hidden } = await drawing.evaluate((svg) => {
        const box = svg.getBoundingClientRect();
        const texts = [...svg.querySelectorAll('text')].map((text) => text.getBoundingClientRect());
        return {
          letters: Math.min(...texts.map((text) => text.height)),
          hidden: texts.filter(
            (a, i) =>
              a.left < box.left - 1 ||
              a.right > box.right + 1 ||
              texts.some(
                (b, k) =>
                  k > i &&
                  a.left < b.right - 1 &&
                  b.left < a.right - 1 &&
                  a.top < b.bottom - 4 &&
                  b.top < a.bottom - 4,
              ),
          ).length,
        };
      });
      expect(letters).toBeGreaterThan(10);
      expect(hidden).toBe(0);
      await page.keyboard.press('Escape');
    }
  });
}

for (const view of ['simple', 'under the hood']) {
  test(`a path that is lit up is never hidden by another wire: ${view}`, async ({ page }) => {
    // Writes down the colour of each line of a picture, in the order of painting.
    await page.addInitScript(() => {
      const { stroke, clearRect } = CanvasRenderingContext2D.prototype;
      const lines: string[] = [];
      CanvasRenderingContext2D.prototype.clearRect = function (...box) {
        document.documentElement.dataset.lines = lines.splice(0).join(' ');
        clearRect.apply(this, box);
      };
      CanvasRenderingContext2D.prototype.stroke = function (path?: Path2D) {
        lines.push(String(this.strokeStyle));
        stroke.apply(this, path ? [path] : ([] as never));
      };
    });
    await page.goto('/#/library/ai-inference');
    if (view !== 'simple') await page.getByTestId('under-the-hood').click();
    await page.locator('[aria-pressed=false]').filter({ hasText: 'connection' }).first().click();
    // A wire that is not lit up is pale, and half transparent.
    const pale = 'rgba(211, 221, 228, 0.43';
    const order = () =>
      page.evaluate((pale) => {
        const lines = document.documentElement.dataset.lines!.split(/ (?=#|rgba)/);
        const lit = lines.findIndex((l) => /^(#7b3fc4|rgba\(123, 63, 196)/.test(l));
        return { lit, pale: lines.findLastIndex((l) => l.startsWith(pale)) };
      }, pale);
    await expect.poll(async () => (await order()).pale).toBeGreaterThan(-1);
    const { lit, pale: last } = await order();
    expect(lit).toBeGreaterThan(last);
  });
}
