import { readFileSync, readdirSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { serviceWorker } from './scripts/service-worker.ts';

/**
 * Allows only our own files, so a script that slips into the page cannot run nor send anything
 * out. Styles are the one exception: templates set bar widths and colours through `style`.
 */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** In the page itself, because hosts such as GitHub Pages cannot send headers. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
      injectTo: 'head-prepend',
    },
  ],
};

interface Package {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

const readPackage = (folder: string) =>
  JSON.parse(readFileSync(`${folder}/package.json`, 'utf8')) as Package;

/** Lit uses it on servers only, so it is in no file of the game. */
const ON_SERVERS = '@lit-labs/ssr-dom-shim';

/** The packages that players download, with the packages that these need. Types are not among them. */
function shipped({ dependencies = {} }: Package, found = new Set<string>()): Set<string> {
  for (const name of Object.keys(dependencies)) {
    if (name.startsWith('@types/') || name === ON_SERVERS || found.has(name)) continue;
    found.add(name);
    shipped(readPackage(`node_modules/${name}`), found);
  }
  return found;
}

/** Our licence and those of others, which all ask to travel with what they cover. */
function licences(): string {
  const others = [...shipped(readPackage('.'))].sort().map((name) => {
    const folder = `node_modules/${name}`;
    const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
    // Better no build than a build that breaks somebody's licence.
    if (!file) throw new Error(`${name} has no licence file. Add its text by hand.`);
    const { version, license } = readPackage(folder);
    return `${name} ${version} (${license})\n\n${readFileSync(`${folder}/${file}`, 'utf8')}`;
  });
  const own = `System Design Game\n\n${readFileSync('LICENSE', 'utf8')}`;
  return [own, ...others].map((text) => text.trim()).join(`\n\n${'='.repeat(80)}\n\n`);
}

const licencesFile: Plugin = {
  name: 'licences-file',
  apply: 'build',
  generateBundle() {
    const files = [...this.getModuleIds()];
    if (files.some((file) => file.includes(ON_SERVERS)))
      throw new Error(`${ON_SERVERS} is in the build, so its licence must be too.`);
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licences() });
  },
};

export default defineConfig({
  // Relative, so that the game also runs in a folder, as on GitHub Pages.
  base: './',
  plugins: [contentSecurityPolicy, licencesFile, serviceWorker()],
  build: { target: 'es2022', sourcemap: true },
  test: {
    // Some tests play whole levels many times, which takes a while on a busy machine.
    testTimeout: 90_000,
    include: ['tests/**/*.test.ts'],
    // The rules of the game. The browser tests play the screens.
    coverage: {
      include: ['src/core/**/*.ts'],
      reporter: ['text'],
      thresholds: { lines: 95, functions: 95, branches: 85 },
    },
  },
});
