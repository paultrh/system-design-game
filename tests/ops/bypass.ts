import type { Level } from '../../src/core/ops/level';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, NodeId } from '../../src/core/ops/types';
import { namesOn, takeSteps } from '../../src/core/ops/solution';
import { onCall } from './on-call';
import { NAIVE } from './solutions';
import { Rng } from '../../src/core/shared/rng';

const COMPUTE: readonly ComponentKind[] = ['server', 'asg'];
const DATA: readonly ComponentKind[] = ['db', 'cache', 'replica', 'storage'];
const PURCHASES: readonly ComponentKind[] = ['server', 'asg', 'db', 'cache', 'replica'];

/**
 * Plays with random but well-wired purchases, never using what the level
 * introduces or revisits. If such players do well, the level does not teach its lesson.
 */
export function playWithoutTheLesson(level: Level, seed: number): OpsSim {
  const rng = new Rng(seed * 7919);
  const sim = new OpsSim(level, 1);
  const plain = NAIVE[level.id];
  if (plain) takeSteps(sim, namesOn(sim, plain), plain, 0);
  const of = (kinds: readonly ComponentKind[]) =>
    [...sim.nodes].filter((n) => kinds.includes(n.kind));
  const link = (from: { id: NodeId }[], to: { id: NodeId }[]) => {
    for (const a of from) for (const b of to) sim.link(a.id, b.id);
  };
  const shop = PURCHASES.filter(
    (kind) =>
      level.unlocked.includes(kind) &&
      !level.introduces.includes(kind) &&
      !level.revisits?.includes(kind),
  );

  const buy = (kind: ComponentKind) => {
    const placed = sim.place(kind, 2 + rng.int(15), rng.int(10));
    if (placed.id === undefined) return;
    const node = [{ id: placed.id }];
    if (COMPUTE.includes(kind)) {
      link(of(['lb']), node);
      link(node, of([...DATA, 'shard']));
      return;
    }
    link(of(COMPUTE), node);
    if (kind === 'db') link(of(['cache', 'shard']), node);
    if (kind === 'cache') link(node, of(['db', 'shard']));
    if (kind === 'replica') {
      link(of(['db']), node);
      link(of(['cache']), node);
    }
  };

  while (!sim.finished) {
    for (let i = 2 + rng.int(12); i > 0; i--) {
      // Upgrades matter as much as purchases for a player who only adds power.
      if (rng.int(2) === 0) sim.upgrade([...sim.nodes][rng.int(sim.topology.nodes.size)]!.id);
      else buy(shop[rng.int(shop.length)]!);
    }
    if (!sim.startWave().ok) break;
    while (sim.phase === 'wave') {
      sim.step();
      onCall(sim);
    }
  }
  return sim;
}
