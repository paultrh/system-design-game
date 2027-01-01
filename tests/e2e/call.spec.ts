import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('the first acts say how full each part will be, and what to do about it', async ({ page }) => {
  await page.goto('/#/level/hug-of-death');
  await page.getByTestId('begin').click();
  await expect(page.getByText('How full the next wave makes it')).toBeVisible();
  // One server can just about take the first wave. The second is double.
  const board = new Board(page);
  await board.place('lb', 3, 4);
  await board.link([1, 4], [3, 4]);
  await board.link([3, 4], [5, 4]);
  await expect(page.getByText(/will be \d+% full/)).toHaveCount(0);
  await page.getByTestId('speed').fill('2');
  await board.startWave();
  await expect(page.getByText(/app-1 will be 1\d\d% full/)).toBeVisible({ timeout: 30_000 });
});

test('later, the player calls the load, and hears whether that was right', async ({ page }) => {
  await page.goto('/#/level/no-two-alike');
  await page.getByTestId('begin').click();
  await expect(page.getByText('How full the next wave makes it')).toHaveCount(0);
  const call = page.getByTestId('call');
  await expect(call).toContainText('how full will sql-1 get?');
  // 3 pages of 4.2 a second, and a little more: nearly full.
  await call.getByRole('button', { name: '75 to 100%' }).click();
  await expect(call.getByRole('button', { name: '75 to 100%' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByTestId('speed').fill('2');
  await page.getByTestId('start-wave').click();
  await expect(page.getByTestId('call-live')).toContainText('Peak so far');
  await expect(
    page.getByText(/You called it: sql-1 was \d+% full on paper, and \d+% at its worst/),
  ).toBeVisible({ timeout: 30_000 });
});
