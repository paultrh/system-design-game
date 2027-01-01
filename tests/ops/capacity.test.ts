import { expect, it } from 'vitest';
import { atFullSize, mostPerSecond, oneSizeUp } from '../../src/core/ops/capacity';
import { slotsOf } from '../../src/core/ops/components';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, NodeId, TrafficKind } from '../../src/core/ops/types';

const SHOP: ComponentKind[] = [
  ...['server', 'db', 'cache', 'queue', 'worker', 'keyval', 'gateway'],
  ...['storage', 'transcoder', 'asg', 'replica', 'log', 'warehouse'],
] as ComponentKind[];

/** Parts from left to right, each linked to those that are named after it. */
function build(kind: TrafficKind, rate: number, parts: Record<string, string[]>) {
  const waves = [{ name: '', forecast: '', duration: 90, spawns: [{ kind, rate }], bonus: 0 }];
  const rich = { waves, unlocked: SHOP, cash: 1e6, errorBudget: 1e6 };
  const sim = new OpsSim({ ...levelById('hello-world')!, ...rich }, 2);
  const ids: Record<string, NodeId> = {};
  Object.keys(parts).forEach((name, i) => {
    ids[name] = sim.place(name.replace(/\d/, '') as ComponentKind, 3 + 2 * i, 4).id!;
    sim.upgrade(ids[name]!);
    sim.upgrade(ids[name]!);
  });
  sim.link(sim.internet.id, Object.values(ids)[0]!);
  for (const [from, targets] of Object.entries(parts))
    for (const to of targets) expect(sim.link(ids[from]!, ids[to]!).ok).toBe(true);
  const node = (name: string) => sim.topology.nodes.get(ids[name]!)!;
  return { sim, node };
}

it.each<[string, TrafficKind, part: string, parts: Record<string, string[]>]>([
  ['a page', 'page', 'server', { server: [] }],
  ['a read from a database', 'read', 'server', { server: ['db'], db: [] }],
  ['a read through a cache', 'read', 'server', { server: ['cache'], cache: ['db'], db: [] }],
  ['a write', 'write', 'server', { server: ['db'], db: [] }],
  [
    'a write that is queued',
    'write',
    'server',
    { server: ['queue'], queue: ['worker'], worker: ['db'], db: [] },
  ],
  [
    'the same write, later',
    'write',
    'worker',
    { server: ['queue'], queue: ['worker'], worker: ['db'], db: [] },
  ],
  ['a cart', 'cart', 'server', { server: ['keyval'], keyval: [] }],
  ['an open connection', 'chat', 'gateway', { gateway: ['db'], db: [] }],
  [
    'a video',
    'upload',
    'transcoder',
    { server: ['storage', 'queue'], queue: ['transcoder'], transcoder: ['storage'], storage: [] },
  ],
])('knows for how long %s keeps a slot', (_, kind, part, parts) => {
  const rate = kind === 'upload' ? 1 : 3;
  const { sim, node } = build(kind, rate, parts);
  const most = mostPerSecond(sim, node(part), kind)!;
  const slots = slotsOf(node(part));
  sim.startWave();
  let busy = 0;
  const [from, to] = [500, 1780];
  for (let tick = 0; tick < to; tick++) {
    sim.step();
    if (tick >= from) busy += node(part).busy;
  }
  const measured = busy / (to - from) / rate;
  // A real request also waits for the next tick here and there.
  expect(Math.abs(slots / most / measured - 1)).toBeLessThan(0.12);
});

it('says nothing about work that a part cannot finish', () => {
  const { sim, node } = build('read', 1, { server: [] });
  expect(mostPerSecond(sim, node('server'), 'read')).toBeNull();
  expect(mostPerSecond(sim, node('server'), 'page')).toBe(80);
});

it('counts a group with all its servers, and knows when a part is the biggest', () => {
  const { node } = build('page', 1, { asg: [] });
  expect(atFullSize(node('asg')).instances).toBe(10);
  expect(oneSizeUp(node('asg'))).toBeNull();
});

it('gives a copy of a part the same work as the part, so that sizes can be compared', () => {
  // A sale writes a row and adds to a total, in the same database.
  const sim = new OpsSim(levelById('dashboard')!);
  const db = [...sim.nodes].find(({ kind }) => kind === 'db')!;
  expect(mostPerSecond(sim, { ...db }, 'sale')).toBe(mostPerSecond(sim, db, 'sale'));
});
