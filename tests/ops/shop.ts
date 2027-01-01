import type { Scenario } from '../../src/core/ops/level';
import { offeredParts } from '../../src/core/ops/offer';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeStep } from '../../src/core/ops/solution';
import type { Names, Script, Step } from '../../src/core/ops/solution';

/**
 * Builds a design as a player has to: from the shop, which hides what came with the level for as long as it stands.
 * Stops at the first step that is not possible, and says which one. Money and dates are for `play` to check.
 */
export function buildFromShop(
  level: Scenario,
  script: Script,
): { sim: OpsSim; names: Names; refused: Step | null } {
  const sim = new OpsSim({ ...level, cash: Infinity, arrives: undefined }, 1);
  const names = namesOn(sim, script);
  const isDone = (step: Step) =>
    (step[0] !== 'place' || offeredParts(sim).includes(step[1])) && takeStep(sim, names, step).ok;
  const refused = script.waves.flat().find((step) => !isDone(step)) ?? null;
  return { sim, names, refused };
}
