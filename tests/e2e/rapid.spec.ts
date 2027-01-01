import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CARDS, DRAWERS } from '../../src/core/drill/cards';

const cardOn = async (page: Page) => {
  const id = await page.getByTestId('need').getAttribute('data-card');
  return CARDS.find((card) => card.id === id)!;
};

test('a right answer scores, and three mistakes end the interview', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('rapid').click();
  await page.getByTestId('drill-start').click();

  const first = await cardOn(page);
  await page.locator(`[data-drawer=${first.answer}]`).click();
  await expect(page.getByText(first.why)).toBeVisible();
  // The next card comes by itself.
  await expect(page.getByTestId('need')).not.toHaveAttribute('data-card', first.id);
  await expect(page.getByTestId('drill-score')).not.toHaveText('0');

  for (let life = 0; life < 3; life++) {
    const { answer, also } = await cardOn(page);
    // Keys work as well as the mouse.
    const wrong = DRAWERS.findIndex((drawer) => drawer !== answer && drawer !== also);
    await page.keyboard.press(String(wrong + 1));
    await page.getByTestId('drill-next').click();
  }
  await expect(page.getByTestId('drill-end')).toContainText('New record');
  await expect(page.getByText('Worth another look')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByTestId('rapid')).toContainText('Your record');
});

test('a card, its drawers and its answer fit on a phone, and can be read by everybody', async ({
  page,
}) => {
  for (const [width, height] of [
    [360, 640],
    [640, 360],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/#/rapid');
    await page.reload();
    await page.getByTestId('drill-start').click();
    const card = await cardOn(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const wrong = DRAWERS.find((drawer) => drawer !== card.answer && drawer !== card.also)!;
    await page.locator(`[data-drawer=${wrong}]`).click();
    await expect(page.getByTestId('drill-next')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.drawer').last()).toBeInViewport({ ratio: 0.99 });
  }
});

test('today’s ten are marked one by one, and counted once a day', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/#/rapid');
  await page.getByTestId('daily').click();
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(`${i + 1}/10`)).toBeVisible();
    const { id, answer, also } = await cardOn(page);
    const wrong = DRAWERS.find((drawer) => drawer !== answer && drawer !== also)!;
    await page.locator(`[data-drawer=${i === 0 ? wrong : answer}]`).click();
    if (i === 0) await page.getByTestId('drill-next').click();
    else await page.keyboard.press('Enter');
    if (i < 9) await expect(page.getByTestId('need')).not.toHaveAttribute('data-card', id);
  }
  await expect(page.getByTestId('daily-end')).toContainText('9 right');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page.getByRole('link', { name: /Learn it in level/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Done: 9 of 10. New ones tomorrow.')).toBeVisible();
});
