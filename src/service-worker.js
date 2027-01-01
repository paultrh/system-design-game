/* global FILES, VERSION */
/**
 * Keeps the whole game on the device, so that it can be played without a network.
 *
 * Each version has its own cache, filled at once and never changed: a page finds all the files of its version, or none.
 * `scripts/service-worker.ts` writes FILES and VERSION above this text in each build.
 */
const HOME = self.registration.scope;
/** How long a player on a bad network waits for the newest page, before the saved one opens. */
const PATIENCE_MS = 3000;

/** All the sites of one GitHub account share an origin, and its caches. These are ours, oldest first. */
const ourCaches = async () => (await caches.keys()).filter((name) => name.startsWith(`${HOME} `));

self.addEventListener('install', (event) => event.waitUntil(save()));
self.addEventListener('activate', (event) => event.waitUntil(tidy()));
self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method !== 'GET' || !url.startsWith(HOME)) return;
  // The name of a file in `assets` changes with its content.
  event.respondWith(url.startsWith(`${HOME}assets/`) ? keep(event.request) : renew(event.request));
});

/** All files, or none. During a deployment, a host may still answer with an old file: its hash is then wrong. */
async function save() {
  const files = Object.entries(FILES).map(
    ([file, integrity]) => new Request(file, { cache: 'no-cache', integrity }),
  );
  await (await caches.open(`${HOME} ${VERSION}`)).addAll(files);
}

/** A new version waits here until every page of the old one is closed, so nobody needs the old files any more. */
async function tidy() {
  const old = (await ourCaches()).filter((name) => name !== `${HOME} ${VERSION}`);
  await Promise.all(old.map((name) => caches.delete(name)));
  await self.clients.claim();
}

/** From the newest version that has it. */
async function find(url) {
  for (const cacheName of (await ourCaches()).reverse()) {
    const file = await caches.match(url, { cacheName, ignoreSearch: true, ignoreVary: true });
    if (file) return file;
  }
  return undefined;
}

const keep = async (request) => (await find(request.url)) ?? fetch(request);

/** The network first, so that a new version shows at once. GitHub Pages lets browsers keep files for 10 minutes: ask anyway. */
async function renew({ url, redirect }) {
  const network = fetch(url, { cache: 'no-cache', redirect });
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  const answer = await Promise.race([network, late]).catch(() => undefined);
  // A redirection has the status 0 here, and the browser follows it.
  if (answer && answer.status < 400) return answer;
  return (await find(url)) ?? network;
}
