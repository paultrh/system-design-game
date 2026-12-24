import { expect, test } from '@playwright/test';

test('a famous system can be read, played, and rebuilt', async ({ page }) => {
  await page.goto('/#/');
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByRole('link', { name: 'Uber' }).click();
  const path = page.getByRole('button', { name: 'Show the path: sale' });
  await path.click();
  await expect(path).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: 'Play its worst hour' }).click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'A car in four minutes' }),
  ).toBeVisible();

  await page.goto('/#/library/uber');
  await page.getByRole('button', { name: 'Change it in the stage builder' }).click();
  await expect(page.locator('.bar__title')).toContainText('A car in four minutes');
});
