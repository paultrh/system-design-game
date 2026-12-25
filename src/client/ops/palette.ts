import { COMPONENTS } from '../../core/ops/components';
import type { OpsSim } from '../../core/ops/sim';
import type { ComponentKind } from '../../core/ops/types';

const ALL_PARTS = Object.keys(COMPONENTS) as ComponentKind[];

/** Keyboard shortcut for the nth palette entry. U, M, G and C already have a meaning. */
export const PALETTE_KEYS = '1234567890qwertyiopasdfhjkl';

export function paletteOf(sim: OpsSim): ComponentKind[] {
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
