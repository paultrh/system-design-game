import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { componentDocs } from '../scripts/component-docs';
import { drawDiagram } from '../scripts/diagram';
import { COMPONENTS } from '../src/core/ops/components';
import { LIBRARY } from '../src/core/ops/library';
import { mayCall } from '../src/core/ops/routing';
import { PARTS } from '../src/core/ops/stage';
import type { ComponentKind } from '../src/core/ops/types';

const read = (path: string) => readFileSync(path, 'utf8');
const PAGES = [
  'README.md',
  'CONTRIBUTING.md',
  'AGENTS.md',
  ...readdirSync('docs')
    .filter((name) => name.endsWith('.md'))
    .map((name) => `docs/${name}`),
];

describe('the documentation', () => {
  it.each(Object.entries(COMPONENTS))('describes %s', (kind, { label, tagline }) => {
    const [, section] = read('docs/COMPONENTS.md').split(`## \`${kind}\`: ${label}\n`);
    expect(section, `${kind} is not in docs/COMPONENTS.md: run "npm run docs"`).toBeDefined();
    expect(section!.split('\n## ')[0]).toContain(tagline);
  });

  it('has the components as they are now', () => {
    expect(read('docs/COMPONENTS.md'), 'Run "npm run docs"').toBe(componentDocs());
  });

  it.each(PAGES)('links to files that exist: %s', (page) => {
    const links = [...read(page).matchAll(/\]\((?!https?:|#)([^)#]+)/g)].map(([, link]) => link!);
    expect(links.filter((link) => !existsSync(join(dirname(page), link)))).toEqual([]);
  });

  it.each(PAGES)('names commands that exist: %s', (page) => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    const commands = [...read(page).matchAll(/npm run ([\w:]+)/g)].map(([, name]) => name!);
    expect(commands.filter((name) => !(name in scripts))).toEqual([]);
  });
});

describe('a diagram', () => {
  const diagram = (parts: object, ...wires: string[]) =>
    drawDiagram({ title: 'Test', parts, wires });

  /** From the users to this part, by links that the game allows. */
  const wayTo = (kind: ComponentKind): ComponentKind[] => {
    const ways: ComponentKind[][] = [['internet']];
    for (const way of ways) {
      const last = way.at(-1)!;
      if (last === kind) return way.slice(1);
      ways.push(
        ...PARTS.filter((to) => mayCall(last, to) && !way.includes(to)).map((to) => [...way, to]),
      );
    }
    return ['server', kind];
  };

  it.each(PARTS)('can show %s', (kind) => {
    const way = wayTo(kind);
    const wires = ['www', ...way.filter((name) => name !== 'monitor')];
    const drawn = diagram(
      Object.fromEntries(way.map((name) => [name, name])),
      ...wires.slice(1).map((to, i) => `${wires[i]} > ${to}`),
    );
    expect(drawn).toMatchObject({
      notes: [],
      svg: expect.stringContaining(`>${COMPONENTS[kind].label}<`),
    });
  });

  it('is what the guide shows', () => {
    const [, example] = /```json\n([\s\S]*?)```/.exec(read('AGENTS.md'))!;
    expect(drawDiagram(JSON.parse(example!))).toMatchObject({ notes: [] });
    expect(drawDiagram(JSON.parse(read('docs/diagrams/url-shortener.json')))).toEqual({
      svg: read('docs/diagrams/url-shortener.svg'),
      notes: [],
    });
  });

  it.each(LIBRARY.flatMap(({ systems }) => systems))(
    'can show the architecture of $company, with no box over another',
    ({ company, parts, wires }) => {
      const kinds = Object.fromEntries(Object.entries(parts).map(([name, [kind]]) => [name, kind]));
      const drawn = drawDiagram({ title: company, parts: kinds, wires });
      if ('problems' in drawn) throw new Error(drawn.problems.join('\n'));
      const boxes = [...drawn.svg.matchAll(/<g transform="translate\((\d+) (\d+)\)/g)].map(
        ([, x, y]) => ({ x: Number(x), y: Number(y) }),
      );
      expect(boxes.length).toBeGreaterThanOrEqual(Object.keys(parts).length);
      const clashes = boxes.filter((a, i) =>
        boxes.some((b, j) => j > i && a.x === b.x && Math.abs(a.y - b.y) < 70),
      );
      expect(clashes).toEqual([]);
    },
  );

  it('refuses what is wrong in any system, and says why', () => {
    expect(diagram({ data: 'db' }, 'www > data')).toEqual({
      problems: ['www > data: Never expose a data store to the internet. Put a server in front.'],
    });
    expect(diagram({ web: 'server', data: 'db' }, 'www > web', 'data > web')).toMatchObject({
      problems: [expect.stringContaining('Draw it the other way')],
    });
    expect(diagram({ web: 'server' }, 'www > web', 'web > mongo')).toEqual({
      problems: ['mongo: no part has this name.'],
    });
    expect(diagram({ web: 'kubernetes' }, 'www > web')).toHaveProperty('problems');
  });

  it('refuses a loop', () => {
    const parts = { a: 'limiter', b: 'waf', web: 'server' };
    expect(diagram(parts, 'www > a', 'a > b', 'b > a web')).toMatchObject({
      problems: [expect.stringContaining('a > b > a: a loop')],
    });
  });

  it('draws a link that real systems have and the game does not, with a note', () => {
    const parts = { web: 'server', jobs: 'queue', job: 'worker', counts: 'keyval' };
    expect(diagram(parts, 'www > web', 'web > jobs', 'jobs > job', 'job > counts')).toMatchObject({
      notes: [expect.stringContaining('job > counts')],
    });
  });

  it('does not let a label write into the picture', () => {
    const drawn = diagram({ web: ['server', '<script>"&'] }, 'www > web');
    expect(drawn).toHaveProperty('svg', expect.not.stringContaining('<script'));
  });
});
