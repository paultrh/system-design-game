import { expect, test } from '@playwright/test';
import { Board } from './driver';

test('tape bundles arrows, and one more arrow then serves them all', async ({ page }) => {
  await page.goto('/#/builder');
  await page.getByTestId('new-stage').click();
  const board = new Board(page);
  await board.place('server', 5, 2);
  await board.place('server', 5, 6);
  await board.place('db', 12, 4);
  await board.place('cache', 12, 8);
  await board.link([5, 2], [12, 4]);
  await board.link([5, 6], [12, 4]);
  const saved = () =>
    page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('five-nines-stage:'))!;
      return JSON.parse(localStorage.getItem(key)!).prebuilt;
    });

  // A strip across both arrows.
  await page.getByTestId('tape').click();
  await board.drag([7, 1.2], [7, 6.8]);
  await expect(page.locator('.link-bar')).toContainText('2 connections on one tape');
  const [tape] = (await saved()).tapes;
  expect(tape).toMatchObject({ from: [0, 1], to: [2] });

  // From its dot, one arrow links both servers to the cache.
  await board.drag([tape.x + 0.27, tape.y], [12, 8]);
  expect((await saved()).links).toHaveLength(4);

  // Dropping on the tape takes a new server in.
  await board.place('server', 5, 8);
  await board.link([5, 8], [tape.x, tape.y]);
  expect((await saved()).links).toHaveLength(6);

  // It moves by its strip, and nothing else does.
  await board.drag([tape.x, tape.y - 0.25], [tape.x + 1.2, tape.y + 0.85]);
  expect((await saved()).tapes[0]).toMatchObject({ x: tape.x + 1, y: tape.y + 1 });
  expect((await saved()).nodes[0]).toMatchObject({ x: 5, y: 2 });
});

test('arrows that are selected can be taped together', async ({ page }) => {
  await page.goto('/#/builder');
  await page.getByTestId('new-stage').click();
  const board = new Board(page);
  await board.place('server', 5, 2);
  await board.place('server', 5, 6);
  await board.place('db', 12, 4);
  await board.link([5, 2], [12, 4]);
  await board.link([5, 6], [12, 4]);
  await board.click(6.5, 2);
  await expect(page.locator('.link-bar')).toContainText('Connection selected');
  await page.keyboard.down('Shift');
  await board.click(6.5, 6);
  await page.keyboard.up('Shift');
  await expect(page.locator('.link-bar')).toContainText('2 connections selected');
  await page.locator('.link-bar').getByRole('button', { name: 'Tape' }).click();
  await expect(page.locator('.link-bar')).toContainText('2 connections on one tape');
  await page.keyboard.press('Delete');
  await expect(page.locator('.link-bar')).toHaveCount(0);
});
