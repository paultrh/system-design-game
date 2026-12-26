import { expect, test } from '@playwright/test';

test('the game speaks the language of the browser, until the player chooses another', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'fr-CA' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('.mode--campaign strong')).toHaveText('Campagne');

  await page.locator('.home__links select').selectOption('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.goto('/#/level/hello-world');
  await expect(page.getByTestId('learn-more')).toContainText('Más información');
  await context.close();
});
