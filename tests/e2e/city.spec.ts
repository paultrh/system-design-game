import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { LEVELS } from '../../src/core/ops/levels';

/** Half of the levels are won: some acts are in full colour, and some are pale. */
async function open(page: Page, language: string): Promise<void> {
  const stars = Object.fromEntries(LEVELS.slice(0, 12).map(({ id }) => [id, 3]));
  await page.goto('/');
  await page.evaluate((save) => localStorage.setItem('five-nines', JSON.stringify(save)), {
    stars,
    language,
  });
  await page.goto('/#/campaign');
  await page.reload();
  await expect(page.locator('.city__road')).toBeVisible();
}

/** Asks the browser what is really painted at each place, with the fonts and the sizes that it uses. */
function covered(): string[] {
  const found: string[] = [];
  // The security policy allows no style sheet but ours.
  const [style] = document.styleSheets;
  style!.insertRule('.city__stands * { pointer-events: painted }');
  style!.insertRule(
    ':is(.city__road, .stop, .stop *, .sign, .founder, .zone) { pointer-events: none !important }',
  );
  const look = (what: string, x: number, y: number) => {
    if (document.elementFromPoint(x, y)?.closest('.city__stands')) found.push(what);
  };

  const road = document.querySelector<SVGSVGElement>('.city__road')!;
  const paths = [...road.querySelectorAll<SVGPathElement>('path')];
  // The whole road is the widest line with round ends.
  const whole = paths.find((path) => path.getAttribute('stroke-width') === '28')!;
  // Not `getScreenCTM`: Firefox leaves out that a very narrow screen shows a smaller map.
  const frame = road.getBoundingClientRect();
  const { x: left, y: top, width } = road.viewBox.baseVal;
  const scale = frame.width / width;
  for (let at = 0; at < whole.getTotalLength(); at += 24) {
    const [a, b] = [whole.getPointAtLength(at), whole.getPointAtLength(at + 1)];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    for (const aside of [-13, 13]) {
      const x = a.x - ((b.y - a.y) / length) * aside;
      const y = a.y + ((b.x - a.x) / length) * aside;
      const [across, down] = [frame.left + (x - left) * scale, frame.top + (y - top) * scale];
      look(`the road at ${Math.round(across)} ${Math.round(down)}`, across, down);
    }
  }

  const plates = [...document.querySelectorAll('.stop__disc, .stop__name, .stop__count, .sign')];
  const boxes = plates.map((plate) => ({
    plate,
    what: plate.textContent!.trim().replace(/\s+/g, ' ') || plate.getAttribute('data-number'),
    box: plate.getBoundingClientRect(),
  }));
  for (const { plate, what, box } of boxes) {
    for (let x = box.left + 2; x < box.right; x += 12)
      for (let y = box.top + 2; y < box.bottom; y += 12) look(`${what}`, x, y);
    if (box.left < 0 || box.right > innerWidth) found.push(`${what} leaves the screen`);
    for (const other of boxes) {
      const isApart =
        other.box.left >= box.right ||
        other.box.right <= box.left ||
        other.box.top >= box.bottom ||
        other.box.bottom <= box.top;
      const isSame = other.plate.closest('.stop, .sign') === plate.closest('.stop, .sign');
      if (!isApart && !isSame) found.push(`${what} touches ${other.what}`);
    }
  }
  return [...new Set(found)];
}

for (const language of ['en', 'fr', 'es']) {
  for (const width of [320, 390, 820, 1440]) {
    test(`nothing covers the road in ${language}, ${width} pixels wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await open(page, language);
      // The browser only knows what is at a place that is on the screen.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0));
      expect(await page.evaluate(covered)).toEqual([]);
    });
  }
}

test('the city moves, but only what is on the screen', async ({ page }) => {
  await open(page, 'en');
  const states = (kind: string) =>
    page
      .locator(`.mover--${kind}`)
      .evaluateAll((movers) => movers.map((mover) => mover.getAnimations()[0]?.playState));
  await expect
    .poll(async () => new Set(await states('car')))
    .toEqual(new Set(['running', 'paused']));
  expect(await states('plane')).toEqual(['paused']);
  await page.locator('.mover--plane').evaluate((plane) => {
    plane.parentElement!.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await expect.poll(() => states('plane')).toEqual(['running']);
});

test('the city stands still for those who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'en');
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ playState }) => playState === 'running')
      .map(({ effect }) => (effect as KeyframeEffect).target?.outerHTML.slice(0, 90)),
  );
  expect(running).toEqual([]);
  await expect(page.locator('.mover--plane')).toHaveCount(1);
});
