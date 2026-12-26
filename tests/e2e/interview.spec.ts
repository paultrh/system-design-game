import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DESIGNS } from '../interview/designs';
import type { Step } from '../../src/core/ops/solution';
import { Board } from './driver';

const next = (page: Page) => page.getByTestId('iv-next').click();

async function answer(page: Page, id: string): Promise<void> {
  await page.locator(`.iv-questions [data-id=${id}]`).click();
}

test('an interview from the first question to the scorecard', async ({ page }, info) => {
  test.setTimeout(150_000);
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  await page.goto('/#/interview/url-shortener');
  await page.getByTestId('iv-begin').click();

  for (const id of ['scale', 'ratio', 'priority', 'analytics']) await answer(page, id);
  await shot('clarify');
  await next(page);

  for (const guess of ['40', '4000', '30']) {
    await page.locator('input[name=guess]').fill(guess);
    await page.getByRole('button', { name: 'Answer' }).click();
    if (guess === '30') await shot('estimate');
    await next(page);
  }

  for (const id of ['table', 'random', 'temporary', 'async']) {
    await answer(page, id);
    if (id === 'temporary') await shot('decide');
    await next(page);
  }

  await answer(page, 'post');
  await next(page);
  for (let step = 0; step < 6; step++) await page.locator(`[data-step="${step}"]`).click();
  await shot('trace');
  await next(page);

  await shot('consequences');
  await page.getByTestId('iv-board').click();

  const board = new Board(page);
  await page.getByTestId('speed').fill('2');
  const cells = new Map<string, [number, number]>([
    ['www', [1, 4]],
    ['d', [15, 3]],
  ]);
  const build = async (step: Step) => {
    await page.keyboard.press('Escape');
    if (step[0] === 'place') {
      await board.place(step[1], step[2], step[3]);
      cells.set(step[4], [step[2], step[3]]);
    } else if (step[0] === 'link') await board.link(cells.get(step[1])!, cells.get(step[2])!);
    else if (step[0] === 'upgrade') {
      await board.click(...cells.get(step[1])!);
      await page.keyboard.press('u');
    }
  };
  for (const [i, steps] of DESIGNS.sensible.waves.entries()) {
    for (const step of steps as Step[]) await build(step);
    await page.keyboard.press('Escape');
    if (i === 0) await shot('build');
    await board.startWave();
    const over = i === 2 ? page.getByText('Your design held.') : page.getByTestId('start-wave');
    await expect(over).toBeVisible({ timeout: 40_000 });
  }

  // Clicks were meant to go through a queue, and this board has none.
  await expect(page.getByText('Your board has no message queue')).toBeVisible();
  await shot('defend');
  for (let i = 0; i < 3; i++) {
    await page.locator('.iv-questions .btn').first().click();
    await next(page);
  }
  await page.getByTestId('iv-skip').click();
  await expect(page.getByTestId('iv-verdict')).toContainText(/pass/i);
  await page.screenshot({ path: info.outputPath('score.png'), fullPage: true });
});

test('an interview goes on where it stopped when the page is loaded again', async ({ page }) => {
  await page.goto('/#/interview/url-shortener');
  await page.getByTestId('iv-begin').click();
  for (const id of ['scale', 'ratio', 'priority', 'analytics']) await answer(page, id);
  await next(page);
  await page.locator('input[name=guess]').fill('40');
  await page.getByRole('button', { name: 'Answer' }).click();
  await next(page);

  await page.reload();
  await page.getByTestId('iv-resume').click();
  await expect(page.getByText('Estimate 2 of 3')).toBeVisible();

  // Starting over is always possible.
  await page.goto('/#/interview');
  await page.goto('/#/interview/url-shortener');
  await page.getByTestId('iv-begin').click();
  await expect(page.getByText('4 left')).toBeVisible();
});
