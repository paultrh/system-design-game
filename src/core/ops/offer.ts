import { COMPONENTS } from './components';
import type { OpsSim } from './sim';
import type { ComponentKind } from './types';

const ALL_PARTS = Object.keys(COMPONENTS) as ComponentKind[];

/** What the player can add now. Parts that came with the level are left out while they stand. */
export function offeredParts(sim: OpsSim): ComponentKind[] {
  const { given = [] } = sim.level;
  const there = new Set([...sim.nodes].map(({ kind }) => kind));
  // What it became counts as well.
  const standing = new Set(
    ALL_PARTS.filter((kind) => there.has(kind) || there.has(COMPONENTS[kind].evolvesInto!)),
  );
  return ALL_PARTS.filter(
    (kind) => sim.isOnSale(kind) && !(given.includes(kind) && standing.has(kind)),
  );
}
