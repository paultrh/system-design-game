import { expect, it } from 'vitest';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind } from '../../src/core/ops/types';

const SECONDS = 20;

/** Servers that write sales to a log, with a database and a warehouse behind its workers. */
function shop(options: { stored?: boolean; crash?: boolean } = {}) {
  const { stored = true, crash = false } = options;
  const sim = new OpsSim({
    ...levelById('dashboard')!,
    prebuilt: undefined,
    cash: 100_000,
    errorBudget: 10_000,
    waves: [
      {
        name: 't',
        forecast: '',
        duration: SECONDS,
        spawns: [{ kind: 'sale', rate: 4 }],
        incidents: crash ? [{ at: 5, type: 'crash', target: 'warehouse' }] : [],
        bonus: 0,
      },
    ],
  });
  const place = (kind: ComponentKind, x: number, y: number) => sim.place(kind, x, y).id!;
  const server = place('asg', 4, 4);
  const log = place('log', 7, 4);
  const db = place('db', 12, 2);
  const warehouse = place('warehouse', 12, 6);
  const [keeper, counter] = [place('worker', 9, 2), place('worker', 9, 6)];
  sim.setScaling(server, 3, 0.75);
  sim.link(sim.internet.id, server);
  sim.link(server, log);
  sim.link(log, counter);
  sim.link(counter, warehouse);
  if (stored) {
    sim.link(log, keeper);
    sim.link(keeper, db);
  }
  sim.startWave();
  while (sim.phase === 'wave') sim.step();
  const statsOf = (id: number) => sim.topology.nodes.get(id)!.stats;
  return { sim, stored: statsOf(db).writes, counted: statsOf(warehouse).writes };
}

it('gives every sale to every reader', () => {
  const { sim, stored, counted } = shop();
  expect(stored).toBeGreaterThan(SECONDS * 3);
  expect(stored).toBe(sim.totals.success);
  expect(counted).toBe(stored);
});

it('keeps selling while one reader is down, which then catches up', () => {
  const { sim, stored, counted } = shop({ crash: true });
  expect(sim.totals.failed).toBe(0);
  expect(stored).toBe(sim.totals.success);
  // A sale that was being counted during the crash may be delivered twice, but never skipped.
  expect(counted).toBeGreaterThanOrEqual(stored);
});

it('accepts nothing when a part of the event would be forgotten', () => {
  const { sim } = shop({ stored: false });
  expect(sim.totals.success).toBe(0);
  expect(sim.totals.failures.noroute).toBeGreaterThan(0);
});
