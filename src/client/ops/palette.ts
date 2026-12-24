import { COMPONENTS } from '../../core/ops/components';
import type { OpsSim } from '../../core/ops/sim';
import type { ComponentKind } from '../../core/ops/types';

const ALL_PARTS = Object.keys(COMPONENTS) as ComponentKind[];

/** Keyboard shortcut for the nth palette entry. U, M, G and C already have a meaning. */
export const PALETTE_KEYS = '1234567890qwertyiopasdfhjkl';

export function paletteOf(sim: OpsSim): ComponentKind[] {
  const { unlocked, given = [] } = sim.level;
  const standing = new Set([...sim.nodes].map(({ kind }) => kind));
  return ALL_PARTS.filter(
    (kind) => unlocked.includes(kind) && !(given.includes(kind) && standing.has(kind)),
  );
}
