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

test('the cloud appears once a level has explained it', async ({ page }) => {
  await page.goto('/#/level/hug-of-death');
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('cloud-legend')).toHaveCount(0);
  await page.goto('/#/level/lights-out');
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('cloud-legend')).toBeVisible();
});
