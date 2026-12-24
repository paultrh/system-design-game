import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};
const times = (count: number, key: string): string[] => Array.from({ length: count }, () => key);

test('a level can be built, corrected and started without a mouse', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').press('Enter');
  const spoken = page.getByTestId('spoken');

  // The first arrow key goes to the board, on the internet.
  await press(page, 'ArrowRight');
  await expect(page.locator('.ops__board canvas')).toBeFocused();
  await press(page, 'ArrowLeft');
  await expect(spoken).toContainText('Internet');

  // A server three squares to the right, and a database behind it.
  await press(page, '1', ...times(3, 'ArrowRight'), 'Enter');
  await expect(spoken).toContainText('App server');
  await press(page, '2', ...times(3, 'ArrowRight'), 'Enter');
  await expect(spoken).toContainText('Database');

  await press(page, ...times(3, 'ArrowLeft'), 'c', ...times(3, 'ArrowRight'), 'Enter');
  await press(page, ...times(6, 'ArrowLeft'), 'c', ...times(3, 'ArrowRight'), 'Enter');
  await expect(spoken).toContainText('Sends to sql-1');

  // The same again cuts the connection, and once more brings it back.
  const connect = ['c', ...times(3, 'ArrowRight'), 'Enter', ...times(3, 'ArrowLeft')];
  await press(page, ...connect);
  await expect(spoken).not.toContainText('Sends to');
  await press(page, ...connect);
  await expect(spoken).toContainText('Sends to sql-1');

  await press(page, ...times(8, '+'), 'Space');
  await expect(page.getByText('Live, wave 1 of 3')).toBeVisible();
});

test('a part can be moved and sold without a mouse', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').press('Enter');
  const spoken = page.getByTestId('spoken');
  // From the palette, the keyboard goes on to the board.
  await page.locator('[data-kind=server]').press('Enter');
  await expect(page.locator('.ops__board canvas')).toBeFocused();
  await press(page, 'ArrowRight', 'ArrowRight', 'Enter');
  await expect(spoken).toContainText('App server');
  await press(page, 'm', 'ArrowUp', 'Enter');
  await expect(spoken).toContainText('App server');
  await press(page, 'Delete', 'ArrowDown', 'ArrowUp');
  await expect(spoken).toContainText('Empty square');
});

test('Space presses the button that has the keyboard, and pauses otherwise', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').press('Enter');
  await page.getByTestId('speed').focus();
  await press(page, 'Tab', 'Space');
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0);

  // After a click with the mouse, Space is still the shortcut.
  await page.getByRole('button', { name: 'Unmute' }).click();
  await press(page, 'Space');
  await expect(page.locator('.toast')).toContainText('Connect the internet');
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeVisible();
});
