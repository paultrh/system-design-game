import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('a stage is built, exported, imported again and played', async ({ page, browser }) => {
  await page.goto('/#/builder');
  await page.getByTestId('new-stage').click();
  await page.getByLabel('Title').fill('Tiny shop');
  await page.getByLabel('Title').press('Tab');

  // Typing in a form must not trigger the shortcuts of the board.
  await page.getByLabel('Company').fill('123 Mum & Dad');
  await page.getByLabel('Company').press('Tab');
  await expect(page.locator('.part.is-on')).toHaveCount(0);

  const board = new Board(page);
  await board.place('server', 4, 4);
  await board.place('db', 7, 4);
  await board.link([1, 4], [4, 4]);
  await board.link([4, 4], [7, 4]);

  await page.getByRole('tab', { name: 'Waves' }).click();
  const waves = page.getByTestId('wave');
  await expect(waves).toHaveCount(3);
  await page.getByLabel('Delete wave 3').click();
  await page.getByLabel('Delete wave 2').click();
  await waves.getByLabel('Lasts').fill('6');
  await waves.getByLabel('Per second').fill('1');
  await waves.getByLabel('Per second').press('Tab');
  await page.getByRole('tab', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Run it with nobody playing' }).click();
  await expect(page.getByTestId('rehearsal')).toContainText('wins alone');

  // Nothing is lost by leaving.
  await page.reload();
  await expect(page.locator('.bar__title')).toContainText('Tiny shop');
  const download = page.waitForEvent('download');
  await page.getByTestId('export').click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe('tiny-shop.stage.json');

  const friend = await browser.newPage();
  await friend.goto('/#/builder');
  await friend.getByLabel('Stage file').setInputFiles(await saved.path());
  await friend.getByTestId('play-stage').click();
  await expect(friend.getByText('123 Mum & Dad').first()).toBeVisible();
  await friend.getByTestId('begin').click();
  await new Board(friend).startWave();
  await expect(friend.getByText('Still standing')).toBeVisible({ timeout: 30_000 });
  await friend.getByRole('button', { name: 'Leave' }).last().click();
  await expect(friend.getByRole('tab', { name: 'Stage' })).toBeVisible();
  await friend.close();
});

test('a file that is not a stage is refused with a reason', async ({ page }) => {
  await page.goto('/#/builder');
  const file = { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') };
  await page.getByLabel('Stage file').setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText('not a stage file');
});

test('a wish becomes a request for an assistant, and its answer a stage', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/');
  await page.getByRole('link', { name: 'Stage builder' }).click();
  await page.getByTestId('wish').fill('A tea shop goes viral');
  await page.getByTestId('ask').click();
  await expect(page.getByText('Copied.')).toBeVisible();
  const request = await page.evaluate(() => navigator.clipboard.readText());
  expect(request).toContain('A tea shop goes viral');

  await page.getByTestId('answer').fill('I made this: {"title": "Tea"}');
  await page.getByTestId('open-answer').click();
  await expect(page.getByRole('alert')).toContainText('not a stage file');

  const example = request.split('## An example')[1]!.split('## The schema')[0]!;
  await page.getByTestId('answer').fill(`Here you are:\n${example}\nEnjoy!`);
  await page.getByTestId('open-answer').click();
  await expect(page.locator('.bar__title')).toContainText('The Same Ten Articles');
});
