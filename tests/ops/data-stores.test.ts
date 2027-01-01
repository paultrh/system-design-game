import { describe, expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { COMPONENTS } from '../../src/core/ops/components';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { Script, Step } from '../../src/core/ops/solution';
import type { ComponentKind, NodeId, TrafficKind } from '../../src/core/ops/types';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';

const STORES: ComponentKind[] = [
  'db',
  'replica',
  'cache',
  'keyval',
  'document',
  'graph',
  'timeseries',
];

/** One server, with these stores behind it. `'db > graph'` links two of them. */
function serve(traffic: [TrafficKind, number][], stores: ComponentKind[], ...links: string[]) {
  const spawns = traffic.map(([kind, rate]) => ({ kind, rate }));
  const waves = [{ name: '', forecast: '', duration: 40, spawns, bonus: 0 }];
  const free = { waves, unlocked: ['server', ...STORES] as ComponentKind[], cash: 1e6 };
  const sim = new OpsSim({ ...levelById('hello-world')!, ...free, errorBudget: 1e6 }, 1);
  const server = sim.place('server', 4, 4).id!;
  sim.link(sim.internet.id, server);
  const ids = new Map<string, NodeId>();
  stores.forEach((kind, i) => {
    ids.set(kind, sim.place(kind, 8, 1 + 2 * i).id!);
    if (!links.some((link) => link.endsWith(`> ${kind}`) && kind === 'cache'))
      sim.link(server, ids.get(kind)!);
  });
  for (const link of links) {
    const [from, to] = link.split(' > ');
    expect(sim.link(ids.get(from!)!, ids.get(to!)!).ok, link).toBe(true);
  }
  const served = (kind: ComponentKind) => sim.topology.nodes.get(ids.get(kind)!)!.stats.served;
  return { sim, served };
}

function finish(sim: OpsSim): OpsSim {
  expect(sim.startWave().ok).toBe(true);
  while (sim.phase === 'wave') sim.step();
  return sim;
}

describe('a small SQL database', () => {
  it.each<TrafficKind>(['product', 'listing', 'suggest', 'metric', 'trend', 'session'])(
    'can answer a little of anything: %s',
    (kind) => {
      const { sim } = serve([[kind, 0.6]], ['db']);
      expect(finish(sim).totals.failed).toBe(0);
    },
  );
});

describe('the store made for the job', () => {
  it.each<[TrafficKind, ComponentKind, string[]]>([
    ['product', 'document', []],
    ['listing', 'document', []],
    ['suggest', 'graph', ['db > graph']],
    ['metric', 'timeseries', []],
    ['trend', 'timeseries', []],
    ['session', 'keyval', []],
  ])('takes every %s when servers know both', (kind, store, links) => {
    const { sim, served } = serve([[kind, 3]], ['db', store], ...links);
    finish(sim);
    expect(sim.totals.failed).toBe(0);
    expect(served(store)).toBeGreaterThan(50);
    expect(served('db')).toBe(0);
  });
});

it('a graph knows nothing until a database tells it about friendships', () => {
  const { sim } = serve([['suggest', 1]], ['graph']);
  expect(finish(sim).totals.failures.noroute).toBeGreaterThan(10);
});

it('a key-value store swallows measurements, but nobody can draw them', () => {
  const traffic: [TrafficKind, number][] = [
    ['metric', 5],
    ['trend', 1],
  ];
  const { sim } = serve(traffic, ['db', 'keyval']);
  // Before the wave already: the measurements are no longer where charts are read.
  expect(
    advise(sim)
      .map(({ advice }) => advice)
      .join(),
  ).toContain('finds one key at a time');
  finish(sim);
  expect(sim.phase).toBe('lost');
  expect(sim.totals.failures.noroute).toBeGreaterThan(20);

  const repaired = serve(traffic, ['db', 'keyval', 'timeseries']);
  expect(finish(repaired.sim).phase).toBe('won');
});

it('a cache is of no help with suggestions', () => {
  const { sim, served } = serve([['suggest', 1]], ['db', 'cache'], 'cache > db');
  finish(sim);
  expect(served('db')).toBeGreaterThan(25);
});

it('nothing is written to the old database while the new store is down', () => {
  const { sim, served } = serve([['metric', 5]], ['db', 'timeseries']);
  sim.startWave();
  const store = [...sim.nodes].find(({ kind }) => kind === 'timeseries')!;
  store.downTicks = 100;
  for (let tick = 0; tick < 90; tick++) sim.step();
  expect(served('db')).toBe(0);
  expect(sim.totals.failures.down).toBeGreaterThan(5);
});

it.each<[TrafficKind, string]>([
  ['product', 'document store'],
  ['suggest', 'graph database'],
  ['metric', 'time-series database'],
  ['trend', 'time-series database'],
  ['session', 'key-value store'],
])('the advisor says what a database is too slow for: %s', (kind, remedy) => {
  const { sim } = serve([[kind, 18]], ['db']);
  // A big server, so that the database is what fills up.
  const server = [...sim.nodes].find((node) => node.kind === 'server')!;
  for (let i = 0; i < 2; i++) sim.upgrade(server.id);
  sim.startWave();
  const said: string[] = [];
  while (sim.phase === 'wave' && sim.waveTick < 400) {
    sim.step();
    if (sim.waveTick % 20 === 0) said.push(...advise(sim).map(({ advice }) => advice));
  }
  expect(said.join()).toContain(remedy);
});

describe('one drawer each?', () => {
  const level = levelById('one-drawer-each')!;
  const solution = SOLUTIONS[level.id]!;
  const without = (name: string): Script => ({
    ...solution,
    waves: solution.waves.map((wave) =>
      wave.filter((step) => !(step.slice(1) as unknown[]).includes(name)),
    ),
  });
  const plus = (wave: number, ...steps: Step[]): Script => ({
    ...solution,
    waves: solution.waves.map((all, i) => (i === wave ? [...all, ...steps] : all)),
  });
  const rich = { ...level, cash: Infinity };

  it.each(['ts', 'kv', 'g'])(
    'cannot be mastered without the %s, even with a big database',
    (name) => {
      for (const seed of [1, 2, 3]) {
        const script = without(name);
        const bigger = {
          ...script,
          waves: script.waves.map((wave, i): Step[] =>
            i === 1 || i === 2 ? [...wave, ['upgrade', 'd']] : [...wave],
          ),
        };
        expect(play(rich, script, { seed }).sim.phase).toBe('lost');
        expect(play(rich, bigger, { seed }).sim.stars().count).toBeLessThan(3);
      }
    },
  );

  it('takes the third star from those who buy a store for the shoes', () => {
    const shop: Step[] = [
      ['place', 'document', 14, 4, 'doc'],
      ['link', 'a', 'doc'],
    ];
    const { sim } = play(rich, plus(3, ...shop));
    expect(sim.stars()).toMatchObject({ healthy: true, challenge: false });
    expect(play(rich, solution).sim.stars().count).toBe(3);
    // Whatever the discount: the document store is what breaks the limit.
    expect(level.challenge).toMatchObject({ type: 'maxCost' });
    const { value } = level.challenge as { value: number };
    expect(sim.totals.peakCost - COMPONENTS.document.price).toBeLessThanOrEqual(value);
  });
});
