import type { OpsSim } from '../../src/core/ops/sim';

/** A person clicks bugs a few times per second at best. */
const CLICK_INTERVAL = 8;
/** From “the copy waits for you” to the button. */
const REACTION = 24;
const waited = new WeakMap<OpsSim, number>();

/** What a player does while a wave runs: click bugs, and promote a copy that waits. */
export function onCall(sim: OpsSim): void {
  const bug = sim.tick % CLICK_INTERVAL === 0 && sim.bugs.values().next().value;
  if (bug) sim.squash(bug.nodeId);
  const isUp = sim.waitingForYou?.ticks === 0;
  const ticks = isUp ? (waited.get(sim) ?? 0) + 1 : 0;
  waited.set(sim, ticks);
  if (ticks > REACTION) sim.promote();
}
