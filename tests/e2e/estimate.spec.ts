import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('a level starts with numbers, and the board has the same ones', async ({ page }) => {
  await page.goto('/#/level/hug-of-death');
  await page.getByTestId('learn-more').locator('summary').click();
  const estimate = page.locator('.quiz');
  await expect(estimate).toContainText('Do the numbers');
  await estimate.getByRole('button', { name: 'About 5', exact: true }).click();
  await expect(estimate).toContainText('Not quite.');
  await expect(estimate).toContainText('Little’s law');

  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.click(9, 4);
  // A bigger one can do more, and says so before it is bought.
  await expect(page.getByTestId('abilities')).toContainText('+11 14/s');
  await page.keyboard.press('u');
  await expect(page.getByTestId('abilities')).toContainText('+17 25/s');
  await board.click(5, 4);
  await expect(page.getByText('It keeps a slot while it waits')).toBeVisible();
});
