import { expect, test } from '@playwright/test';

/** A blocked style or font breaks quietly, so listen for the browser's complaint. */
test('every screen works under the content security policy', async ({ page }) => {
  const complaints: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') complaints.push(message.text());
  });
  const screens = ['campaign', 'codex', 'interview', 'interview/url-shortener', 'builder'];
  for (const screen of [...screens, 'library', 'library/uber']) {
    await page.goto(`/#/${screen}`);
    await expect(page.locator('nines-app h1, nines-app h2').first()).toBeVisible();
  }
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  await expect(page.locator('.ops__board canvas')).toBeVisible();
  expect(complaints).toEqual([]);
});

test('the page cannot talk to anybody else', async ({ page }) => {
  await page.goto('/');
  const leaked = await page.evaluate(() =>
    fetch('https://example.com', { mode: 'no-cors' }).then(
      () => true,
      () => false,
    ),
  );
  expect(leaked).toBe(false);
});
