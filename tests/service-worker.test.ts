import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filesToKeep } from '../scripts/service-worker';

const HOME = 'https://somebody.github.io/game/';
const SOURCE = readFileSync('src/service-worker.js', 'utf8');

interface FakeEvent {
  request?: { method: string; url: string; redirect: string };
  waitUntil?: (work: Promise<unknown>) => void;
  respondWith?: (answer: Promise<Response>) => void;
}

describe('the service worker', () => {
  let stores: Map<string, Map<string, string>>;
  let handlers: Record<string, (event: FakeEvent) => void>;
  const network = vi.fn<(url: string | { url: string }) => Promise<Response>>();

  /** What a browser gives to a service worker, as far as ours uses it. */
  beforeEach(() => {
    stores = new Map([
      ['https://somebody.github.io/blog/ 1', new Map([[HOME, 'blog']])],
      [`${HOME} 1`, new Map([[HOME, 'page 1']]).set(`${HOME}assets/a-1.js`, 'code 1')],
      [`${HOME} 2`, new Map([[HOME, 'page 2']]).set(`${HOME}assets/a-2.js`, 'code 2')],
    ]);
    handlers = {};
    network.mockReset();
    runInNewContext(SOURCE, {
      FILES: {},
      VERSION: '2',
      fetch: network,
      setTimeout: (done: () => void) => setTimeout(done, 20),
      caches: {
        keys: () => Promise.resolve([...stores.keys()]),
        delete: (name: string) => Promise.resolve(stores.delete(name)),
        match: (url: string, { cacheName }: { cacheName: string }) => {
          const body = stores.get(cacheName)?.get(url);
          return Promise.resolve(body === undefined ? undefined : new Response(body));
        },
      },
      self: {
        registration: { scope: HOME },
        clients: { claim: () => Promise.resolve() },
        addEventListener: (name: string, run: (event: FakeEvent) => void) => (handlers[name] = run),
      },
    });
  });

  /** What the page gets, or nothing when the browser is left alone. */
  function ask(url: string, method = 'GET'): Promise<Response> | undefined {
    let answer: Promise<Response> | undefined;
    handlers.fetch!({
      request: { method, url, redirect: 'manual' },
      respondWith: (response) => void (answer = response),
    });
    return answer;
  }
  const textOf = async (url: string) => (await ask(url))?.text();

  it('takes the page from the network, and never from the cache of the browser', async () => {
    network.mockResolvedValue(new Response('page 3'));
    expect(await textOf(HOME)).toBe('page 3');
    expect(network).toHaveBeenCalledWith(HOME, { cache: 'no-cache', redirect: 'manual' });
  });

  it('opens the newest page that it kept when the network is gone, broken or slow', async () => {
    network.mockRejectedValueOnce(new TypeError('offline'));
    expect(await textOf(HOME)).toBe('page 2');
    network.mockResolvedValueOnce(new Response('', { status: 503 }));
    expect(await textOf(HOME)).toBe('page 2');
    network.mockReturnValueOnce(new Promise(() => undefined));
    expect(await textOf(HOME)).toBe('page 2');
  });

  it('waits for a slow network when it kept nothing', async () => {
    const slow = new Promise<Response>((resolve) =>
      setTimeout(() => resolve(new Response('slow')), 60),
    );
    network.mockReturnValueOnce(slow);
    expect(await textOf(`${HOME}stages/new.stage.json`)).toBe('slow');
  });

  it('lets the browser follow a redirection, for a game that moves', async () => {
    network.mockResolvedValue({ status: 0, type: 'opaqueredirect' } as Response);
    expect(await ask(HOME)).toMatchObject({ type: 'opaqueredirect' });
  });

  it('gives each page the code of its own version, without the network', async () => {
    expect(await textOf(`${HOME}assets/a-1.js`)).toBe('code 1');
    expect(await textOf(`${HOME}assets/a-2.js`)).toBe('code 2');
    expect(network).not.toHaveBeenCalled();
  });

  it('leaves other addresses alone', () => {
    expect(ask('https://somebody.github.io/blog/')).toBeUndefined();
    expect(ask(HOME, 'POST')).toBeUndefined();
  });

  it('removes its old versions, and nothing of the other sites of the same account', async () => {
    let work: Promise<unknown> | undefined;
    handlers.activate!({ waitUntil: (promise) => void (work = promise) });
    await work;
    expect([...stores.keys()]).toEqual(['https://somebody.github.io/blog/ 1', `${HOME} 2`]);
  });
});

it('keeps what players need, by the address that the page asks for', () => {
  const folder = mkdtempSync(join(tmpdir(), 'build-'));
  const files = ['index.html', 'app.js', 'app.js.map', 'sw.js', 'social-preview.png', 'a b.json'];
  for (const file of files) writeFileSync(join(folder, file), 'hello');
  const kept = filesToKeep(folder);
  expect(Object.keys(kept).sort()).toEqual(['./', 'a%20b.json', 'app.js']);
  expect(kept['./']).toBe('sha256-LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=');
});

describe('the manifest', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as Record<
    string,
    string
  > & { icons: { src: string; sizes: string }[] };

  it('has the colour of the paper', () => {
    const paper = /--paper: (#\w+);/.exec(readFileSync('src/client/styles/tokens.css', 'utf8'))![1];
    expect([manifest.background_color, manifest.theme_color]).toEqual([paper, paper]);
  });

  it('works in any folder', () => {
    expect([manifest.start_url, manifest.scope]).toEqual(['./', './']);
    // An `id` starts from the root of the origin, which other games may share. Without one, it is `start_url`.
    expect(manifest.id).toBeUndefined();
  });

  it('has icons of the sizes that it announces', () => {
    for (const { src, sizes } of manifest.icons) {
      expect(existsSync(`public/${src}`), src).toBe(true);
      if (!src.endsWith('.png')) continue;
      // The width and the height stand at a fixed place in a PNG file.
      const png = readFileSync(`public/${src}`);
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
    }
  });
});
