import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { LEVELS } from '../../src/core/ops/levels';
import { Board } from './driver';

test('a newcomer can follow the hints and win the first level', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Campaign').first().click();
  await expect(page.locator('.stop.is-next')).toContainText('Hello, World');
  await expect(page.getByTestId('founder')).toHaveAttribute('data-stop', '1');
  await page.getByTestId('play').click();
  await page.getByTestId('begin').click();

  const board = new Board(page);
  const hint = page.getByTestId('hint');
  await expect(hint).toContainText('1/6');
  // The first time that a part appears, a hand points at it and the game says what it is.
  await expect(page.getByTestId('coach')).toContainText('a machine that runs your code');
  await board.place('server', 4, 4);
  await expect(hint).toContainText('2/6');
  await board.link([1, 4], [4, 4]);
  await expect(hint).toContainText('3/6');
  await board.place('db', 7, 4);
  await expect(hint).toContainText('4/6');
  // Drawn backwards on purpose: the game understands anyway.
  await board.link([7, 4], [4, 4]);
  await expect(hint).toContainText('5/6');

  await page.getByTestId('speed').fill('2');
  for (let wave = 1; wave <= 3; wave++) {
    await board.startWave();
    if (wave < 3) {
      await expect(page.getByText(`Next, wave ${wave + 1} of 3`)).toBeVisible({ timeout: 30_000 });
    }
    if (wave === 2) {
      await expect(hint).toContainText('6/6');
      // A hand shows where to press: the server, then its button.
      const spot = page.locator('.coach__spot');
      const covers = async (box: { x: number; y: number }) => {
        await expect
          .poll(async () => {
            const lit = (await spot.boundingBox())!;
            const [dx, dy] = [box.x - lit.x, box.y - lit.y];
            return dx > 0 && dy > 0 && dx < lit.width && dy < lit.height;
          })
          .toBe(true);
      };
      await covers(await board.pixel(4, 4));
      await board.click(4, 4);
      await expect(hint).toContainText('make it bigger');
      const button = page.getByRole('button', { name: /^Upgrade/ });
      const { x, y, width, height } = (await button.boundingBox())!;
      await covers({ x: x + width / 2, y: y + height / 2 });
      await button.click();
      await expect(page.getByTestId('coach')).toHaveCount(0);
      await expect(hint).toHaveCount(0);
    }
  }
  await expect(page.getByText('Still standing')).toBeVisible({ timeout: 30_000 });
  await page.getByText('To check who is asking').click();
  await expect(page.getByText('Right.')).toBeVisible();

  await page.getByTestId('next-level').click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Hug of Death' }),
  ).toBeVisible();
  // On a slow machine, the walk can be over before anybody looks.
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('.founder.is-walking')) Object.assign(window, { walked: true });
    }).observe(document.body, { subtree: true, attributeFilter: ['class'] });
  });
  await page.goto('/#/campaign');
  await expect(page.locator('.stop.is-done')).toHaveCount(1);
  await expect(page.locator('.stop.is-next')).toContainText('Hug of Death');
  const founder = page.getByTestId('founder');
  await expect(founder).toHaveAttribute('data-stop', '2');
  await expect.poll(() => page.evaluate(() => 'walked' in window)).toBe(true);
  await expect(founder).not.toHaveClass(/is-walking/);
  await standsOn(page, 'Hug of Death');
});

test('forbidden links explain themselves', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.place('db', 5, 4);
  await board.link([1, 4], [5, 4]);
  await expect(page.getByText('Never expose a data store')).toBeVisible();
});

test('no screen starts with an error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  await page.goto('/#/builder');
  await page.goto('/#/codex');
  expect(errors).toEqual([]);
});

test('dragging a part moves it, and its connections follow', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  const hint = page.getByTestId('hint');
  await board.place('server', 4, 4);
  await board.link([1, 4], [4, 4]);
  await expect(hint).toContainText('3/6');
  await expect(page.getByLabel('Sell')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Sell')).toBeHidden();
  await board.drag([4, 4], [6, 6]);
  await board.place('db', 9, 6);
  // The dot is found at the new place only.
  await board.link([6, 6], [9, 6]);
  await expect(hint).toContainText('5/6');
});

/** The feet of the founder are on the disc of a stop. */
async function standsOn(page: Page, title: string): Promise<void> {
  const feet = (await page.locator('.founder > div').boundingBox())!;
  const disc = (await page
    .locator('.stop', { hasText: title })
    .locator('.stop__disc')
    .boundingBox())!;
  expect(Math.abs(feet.x + feet.width / 2 - disc.x - disc.width / 2)).toBeLessThan(6);
  expect(feet.y + feet.height).toBeGreaterThan(disc.y);
  expect(feet.y + feet.height).toBeLessThan(disc.y + disc.height / 2);
}

/** A player who won the first levels, and saw the map since. */
async function withWins(page: Page, count: number): Promise<void> {
  const stars = Object.fromEntries(LEVELS.slice(0, count).map(({ id }, i) => [id, (i % 3) + 1]));
  await page.goto('/');
  await page.evaluate((save) => localStorage.setItem('five-nines', JSON.stringify(save)), {
    stars,
    stop: count + 1,
  });
  await page.goto('/#/campaign');
}

/** A link that starts the level, or a button as long as the level is locked. */
const stopOf = (page: Page, title: string) => page.getByLabel(`: ${title}, `);

test('levels open one after the other, or all at once, from the keyboard', async ({ page }) => {
  await page.goto('/#/campaign');
  const stops = page.locator('.stop:not(.stop--cases)');
  // The last one is the end of the road.
  await expect(stops).toHaveCount(LEVELS.length + 1);
  await expect(page.locator('.stop.is-locked')).toHaveCount(LEVELS.length);
  const stop = stopOf(page, 'Pretty Pictures');
  await stop.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('.campaign__panel');
  await expect(panel).toContainText('Pretty Pictures');
  await expect(panel).toContainText('first');
  await expect(page.getByTestId('play')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(stop).toBeFocused();

  await page.getByRole('button', { name: 'Open every level' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.stop.is-open')).toHaveCount(LEVELS.length - 1);
  await page.locator('.stop.is-next a').focus();
  await expect(panel).toContainText('Hello, World');
  await stop.focus();
  await expect(panel).toContainText('Pretty Pictures');
  await expect(page.getByTestId('play')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Pretty Pictures' }),
  ).toBeVisible();
});

test('the map opens where the player is, and says how each level went', async ({ page }) => {
  await withWins(page, 9);
  const next = LEVELS[9]!;
  const here = stopOf(page, next.title);
  await expect(here).toBeInViewport({ ratio: 1 });
  await expect(here).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('.stop.is-chosen')).toContainText(next.title);
  await expect(page.locator('[aria-current=step]')).toHaveCount(1);
  await expect(page.locator('.founder .scene')).toBeVisible();
  await standsOn(page, next.title);

  const won = stopOf(page, LEVELS[7]!.title);
  await expect(won).toHaveAccessibleName(/2 of 3 stars/);
  await expect(won.locator('.is-earned')).toHaveCount(2);
  await won.hover();
  const panel = page.locator('.campaign__panel');
  await expect(panel).toContainText(LEVELS[7]!.company);
  await expect(panel).toContainText(LEVELS[7]!.concept);
  await expect(page).toHaveURL(/#\/campaign$/);
  // The founder stays where the player is.
  await expect(page.getByTestId('founder')).toHaveAttribute('data-stop', '10');
  await page.getByTestId('back-to-current').click();
  await expect(panel).toContainText(next.title);
});

test('a click on a level of the map starts it, and a locked one says why not', async ({ page }) => {
  await withWins(page, 2);
  const locked = LEVELS[3]!;
  await stopOf(page, locked.title).click();
  await expect(page.locator('.campaign__panel')).toContainText('Finish level 3 first');
  await expect(page).toHaveURL(/#\/campaign$/);
  // The founder stands on the next level, and must not be in the way.
  for (const { id, title } of [LEVELS[2]!, LEVELS[0]!]) {
    await stopOf(page, title).click();
    await expect(page).toHaveURL(new RegExp(`#/level/${id}$`));
    await expect(page.getByRole('dialog').getByRole('heading', { name: title })).toBeVisible();
    await page.goto('/#/campaign');
  }
});

test('the interview cases of an act stand by the road', async ({ page }) => {
  await page.goto('/#/campaign');
  await page.getByRole('button', { name: /Interviews, Act III: First office$/ }).click();
  await page
    .locator('.campaign__panel')
    .getByRole('link', { name: /URL shortener/ })
    .click();
  await expect(page.getByRole('heading', { name: /URL shortener/ })).toBeVisible();
  // Here, it only asks about what this act has covered.
  await expect(page).toHaveURL(/url-shortener\/campaign$/);
});

test('whoever survives every level stands at the end of the road', async ({ page }) => {
  await withWins(page, LEVELS.length);
  await expect(page.locator('.stop.is-done')).toHaveCount(LEVELS.length);
  await expect(page.getByRole('button', { name: 'The end of the road' })).toBeInViewport();
  await standsOn(page, 'The end of the road');
});

test('nobody walks for those who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await withWins(page, 1);
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('five-nines')!) as object;
    localStorage.setItem('five-nines', JSON.stringify({ ...save, stop: 1 }));
  });
  await page.reload();
  await expect(page.locator('.founder .scene')).toBeVisible();
  expect(await page.locator('.founder').evaluate((e) => e.getAnimations().length)).toBe(0);
  await standsOn(page, LEVELS[1]!.title);
});

test('a faraway region is served by a CDN of its own', async ({ page }) => {
  await page.goto('/#/level/pretty-pictures');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await expect(page.getByText('Asia is not connected yet')).toBeVisible();
  // The short way to the servers is a long way for a photo.
  await board.link([1, 4], [6, 4]);
  await board.link([1, 8], [6, 4]);
  await expect(page.getByText('Asia waits too long for files')).toBeVisible();
  await board.place('storage', 5, 2);
  await board.place('cdn', 3, 8);
  await board.link([1, 8], [3, 8]);
  await board.link([3, 8], [5, 2]);
  await board.link([3, 8], [6, 4]);
  await expect(page.getByText('Asia waits too long for files')).toBeHidden();
  await page.keyboard.press('Escape');
  await board.click(1, 8);
  await expect(page.getByRole('heading', { name: 'Users in Asia' })).toBeVisible();
});

test('a server evolves into a group, in place and with its links', async ({ page }) => {
  await page.goto('/#/level/surge-pricing');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.click(8, 4);
  const inspector = page.getByLabel('Selected component');
  await expect(inspector).toContainText('App server');
  await page.getByTestId('evolve').click();
  await expect(inspector).toContainText('Autoscaling group');
  await expect(page.getByTestId('evolve')).toBeHidden();
  // Still wired: the wave starts, and requests are served.
  await board.startWave();
  await expect(inspector.getByText('Served')).toBeVisible();
});

test('a group dropped on a server takes its place, and its links', async ({ page }) => {
  await page.goto('/#/level/surge-pricing');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.place('asg', 8, 4);
  await expect(page.getByLabel('Selected component')).toContainText('Autoscaling group');
  await expect(page.getByText('Every kind of traffic has a path.')).toBeVisible();
  // Any other part finds the square taken.
  await board.place('server', 8, 4);
  await expect(page.getByText('This spot is taken.')).toBeVisible();
});

test('a server gets a twin in one click, and one undo takes it back', async ({ page }) => {
  await page.goto('/#/level/read-heavy');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.click(7, 3);
  await page.getByTestId('twin').click();
  // A server more, for 100 dollars, and everything still has a path.
  await expect(page.getByText('$810')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('$710')).toBeVisible();
});

test('progress can be exported, then imported in another browser', async ({ page, browser }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem('five-nines', JSON.stringify({ stars: { 'hello-world': 3 } })),
  );
  await page.goto('/#/campaign');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const file = await (await download).path();

  const other = await browser.newPage();
  await other.goto('/#/campaign');
  const stars = other.locator('.journey__facts div', { hasText: 'Stars' });
  await expect(stars).toContainText('0 /');
  await other.getByLabel('Progress file').setInputFiles(file);
  await expect(other.getByText('Progress imported.')).toBeVisible();
  await expect(stars).toContainText('3 /');
  await other.close();
});

test('what an upgrade adds shows while its button is pointed at', async ({ page }) => {
  await page.goto('/#/level/surge-pricing');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.click(8, 4);
  const upgrade = page.locator('[data-coach=upgrade]');
  const gain = page.locator('.inspector .gain').first();
  await expect(upgrade).toBeVisible();
  await expect(gain).toBeHidden();
  const before = await upgrade.boundingBox();
  await upgrade.hover();
  await expect(gain).toBeVisible();
  await expect(upgrade).toHaveCSS('border-color', 'rgb(26, 156, 116)');
  expect(await upgrade.boundingBox()).toEqual(before);
  await page.locator('.inspector h2').hover();
  await expect(gain).toBeHidden();
});

test('time can be slowed down and sped up', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const speed = page.getByTestId('speed');
  const shown = (label: string) => expect(speed).toHaveAttribute('aria-valuetext', label);
  await shown('×1');
  for (const label of ['×0.5', '×0.25', '×0.25']) {
    await page.keyboard.press('-');
    await shown(label);
  }
  const { x, y, width, height } = (await speed.boundingBox())!;
  await page.mouse.move(x + 8, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width - 1, y + height / 2, { steps: 5 });
  await page.mouse.up();
  await shown('×4');
  // The gauge keeps the focus, and the keys of the board still work.
  await page.keyboard.press('-');
  await shown('×2');
  // It stays for the next level, and the next visit.
  await page.goto('/#/level/hug-of-death');
  await page.reload();
  await page.getByTestId('begin').click();
  await shown('×2');
  await speed.dblclick();
  await shown('×1');
});

test('a server without its data loses the level, and is told why', async ({ page }) => {
  await page.goto('/#/level/hello-world');
  await page.getByTestId('begin').click();
  const board = new Board(page);
  await board.place('server', 4, 4);
  await board.link([1, 4], [4, 4]);
  await board.place('db', 7, 4);
  await page.getByTestId('speed').fill('2');
  await board.startWave();
  await expect(page.getByText('Next, wave 2 of 3')).toBeVisible({ timeout: 30_000 });
  await board.startWave();
  await expect(page.getByTestId('post-mortem')).toContainText('link to a database', {
    timeout: 30_000,
  });
});

test('a briefing says who does what, and the board says it again', async ({ page }) => {
  await page.goto('/#/level/black-friday');
  // Little to read before playing, and all the rest for those who ask.
  await expect(page.getByTestId('new-parts')).toContainText('Accepts each order at once');
  await expect(page.getByTestId('requests')).toBeHidden();
  await page.getByTestId('learn-more').locator('summary').click();
  await expect(page.getByTestId('cast')).toContainText('Accepts each order at once');
  await expect(page.getByTestId('requests')).toContainText('Place an order');
  await expect(page.getByText('The chain is server, queue, worker, database')).toBeVisible();
  await page.getByTestId('begin').click();
  await page.locator('[data-traffic=write]').click();
  await expect(page.getByTestId('request')).toContainText('Place an order');
});

test('a solution can be read, then watched, and wins no stars', async ({ page }) => {
  await page.goto('/#/level/read-heavy');
  await page.getByTestId('begin').click();
  await page.getByTestId('see-solution').click();
  const solution = page.getByTestId('solution');
  await expect(solution).toContainText('Why ask the database each time?');
  await expect(solution).toContainText('Add ram-1 (cache)');
  await expect(solution.locator('svg[role=img]')).toHaveCount(3);
  await page.getByTestId('watch').click();
  await expect(page.getByTestId('show')).toContainText('Servers ask the cache first');
  await page.getByTestId('speed').fill('2');
  const board = new Board(page);
  for (const next of ['wave 2 of 3', 'wave 3 of 3', '']) {
    await board.startWave();
    if (next) await expect(page.getByText(`Next, ${next}`)).toBeVisible({ timeout: 30_000 });
  }
  await expect(page.getByText('Still standing')).toBeVisible({ timeout: 30_000 });
  const saved = () => page.evaluate(() => localStorage.getItem('five-nines') ?? '');
  expect(await saved()).not.toContain('read-heavy');
  // Back from the solution to the result, then the player's own board.
  await page.getByTestId('see-solution').click();
  await solution.getByText('Back').click();
  await expect(page.getByText('Still standing')).toBeVisible();
  await page.getByText('My turn').last().click();
  await expect(page.getByTestId('show')).toHaveCount(0);
  await expect(page.getByText('Next, wave 1 of 3')).toBeVisible();
});

for (const [screen, width, height] of [
  ['a desktop', 1440, 860],
  ['a small desktop', 1100, 760],
  ['an upright phone', 390, 844],
  ['a phone on its side', 844, 390],
] as const) {
  test(`pointing at the traffic never resizes the card of the wave: ${screen}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/level/black-friday');
    await page.getByTestId('begin').click();
    if (height < 400) await page.getByTestId('wave-pill').click();
    const card = page.locator('.forecast');
    const rows = card.locator('[data-traffic]');
    expect(await rows.count()).toBeGreaterThan(1);
    // On its side, a phone shows the call first: the card must not scroll while it is measured.
    await rows.last().hover();
    await page.mouse.move(0, 0);
    const box = await card.boundingBox();
    for (const row of await rows.all()) {
      await row.hover();
      expect(await card.boundingBox()).toEqual(box);
      await row.click();
      expect(await card.boundingBox()).toEqual(box);
      await row.click();
    }
  });
}
