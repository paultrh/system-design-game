import { COMPONENTS, serviceTicks, slotsOf, upgradeCost } from './components';
import { CELLS_PER_TICK, wireLength } from './regions';
import type { OpsSim } from './sim';
import { TRAFFIC, jobsOf } from './traffic';
import { TICKS_PER_SECOND } from './types';
import type { Op, OpsNode, TrafficKind } from './types';

/**
 * What a part can do, worked out before any traffic. A store only needs time for its own work. A
 * server also keeps its slot while it waits, so its capacity depends on what stands behind it.
 */

type Board = Pick<OpsSim, 'topology' | 'regions'>;
type Route = readonly Op[];

/** The part one size up, or null if it is the biggest. */
export const oneSizeUp = (node: OpsNode): OpsNode | null =>
  upgradeCost(node.kind, node.level) === null ? null : { ...node, level: node.level + 1 };

/** A group with all the servers that it may start. */
export function atFullSize(node: OpsNode): OpsNode {
  const { instances } = COMPONENTS[node.kind];
  return { ...node, instances: instances?.[node.level - 1] ?? node.instances };
}

/** Requests of this kind each second, if it does nothing else. Null if it has no part in them, or no way on. */
export function mostPerSecond(board: Board, node: OpsNode, kind: TrafficKind): number | null {
  const ticks = heldFor(board, node, kind);
  return ticks === null ? null : (slotsOf(node) * TICKS_PER_SECOND) / ticks;
}

/** How long one request keeps a slot, when nothing else is in the way. */
function heldFor(board: Board, node: OpsNode, kind: TrafficKind): number | null {
  const { role, service } = COMPONENTS[node.kind];
  const routes = [TRAFFIC[kind].route, ...jobsOf(kind)];
  if (role !== 'compute') {
    const op = routes.flat().find((step) => service[step] !== undefined);
    return op === undefined ? null : serviceTicks(node, op);
  }
  // A worker that feeds two stores does two jobs for each event.
  const own = routes
    .filter(([entry]) => entry !== undefined && service[entry] !== undefined)
    .map((route) => visit(board, node, route, 0))
    .filter((time) => time !== null);
  return own.length === 0 ? null : own.reduce((sum, time) => sum + time, 0);
}

/** From the arrival of a request at `node` until its answer leaves. Null if it gets stuck. */
function visit(board: Board, node: OpsNode, route: Route, step: number): number | null {
  const { role, hitRate } = COMPONENTS[node.kind];
  const op = route[step]!;
  let ticks = serviceTicks(node, op);
  if (role === 'proxy') {
    const beyond = ask(board, node, route, step);
    return beyond === null ? null : ticks + beyond * (1 - (hitRate?.[op] ?? 0));
  }
  if (role !== 'compute') return ticks;
  for (let next = step + 1; next < route.length; next++) {
    const answer = ask(board, node, route, next);
    if (answer === null) return null;
    ticks += answer;
    // A queue takes the rest of the work, and answers at once.
    if (board.topology.candidates(node, route[next]!).some(isQueue)) break;
  }
  return ticks;
}

const isQueue = ({ kind }: OpsNode): boolean => COMPONENTS[kind].role === 'queue';

/** The way to the next part, its work, and the way back. On average, if there are several. */
function ask(board: Board, from: OpsNode, route: Route, step: number): number | null {
  const times = board.topology.candidates(from, route[step]!).map((to) => {
    const inside = visit(board, to, route, step);
    const oneWay = Math.ceil(wireLength(board.regions, from, to) / CELLS_PER_TICK);
    return inside === null ? null : inside + 2 * oneWay;
  });
  const known = times.filter((time) => time !== null);
  return known.length === 0 ? null : known.reduce((sum, time) => sum + time, 0) / known.length;
}
