import { atDifficulty } from '../../src/core/ops/difficulty';
import { LEVELS } from '../../src/core/ops/levels';
import { budgetToKeep } from '../../src/core/ops/outcome';
import { SECOND_CHANCE } from '../../src/core/ops/sim';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';
import { describe, expect, it } from 'vitest';
import type { OpsSim } from '../../src/core/ops/sim';
import { TICKS_PER_SECOND } from '../../src/core/ops/types';
import type { NodeId } from '../../src/core/ops/types';
import { chain, node, run, sandbox } from './sandbox';

const seconds = (n: number) => n * TICKS_PER_SECOND;

function stepUntil(sim: OpsSim, tick: number): void {
  while (sim.phase === 'wave' && sim.waveTick < tick) sim.step();
}

describe('after a crash', () => {
  const crash = (target: 'db' | 'cache', at = 10) =>
    ({ incidents: [{ at, type: 'crash', target }], spawns: [{ kind: 'read', rate: 6 }] }) as const;

  const downtime = (monitorAt: number | null) => {
    const sim = sandbox(crash('db'));
    const [, db] = chain(sim, 'server', 'db');
    if (monitorAt !== null) sim.place('monitor', monitorAt, 5);
    let ticks = 0;
    run(sim, () => (ticks += +(node(sim, db).downTicks > 0)));
    return ticks / TICKS_PER_SECOND;
  };

  it('monitoring in range shortens the repair by more than half', () => {
    expect(downtime(null)).toBeCloseTo(8, 0);
    expect(downtime(5)).toBeCloseTo(3, 0);
    expect(downtime(17)).toBeCloseTo(8, 0);
  });

  it('a cache comes back empty', () => {
    const sim = sandbox(crash('cache'));
    const [, cache] = chain(sim, 'server', 'cache', 'db');
    sim.startWave();
    stepUntil(sim, seconds(9));
    const before = node(sim, cache).warmth;
    expect(before).toBeGreaterThan(0.5);
    while (node(sim, cache).downTicks === 0) sim.step();
    while (node(sim, cache).downTicks > 0) sim.step();
    expect(node(sim, cache).warmth).toBe(0);
  });
});

describe('copies between two waves', () => {
  it('have caught up, so an early crash loses nothing', () => {
    const wave = { name: 'w', forecast: '', duration: 10, bonus: 0 };
    const spawns = [{ kind: 'write', rate: 4 }] as const;
    const sim = sandbox(
      {},
      {
        copiesLag: true,
        waves: [
          { ...wave, spawns },
          { ...wave, spawns, incidents: [{ at: 0.05, type: 'crash', target: 'db' }] },
        ],
      },
    );
    const [, db, replica] = chain(sim, 'server', 'db', 'replica');
    expect(sim.topology.liveCopies(node(sim, db)).map(({ id }) => id)).toEqual([replica]);
    let unsent = 0;
    run(sim, () => (unsent = Math.max(unsent, node(sim, db).unsent.length)));
    expect(unsent).toBeGreaterThan(0);
    run(sim);
    expect(sim.totals.crashes + sim.totals.failures.down).toBeGreaterThan(0);
    expect(sim.totals.failures.lost).toBe(0);
  });
});

describe('queues', () => {
  /** A provider hangs, so workers take nothing. */
  const stalled = (duration: number) =>
    [{ at: 0.05, type: 'stall', who: 'The bank', duration }] as const;

  it('give up on jobs that have waited too long', () => {
    const sim = sandbox({
      duration: 90,
      spawns: [{ kind: 'write', rate: 2, from: 3, to: 6 }],
      incidents: stalled(85),
    });
    const [, queue] = chain(sim, 'server', 'queue', 'worker', 'db');
    sim.startWave();
    stepUntil(sim, seconds(60));
    const waiting = node(sim, queue).jobs.length;
    expect(waiting).toBeGreaterThan(0);
    expect(sim.totals.failed).toBe(0);
    stepUntil(sim, seconds(75));
    expect(node(sim, queue).jobs).toHaveLength(0);
    expect(sim.totals.failures.timeout).toBe(waiting);
  });

  it.each([
    [1900, 0],
    [2000, 1],
  ])(
    'count a sale once, although two readers want it: %i copies, %i refused',
    (copies, refused) => {
      const sim = sandbox({ spawns: [{ kind: 'sale', rate: 1 }], incidents: stalled(20) });
      const [, log] = chain(sim, 'server', 'log', 'worker', 'db');
      sim.startWave();
      while (node(sim, log).jobs.length === 0) sim.step();
      const [job] = node(sim, log).jobs;
      expect(node(sim, log).jobs).toHaveLength(2);
      node(sim, log).jobs = Array.from({ length: copies }, () => ({ ...job! }));
      const { served } = node(sim, log).stats;
      while (node(sim, log).stats.served === served) sim.step();
      expect(sim.totals.failures.overload).toBe(refused);
    },
  );
});

it('forgets who was about to press refresh, when a lost wave is played again', () => {
  const sim = sandbox(
    { spawns: [{ kind: 'read', rate: 60 }] },
    { retries: 3, errorBudget: 40, cash: 1000 },
  );
  chain(sim, 'server', 'db');
  run(sim);
  expect(sim.phase).toBe('lost');
  expect(sim.impatient).toBeGreaterThan(0);
  expect(sim.rewind().ok).toBe(true);
  expect(sim.impatient).toBe(0);
});

it.each([
  ['70% of the error budget', false, 70],
  ['half of it when there is a monkey', true, 50],
])('gives the second star for %s, not less', (_, monkey, kept) => {
  const sim = sandbox({ spawns: [{ kind: 'page', rate: 1 }] }, { errorBudget: 100, monkey });
  chain(sim, 'server');
  run(sim);
  expect(sim.phase).toBe('won');
  sim.errorBudget = kept;
  expect(sim.stars().healthy).toBe(true);
  sim.errorBudget = kept - 1;
  expect(sim.stars().healthy).toBe(false);
});

it('loses the requests of a part that is sold under traffic', () => {
  const sim = sandbox({ spawns: [{ kind: 'read', rate: 10 }] });
  const [server, db] = chain(sim, 'server', 'db') as [NodeId, NodeId];
  sim.startWave();
  while (node(sim, server).busy < 3) sim.step();
  const { failed } = sim.totals;
  expect(sim.sell(server).ok).toBe(true);
  expect(sim.totals.failures.crash).toBeGreaterThanOrEqual(3);
  expect(sim.totals.failed - failed).toBe(sim.totals.failures.crash);
  const stuck = [...sim.requests.values()].filter(({ stack }) => stack.includes(server));
  expect(stuck).toEqual([]);
  expect(node(sim, db).busy).toBeLessThanOrEqual(1);
});

/** Or the button would offer a fight that is lost already. */
it.each(LEVELS.map((level) => [level.id, level] as const))(
  'any wave of %s can be won on the second try, by whoever has our answer',
  (id, level) => {
    const { reports } = play(atDifficulty(level, 'normal'), SOLUTIONS[id]!);
    reports.forEach(({ budgetLeft }, wave) => {
      const spent = (reports[wave - 1]?.budgetLeft ?? 100) - budgetLeft;
      expect(spent).toBeLessThan(SECOND_CHANCE * 100);
    });
  },
);

it('gives some of the error budget back for a second try, but never enough for a star', () => {
  const sim = sandbox({ spawns: [{ kind: 'read', rate: 60 }] }, { errorBudget: 40, cash: 1000 });
  chain(sim, 'server', 'db');
  sim.errorBudget = 2;
  run(sim);
  expect(sim.phase).toBe('lost');
  sim.rewind();
  expect(sim.errorBudget).toBe(40 * SECOND_CHANCE);
  expect(SECOND_CHANCE).toBeLessThan(budgetToKeep({ monkey: true }));
});
