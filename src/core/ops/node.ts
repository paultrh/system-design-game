import { SCALING } from './components';
import { zoneOf } from './types';
import type { ComponentKind, NodeId, OpsNode, Point } from './types';

/** A part fresh out of the box: nothing in it, and nothing wrong with it. */
export const newNode = (
  id: NodeId,
  kind: ComponentKind,
  name: string,
  { x, y }: Point,
): OpsNode => ({
  id,
  kind,
  name,
  x,
  y,
  level: 1,
  busy: 0,
  waiting: [],
  inbound: 0,
  downTicks: 0,
  strain: 0,
  instances: 1,
  scaleTimer: 0,
  minimum: 1,
  scaleAt: SCALING.usual,
  warmth: 0,
  slow: 0,
  jobs: [],
  ceiling: 0,
  standsIn: false,
  activeZone: zoneOf(y),
  safe: false,
  unsent: [],
  roundRobin: 0,
  load: 0,
  stats: { served: 0, dropped: 0, saturatedTicks: 0, hits: 0, misses: 0, reads: 0, writes: 0 },
});

/** Hours pass between two waves: queues are empty, groups shrink back, and copies have caught up. */
export function rest(node: OpsNode): void {
  Object.assign(node, {
    busy: 0,
    inbound: 0,
    waiting: [],
    jobs: [],
    unsent: [],
    standsIn: false,
    strain: 0,
    load: 0,
    slow: 0,
    instances: node.minimum,
    scaleTimer: 0,
    downTicks: 0,
  } satisfies Partial<OpsNode>);
}
