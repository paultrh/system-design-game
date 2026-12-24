import { COMPONENTS } from './components';
import { TICKS_PER_SECOND } from './types';
import type { OpsNode } from './types';

/** Servers are removed below this part of the load that adds them. Too close, and the group would flap. */
const SCALE_DOWN_PART = 0.4;
export const SCALE_UP_TICKS = 2.5 * TICKS_PER_SECOND;
const SCALE_DOWN_TICKS = 7 * TICKS_PER_SECOND;

/** How many servers a group should have after this tick. Counts how long it has been too busy, or too idle. */
export function scaled(node: OpsNode): number {
  const { instances, minimum, scaleAt } = node;
  const max = COMPONENTS[node.kind].instances?.[node.level - 1];
  if (max === undefined) return instances;
  // A group also replaces the servers that it lost.
  if ((node.load > scaleAt || instances < minimum) && instances < max) {
    node.scaleTimer = Math.max(0, node.scaleTimer) + 1;
    if (node.scaleTimer < SCALE_UP_TICKS) return instances;
    // By half of its size, as real groups do: one at a time would never catch up with a rush.
    return Math.min(max, instances + Math.max(1, Math.floor(instances / 2)));
  }
  if (node.load < scaleAt * SCALE_DOWN_PART && instances > minimum) {
    node.scaleTimer = Math.min(0, node.scaleTimer) - 1;
    return -node.scaleTimer >= SCALE_DOWN_TICKS ? instances - 1 : instances;
  }
  node.scaleTimer = 0;
  return instances;
}
