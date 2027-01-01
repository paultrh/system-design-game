import { SCALING } from './components';
import { zoneOf } from './types';
import type { ComponentKind, NodeId, OpsNode, Point, Zone, Zones } from './types';

/** Two zones are enough for a pair, so it never uses a third one. */
export const pairStartsIn = (y: number, zones?: Zones): Zone =>
  zoneOf(y, zones) === 'A' ? 'A' : 'B';

/** A part fresh out of the box: nothing in it, and nothing wrong with it. */
export const newNode = (
  id: NodeId,
  kind: ComponentKind,
  name: string,
  { x, y }: Point,
  zones?: Zones,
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
  own: false,
  ceiling: 0,
  standsIn: false,
  activeZone: pairStartsIn(y, zones),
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
