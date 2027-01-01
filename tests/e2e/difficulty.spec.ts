import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('the difficulty is chosen once, and changes the levels', async ({ page }) => {
  await page.goto('/#/level/hug-of-death');
  await page.getByTestId('begin').click();
  // Endless money is not worth a line, but the price of the board always is.
  await expect(page.getByTestId('cash')).toHaveCount(0);
  await expect(page.getByTestId('cost')).toContainText('$250');

  await page.goto('/#/campaign');
  await page.getByText('Chaos monkey', { exact: true }).click();
  await page.reload();
  await expect(page.getByRole('radio', { name: /Chaos monkey/ })).toBeChecked();

  await page.goto('/#/level/hug-of-death');
  await expect(page.locator('.brief__rules')).toContainText('Chaos monkey');
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('cash')).toHaveText('$300');
  await expect(page.locator('.bar__title')).toContainText('Chaos monkey');
  await expect(page.getByText('No advisor on Chaos monkey')).toBeVisible();
});

test('whoever loses a hard level can see how it is done, on a phone too', async ({ page }) => {
  await page.goto('/#/campaign');
  await page.getByText('Hard', { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/level/black-friday');
  await page.getByTestId('begin').click();
  // No advisor, so no way to peek before trying.
  await expect(page.getByTestId('see-solution')).toHaveCount(0);
  await page.getByTestId('speed').fill('2');
  const board = new Board(page);
  // Nothing is built, so the orders drown the database.
  const lost = page.getByTestId('see-solution');
  const next = page.getByTestId('start-wave');
  while (!(await lost.isVisible())) {
    if (await next.isEnabled()) await board.startWave();
    await expect(lost.or(next).first()).toBeVisible({ timeout: 30_000 });
  }
  await lost.click();
  const solution = page.getByTestId('solution');
  await expect(solution).toContainText('Put tape where the picture shows it');
  await expect(solution.locator('.plan__tape').first()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
