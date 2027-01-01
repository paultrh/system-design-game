import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('a cheap board earns the best grade, and the map remembers it', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.place('server', 4, 4);
  await board.link([1, 4], [4, 4]);
  await board.place('db', 7, 4);
  await board.link([4, 4], [7, 4]);
  await expect(page.getByTestId('cost')).toContainText('$250');
  await page.getByTestId('speed').fill('2');
  for (let wave = 1; wave <= 3; wave++) {
    if (wave === 3) {
      await board.click(4, 4);
      await page.getByRole('button', { name: /^Upgrade/ }).click();
    }
    await board.startWave();
    if (wave < 3)
      await expect(page.getByText(`Next, wave ${wave + 1} of 3`)).toBeVisible({ timeout: 30_000 });
  }
  const reward = page.getByTestId('reward');
  await expect(reward).toContainText('Your board cost $390', { timeout: 30_000 });
  await expect(reward.locator('.grade--stamp')).toHaveText('S');
  await expect(reward).toContainText('Seed');

  await page.goto('/#/campaign');
  await expect(page.getByTestId('company')).toContainText('$300k');
  await expect(page.locator('.stop.is-done .grade')).toHaveText('S');
});
