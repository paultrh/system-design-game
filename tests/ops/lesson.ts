import type { Level } from '../../src/core/ops/level';
import { hasSpareServer } from '../../src/core/ops/reward';
import type { OpsSim } from '../../src/core/ops/sim';
import { buildsOf } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import type { ComponentKind } from '../../src/core/ops/types';

const howMany = (parts: Iterable<{ kind: ComponentKind }>, kind: ComponentKind): number =>
  [...parts].filter((part) => part.kind === kind).length;

/** Has this board every part that the level teaches, a twin where our own solution has one, and a spare server? */
export function keepsTheLesson(level: Level, sim: OpsSim): boolean {
  const { parts } = buildsOf(level, SOLUTIONS[level.id]!).at(-1)!;
  const taught = [...level.introduces, ...(level.revisits ?? [])];
  return (
    hasSpareServer(sim) &&
    taught.every((kind) => howMany(sim.nodes, kind) >= Math.min(2, howMany(parts, kind)))
  );
}
