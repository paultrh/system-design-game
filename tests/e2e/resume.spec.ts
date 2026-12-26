import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('a level goes on where it stopped when the page is loaded again', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  const names = page.locator('.inspector h2');
  await board.place('server', 4, 4);
  await board.place('db', 8, 4);
  await board.place('server', 4, 7);
  await page.keyboard.press('Control+z');

  await page.reload();
  await page.getByTestId('resume').click();
  await board.click(8, 4);
  await expect(names).toHaveText('Database');
  await page.keyboard.press('Escape');
  await board.click(4, 7);
  await expect(names).toHaveCount(0);

  // Another level starts at its beginning, and so does this one for those who ask.
  await page.goto('/#/level/hug-of-death');
  await expect(page.getByTestId('begin')).toBeVisible();
  await expect(page.getByTestId('resume')).toHaveCount(0);
  await page.goto('/#/level/hello-world');
  await expect(page.getByTestId('resume')).toBeVisible();
  await page.getByTestId('begin').click();
  await board.click(8, 4);
  await expect(names).toHaveCount(0);
});
