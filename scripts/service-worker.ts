import { createHash } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const SOURCE = new URL('../src/service-worker.js', import.meta.url);
/** Nobody plays with these. */
const LEFT_OUT = ['sw.js', 'social-preview.png', '**/*.map'];

const sha256 = (content: string | Buffer) => createHash('sha256').update(content).digest('base64');

/** Each file that the game needs without a network, by its address, with the hash that browsers check. */
export function filesToKeep(folder: string): Record<string, string> {
  const files = globSync('**/*.*', { cwd: folder, exclude: LEFT_OUT }).sort();
  return Object.fromEntries(
    files.map((file) => [
      file === 'index.html' ? './' : encodeURI(file.replaceAll('\\', '/')),
      `sha256-${sha256(readFileSync(`${folder}/${file}`))}`,
    ]),
  );
}

/** Adds `sw.js` to a finished build. */
export function writeServiceWorker(folder: string): void {
  const files = JSON.stringify(filesToKeep(folder), null, 2);
  const head = `const FILES = ${files};\nconst VERSION = '${sha256(files)}';\n`;
  writeFileSync(`${folder}/sw.js`, head + readFileSync(SOURCE, 'utf8'));
}

export function serviceWorker(): Plugin {
  let folder = '';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved: ({ build }) => void (folder = build.outDir),
    // When every file is in its place, those of `public` too.
    closeBundle: () => writeServiceWorker(folder),
  };
}
