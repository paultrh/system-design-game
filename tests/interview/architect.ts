import type { Scenario } from '../../src/core/ops/level';
import { OpsSim } from '../../src/core/ops/sim';
import type { Result } from '../../src/core/shared/result';
import type { ComponentKind, OpsNode } from '../../src/core/ops/types';

/** Something done before a wave: a new component, an upgrade of the nth of its kind, or a database made Safe. */
export type Purchase =
  [kind: ComponentKind, x: number, y: number] | ['up', ComponentKind, number] | ['safe', number];
export type Plan = readonly (readonly Purchase[])[];

const FRONT: readonly ComponentKind[] = ['cdn', 'limiter', 'waf', 'lb'];
const HOSTS: readonly ComponentKind[] = ['server', 'asg', 'gateway'];
const CALLS: Partial<Record<ComponentKind, readonly ComponentKind[]>> = {
  server: ['cache', 'db', 'shard', 'replica', 'storage', 'queue', 'feeds', 'index', 'timeseries'],
  asg: ['cache', 'db', 'shard', 'replica', 'storage', 'queue', 'feeds', 'index', 'timeseries'],
  gateway: ['queue'],
  cache: ['db', 'shard', 'replica'],
  shard: ['db'],
  queue: ['worker', 'transcoder'],
  worker: ['db', 'shard', 'replica', 'feeds', 'timeseries'],
  transcoder: ['storage'],
  db: ['index'],
  cdn: ['storage'],
};

/** Draws the links a competent engineer would draw between what is on the board. */
export function wire(sim: OpsSim): void {
  const of = (kinds: readonly ComponentKind[]) =>
    [...sim.nodes].filter((node) => kinds.includes(node.kind));
  const chain = [sim.internet, ...FRONT.flatMap((kind) => of([kind]).slice(0, 1))];
  chain.forEach((node, i) => {
    const next = chain[i + 1];
    for (const link of [...sim.topology.links.values()]) {
      const to = sim.topology.nodes.get(link.to)!;
      const bypasses = next && to.id !== next.id && to.kind !== 'storage';
      if (link.from === node.id && bypasses) sim.unlinkAll([link.id]);
    }
    if (next) sim.link(node.id, next.id);
    else for (const host of of(HOSTS)) sim.link(node.id, host.id);
  });
  const sharded = of(['shard']).length > 0;
  for (const [from, targets] of Object.entries(CALLS)) {
    for (const node of of([from as ComponentKind])) {
      for (const target of of(targets)) {
        if (sharded && target.kind === 'db' && node.kind !== 'shard') continue;
        sim.link(node.id, target.id);
      }
    }
  }
  for (const replica of of(['replica'])) {
    if (sim.topology.primaryOf(replica)) continue;
    const copies = (db: OpsNode) => sim.topology.liveCopies(db).length;
    const [neediest] = of(['db']).sort((a, b) => copies(a) - copies(b));
    if (neediest) sim.link(neediest.id, replica.id);
  }
}

const nth = (sim: OpsSim, kind: ComponentKind, index: number) =>
  [...sim.nodes].filter((node) => node.kind === kind)[index]?.id ?? -1;

export function buy(sim: OpsSim, purchase: Purchase): Result {
  switch (purchase[0]) {
    case 'up':
      return sim.upgrade(nth(sim, purchase[1], purchase[2]));
    case 'safe':
      return sim.setSafe(nth(sim, 'db', purchase[1]), true);
    default:
      return sim.place(purchase[0], purchase[1], purchase[2]);
  }
}

/** Plays a plan. Throws when it buys something the player could not afford. */
export function run(scenario: Scenario, plan: Plan, seed = 1): OpsSim {
  const sim = new OpsSim(scenario, seed);
  scenario.waves.forEach((_, wave) => {
    if (sim.finished) return;
    for (const purchase of plan[wave] ?? []) {
      const result = buy(sim, purchase);
      if (!result.ok) throw new Error(`Wave ${wave + 1}, ${purchase.join(' ')}: ${result.reason}`);
    }
    wire(sim);
    const started = sim.startWave();
    if (!started.ok) throw new Error(started.reason);
    while (sim.phase === 'wave') sim.step();
  });
  return sim;
}
