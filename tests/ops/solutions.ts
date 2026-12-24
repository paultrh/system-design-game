import { LEVELS } from '../../src/core/ops/levels';
import type { Script } from '../../src/core/ops/solution';

export { SOLUTIONS } from '../../src/core/ops/solutions';

/** An empty board cannot even start its wave. On all others, building nothing must not be enough. */
export const NAIVE: Record<string, Script> = Object.fromEntries(
  LEVELS.filter(({ prebuilt }) => prebuilt).map(({ id }) => [id, { waves: [] }]),
);
