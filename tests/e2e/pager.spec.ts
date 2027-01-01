import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('carry the pager, hand it over, and look under the hood', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/level/pager');
  await page.getByTestId('learn-more').locator('summary').click();
  await expect(page.getByTestId('bargain')).toBeVisible();
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await expect(page.locator('[data-kind=manageddb]')).toHaveCount(0);
  await board.link([12, 2], [12, 7]);
  await board.link([7, 4], [12, 7]);
  await board.startWave();
  await page.getByTestId('promote').click({ timeout: 40_000 });
  await expect(page.getByTestId('pager')).toHaveCount(0);

  await expect(page.getByTestId('start-wave')).toBeVisible({ timeout: 60_000 });
  await board.click(12, 2);
  await page.getByTestId('evolve').click();
  await expect(page.getByTestId('cloud-note')).toContainText('Run by your provider');
  // The same board, with each half in its zone: the other one is a part to click like any other.
  await page.keyboard.press('Escape');
  const hood = page.getByTestId('under-the-hood');
  await hood.click();
  await expect(hood).toHaveText('Simple view');
  await board.click(12, 6);
  await expect(page.locator('.inspector')).toContainText('Managed database');
  await hood.click();
  await expect(hood).toHaveText('Under the hood');
});

test('the load balancer is earned with a short explanation, then the provider runs it', async ({
  page,
}) => {
  await page.goto('/#/level/hug-of-death');
  await expect(page.getByTestId('prize')).toContainText('Load balancer');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.place('lb', 3, 4);
  await expect(page.locator('.inspector').getByTestId('own-note')).toContainText(
    'Your own machine',
  );
  await board.link([1, 4], [3, 4]);
  await board.link([3, 4], [5, 4]);
  for (const y of [2, 6, 7]) {
    await board.place('server', 5, y);
    await board.link([3, 4], [5, y]);
    await board.link([5, y], [9, 4]);
  }
  for (let faster = 0; faster < 2; faster++) await page.keyboard.press('+');
  for (let wave = 0; wave < 3; wave++) {
    await expect(page.getByTestId('start-wave')).toBeVisible({ timeout: 30_000 });
    await board.startWave();
    await expect(page.getByTestId('start-wave')).toHaveCount(0);
  }
  const earned = page.getByTestId('earned');
  await expect(earned.getByRole('listitem')).toHaveCount(4, { timeout: 30_000 });
  await expect(earned).toContainText('list of healthy servers');
  await earned.getByTestId('how-it-is-done').click();
  await expect(page.getByTestId('inside')).toContainText('Round robin');

  // From the next level on, the provider runs it.
  await page.goto('/#/level/read-heavy');
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('cloud-legend')).toBeVisible();
});
