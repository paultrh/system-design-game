import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('ctrl z takes back the last thing that was built', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  const undo = page.getByTestId('undo');
  const names = page.locator('.inspector h2');
  await expect(undo).toHaveCount(0);

  await board.place('server', 4, 4);
  await board.place('db', 8, 4);
  await expect(names).toHaveText('Database');
  await page.keyboard.press('Control+z');
  await expect(names).toHaveCount(0);
  await board.click(8, 4);
  await expect(names).toHaveCount(0);

  await page.keyboard.press('Control+Shift+z');
  await board.click(8, 4);
  await expect(names).toHaveText('Database');

  // A part that was dragged goes back in one step.
  await board.click(8, 4);
  await board.drag([8, 4], [8, 6]);
  await undo.click();
  await board.click(8, 4);
  await expect(names).toHaveText('Database');
  await undo.click();
  await undo.click();
  await expect(undo).toHaveCount(0);
});
