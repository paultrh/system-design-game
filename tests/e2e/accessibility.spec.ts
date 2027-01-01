import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  '',
  'campaign',
  'interview',
  'interview/url-shortener',
  'library',
  'library/uber',
  'codex',
  'rapid',
  'builder',
  'level/hug-of-death',
];

for (const width of [1280, 390]) {
  test(`every page passes an accessibility check, ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const check = async (name: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      const found = violations.map(({ id, nodes }) => `${name}: ${id} ${nodes[0]?.html}`);
      expect.soft(found).toEqual([]);
    };
    for (const path of PAGES) {
      await page.goto(`/#/${path}`);
      await expect(page.locator('h1').first()).toBeVisible();
      await check(path || 'home');
    }
    await page.getByTestId('begin').click();
    await check('board');
  });
}
