import { cpSync, globSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, extname, join } from 'node:path';
import { writeServiceWorker } from '../../scripts/service-worker';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** Serves the build as GitHub Pages does: in a folder, with 10 minutes of cache on everything, and no other header. */
export class GithubPages {
  private folder = 'dist';
  private server: Server | undefined;
  url = '';

  async open(): Promise<void> {
    this.server = createServer(({ url = '' }, response) => {
      const path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
      const name = path.replace(/^\/some-repository\/$/, '$&index.html');
      const [file] = globSync(name.replace('/some-repository/', ''), { cwd: this.folder });
      if (!name.startsWith('/some-repository/') || !file) {
        response.writeHead(404, { 'Cache-Control': 'max-age=600' }).end('Not found');
        return;
      }
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'max-age=600',
      });
      response.end(readFileSync(join(this.folder, file)));
    });
    await new Promise<void>((done) => this.server!.listen(0, done));
    const { port } = this.server.address() as AddressInfo;
    this.url = `http://localhost:${port}/some-repository/`;
  }

  close(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }

  /** Publishes a version in which every file of code has a new name, and the old names are gone. */
  deploy(folder: string, title: string): void {
    cpSync('dist', folder, { recursive: true });
    const assets = globSync('assets/*.{js,css}', { cwd: folder }).map((file) => basename(file));
    for (const file of ['index.html', ...assets.map((name) => `assets/${name}`)]) {
      let text = readFileSync(join(folder, file), 'utf8');
      for (const name of assets) text = text.replaceAll(name, `new-${name}`);
      writeFileSync(
        join(folder, file),
        text.replace(/<title>.*<\/title>/, `<title>${title}</title>`),
      );
    }
    for (const name of assets)
      renameSync(join(folder, 'assets', name), join(folder, 'assets', `new-${name}`));
    writeServiceWorker(folder);
    this.folder = folder;
  }
}
