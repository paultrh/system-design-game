import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { GithubPages } from './github-pages';

test.use({ serviceWorkers: 'allow' });

const host = new GithubPages();
test.beforeEach(() => host.open());
test.afterEach(() => host.close());

/** The first visit, until the whole game is on the device. */
async function visit(page: Page): Promise<void> {
  await page.goto(host.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

async function cutNetwork(context: BrowserContext): Promise<void> {
  host.close();
  await context.setOffline(true);
}

test('after one visit, the whole game plays without a network, in a folder', async ({
  page,
  context,
}) => {
  const complaints: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') complaints.push(message.text());
  });
  await visit(page);
  // The content security policy lets it in.
  expect(complaints).toEqual([]);
  await cutNetwork(context);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'System Design Game' })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.check('16px "Overpass Variable"'))).toBe(true);
  // These come in files of their own.
  for (const [screen, title] of [
    ['library', 'Library'],
    ['builder', 'Stage builder'],
  ] as const) {
    await page.goto(`${host.url}#/${screen}`);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }

  await page.goto(`${host.url}#/level/hello-world`);
  await page.reload();
  await page.getByTestId('begin').click();
  await expect(page.locator('.ops__board canvas')).toBeVisible();

  await page.goto(`${host.url}#/interview/url-shortener`);
  await page.reload();
  await expect(page.locator('interview-screen h1, interview-screen h2').first()).toBeVisible();

  await page.goto(host.url);
  await page.locator('.home__links select').selectOption('fr');
  await expect(page.locator('.mode--campaign strong')).toHaveText('Campagne');
  await page.getByRole('link', { name: 'Licences' }).click();
  await expect(page.locator('body')).toContainText('SIL OPEN FONT LICENSE');
});

test('an update shows at once, and leaves the level that is being played alone', async ({
  page,
  context,
}, info) => {
  await visit(page);
  await page.goto(`${host.url}#/level/hello-world`);
  await page.getByTestId('begin').click();
  const reloads: string[] = [];
  page.on('load', () => reloads.push(page.url()));

  host.deploy(info.outputPath('site'), 'Second version');
  const second = await context.newPage();
  await second.goto(host.url);
  await expect(second).toHaveTitle('Second version');
  await expect(second.getByRole('heading', { name: 'System Design Game' })).toBeVisible();
  // The new version is on the device, and waits.
  const state = () =>
    second.evaluate(
      async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state ?? 'none',
    );
  await expect.poll(state).toBe('installed');

  // The first page still has all the files of its version, even those that the host no longer has.
  await expect(page.locator('.ops__board canvas')).toBeVisible();
  await page.goto(`${host.url}#/library`);
  await expect(page.getByRole('heading', { name: 'Library', level: 1 })).toBeVisible();
  await expect(page).not.toHaveTitle('Second version');
  expect(reloads).toEqual([]);

  // Once both are closed, nothing is left of the old version.
  await page.close();
  await second.close();
  const third = await context.newPage();
  await third.goto(host.url);
  await expect.poll(() => third.evaluate(async () => (await caches.keys()).length)).toBe(1);
  await cutNetwork(context);
  await third.reload();
  await expect(third).toHaveTitle('Second version');
  await third.goto(`${host.url}#/library`);
  await expect(third.getByRole('heading', { name: 'Library', level: 1 })).toBeVisible();
});

test('the game can be installed', async ({ page }) => {
  await page.goto(host.url);
  const session = await page.context().newCDPSession(page);
  const { url, errors } = await session.send('Page.getAppManifest');
  expect([url, errors]).toEqual([`${host.url}manifest.webmanifest`, []]);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  // The browser of the tests has no profile, as in a private window. It has nothing else to say.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([]);

  // The button is there only when the browser offers it.
  const button = page.getByRole('button', { name: 'Install the game' });
  await expect(button).toHaveCount(0);
  await page.evaluate(() => {
    const offer = Object.assign(new Event('beforeinstallprompt'), {
      prompt: () => Promise.resolve((document.title = 'Asked')),
    });
    window.dispatchEvent(offer);
  });
  await button.click();
  await expect(page).toHaveTitle('Asked');
  await expect(button).toHaveCount(0);
});
