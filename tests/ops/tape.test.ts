import { expect, it } from 'vitest';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { arrowsOf, isTape } from '../../src/core/ops/tape';
import type { ComponentKind, NodeId } from '../../src/core/ops/types';

const AT = { x: 9, y: 4 };

/** A load balancer, two servers that both call a database, and a cache with no wires. */
function board() {
  const sim = new OpsSim({
    ...LEVELS[0]!,
    cash: 1e5,
    prebuilt: undefined,
    unlocked: ['server', 'asg', 'lb', 'cache', 'db', 'replica', 'waf'],
  });
  const put = (kind: ComponentKind, x: number, y: number): NodeId => sim.place(kind, x, y).id!;
  const lb = put('lb', 3, 4);
  const servers = [put('server', 6, 3), put('server', 6, 5)] as const;
  const cache = put('cache', 12, 2);
  const db = put('db', 12, 4);
  for (const server of servers) sim.link(server, db);
  const linkIds = (from: readonly NodeId[], to: readonly NodeId[]) =>
    [...sim.topology.links.values()]
      .filter((link) => from.includes(link.from) && to.includes(link.to))
      .map(({ id }) => id);
  return { sim, put, lb, servers, cache, db, linkIds };
}

const arrows = (sim: OpsSim) =>
  arrowsOf(sim.topology, sim.tapes.values()).map(
    ({ from, to, links }) =>
      `${isTape(from) ? 'tape' : from.name} > ${isTape(to) ? 'tape' : to.name} x${links.length}`,
  );

it('bundles arrows, and one more arrow then serves them all', () => {
  const { sim, servers, cache, db, linkIds } = board();
  const { cash, cost } = sim;
  const { id, added } = sim.tapes.bundle(linkIds(servers, [db]), AT);
  expect(added).toBe(0);
  expect(sim.tapes.join(id!, cache).ok).toBe(true);
  for (const server of servers) expect(sim.topology.hasLink(server, cache)).toBe(true);
  expect(arrows(sim)).toEqual([
    'app-1 > tape x2',
    'tape > sql-1 x2',
    'app-2 > tape x2',
    'tape > ram-1 x2',
  ]);
  expect([sim.cash, sim.cost]).toEqual([cash, cost]);
});

it('takes a new part on whichever side makes sense', () => {
  const { sim, put, servers, db, linkIds } = board();
  const { id } = sim.tapes.bundle(linkIds(servers, [db]), AT);
  const third = put('server', 6, 7);
  expect(sim.tapes.sideOf(id!, third)).toBe('from');
  expect(sim.tapes.join(id!, third).ok).toBe(true);
  expect(sim.topology.hasLink(third, db)).toBe(true);
  expect(sim.tapes.join(id!, third).ok).toBe(false);
});

it('adds the links that were missing, or says why it cannot and changes nothing', () => {
  const { sim, lb, servers, cache, db, linkIds } = board();
  sim.link(servers[0], cache);
  const { added } = sim.tapes.bundle(linkIds(servers, [db, cache]), AT);
  expect(added).toBe(1);
  expect(sim.topology.hasLink(servers[1], cache)).toBe(true);

  // One way in, and one part that sends to one place only.
  sim.link(sim.internet.id, lb);
  const waf = sim.place('waf', 1, 1).id!;
  sim.link(waf, servers[0]);
  sim.link(lb, servers[1]);
  const before = arrows(sim);
  const refused = sim.tapes.bundle(linkIds([lb, waf], servers), { x: 4, y: 3 });
  expect(!refused.ok && refused.reason).toContain('load balancer');
  expect(arrows(sim)).toEqual(before);
});

it('refuses arrows that follow one another', () => {
  const { sim, lb, servers, db, linkIds } = board();
  sim.link(lb, servers[0]);
  const result = sim.tapes.bundle(linkIds([lb, servers[0]], [servers[0], db]), AT);
  expect(!result.ok && result.reason).toContain('side by side');
  expect(sim.tapes.bundle([], AT).ok).toBe(false);
});

it('loses an arrow without coming apart, and goes with its last one', () => {
  const { sim, servers, cache, db, linkIds } = board();
  const { id } = sim.tapes.bundle(linkIds(servers, [db]), AT);
  sim.tapes.join(id!, cache);
  sim.unlinkAll(linkIds(servers, [cache]));
  expect(sim.tapes.get(id!)).toMatchObject({ from: servers, to: [db] });
  sim.sell(servers[0]);
  expect(sim.tapes.get(id!)).toMatchObject({ from: [servers[1]] });
  sim.sell(db);
  expect(sim.tapes.size).toBe(0);
});

it('leaves the links behind when it is removed, and joins older tape when it crosses it', () => {
  const { sim, servers, cache, db, linkIds } = board();
  sim.tapes.bundle(linkIds([servers[0]], [db]), AT);
  sim.tapes.bundle(linkIds(servers, [db]), AT);
  expect(sim.tapes.size).toBe(1);
  const [tape] = sim.tapes.values();
  sim.tapes.join(tape!.id, cache);
  sim.tapes.remove(tape!.id);
  expect(sim.topology.links.size).toBe(4);
});

it('sits on a free square of the grid', () => {
  const { sim, put, servers, db, linkIds } = board();
  const { id } = sim.tapes.bundle(linkIds(servers, [db]), { x: 12.1, y: 4 });
  const tape = sim.tapes.get(id!)!;
  // The database is there.
  expect(tape).toMatchObject({ x: 13, y: 4 });
  expect(sim.tapes.move(id!, 6, 3).ok).toBe(false);
  expect(sim.tapes.move(id!, 9.2, 4.6).ok).toBe(true);
  expect(tape).toMatchObject({ x: 9, y: 5 });
  put('cache', 9, 5);
  expect([tape.x, tape.y].every(Number.isInteger)).toBe(true);
  expect(sim.nodeAt(tape.x, tape.y)).toBeUndefined();
});
