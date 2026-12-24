import { expect, test } from '@playwright/test';

const SCREEN = /library-screen.*\.js/;

test('a page from before an update loads the new one', async ({ page }) => {
  await page.goto('/');
  let gone = true;
  await page.route(SCREEN, (route) =>
    gone ? route.fulfill({ status: 404, body: '' }) : route.continue(),
  );
  // The browser asks for the page itself again.
  page.on('request', (request) => {
    if (request.isNavigationRequest()) gone = false;
  });
  await page.goto('/#/library');
  await expect(page.getByRole('heading', { name: 'Library', level: 1 })).toBeVisible();
});

test('a page that never loads says so, instead of staying blank', async ({ page }) => {
  await page.goto('/');
  await page.route(SCREEN, (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/#/library');
  await expect(page.getByRole('heading', { name: 'This page did not load' })).toBeVisible();
  await page.goto('/#/codex');
  await expect(page.getByRole('heading', { name: 'Codex' })).toBeVisible();
});

test('the licences of what the game is made of travel with it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Licences' }).click();
  for (const part of ['PolyForm Noncommercial', 'SIL OPEN FONT LICENSE', 'lit-html', 'zod'])
    await expect(page.locator('body')).toContainText(part);
});
