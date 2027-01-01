import { COMPONENTS, blockRateOf, serviceTicks, slotsOf, upgradeCost } from './components';
import { spawnRate } from './arrivals';

import { CELLS_PER_TICK, wireLength } from './regions';
import type { OpsSim } from './sim';
import { TRAFFIC, jobsOf } from './traffic';
import { TICKS_PER_SECOND } from './types';
import type { NodeId, Op, OpsNode, TrafficKind } from './types';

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
    const callers = [...board.topology.links.values()]
      .filter(({ to }) => to === node.id)
      .map(({ from }) => board.topology.nodes.get(from)!);
    const known = routes.map((route) => route.filter((step) => service[step] !== undefined));
    // One sale is a row and a total: two jobs for the same store, unless another one takes one of them.
    const mine = known.map((route) =>
      route.filter((step) =>
        // By its id: `node` may be a copy, one size up.
        callers.some((caller) =>
          board.topology.candidates(caller, step).some(({ id }) => id === node.id),
        ),
      ),
    );
    // What comes from a queue counts only for a store that gets nothing else.
    const steps = mine.find((route) => route.length > 0) ?? known.flat().slice(0, 1);
    return steps.length === 0 ? null : steps.reduce((sum, op) => sum + serviceTicks(node, op), 0);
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

/** Beyond this forecast, a part is surely too small. Just full can do, since some of the crowd may wait. */
export const OVERFULL = 1.05;

/**
 * How full the coming wave makes each part, at its peak: 1 is every place taken, all the time. That is
 * Little's law again: arrivals a second, times seconds each. It leaves out accidents, and work that
 * may wait behind a queue. Of the attackers it counts those that the guards let through.
 */
export function expectedLoads(
  sim: Pick<OpsSim, 'topology' | 'regions' | 'sources' | 'wave'>,
  /** Leaves out all the others. */
  only?: TrafficKind,
): Map<NodeId, number> {
  const { wave } = sim;
  const highest = new Map<NodeId, number>();
  if (!wave) return highest;
  const spawns = wave.spawns.filter(({ kind }) => kind === (only ?? kind));
  for (let second = 0; second < wave.duration; second++) {
    const busy = new Map<OpsNode, number>();
    for (const spawn of spawns) {
      const { kind } = spawn;
      const stream = { board: sim, kind, route: TRAFFIC[kind].route, busy };
      const rate = spawnRate(spawn, wave, second);
      if (rate === 0) continue;
      sim.sources.forEach((source, i) =>
        hand(stream, source, 0, rate * (sim.regions[i]?.share ?? 1)),
      );
    }
    for (const [node, seconds] of busy) {
      const load = seconds / slotsOf(atFullSize(node));
      highest.set(node.id, Math.max(highest.get(node.id) ?? 0, load));
    }
  }
  return highest;
}

interface Stream {
  board: Board;
  kind: TrafficKind;
  route: Route;
  /** Seconds of work that each part is given, every second. */
  busy: Map<OpsNode, number>;
}

/** Shares `rate` requests a second between those who can take this step. */
function hand(stream: Stream, from: OpsNode, step: number, rate: number): void {
  const { board, kind, route, busy } = stream;
  const takers = board.topology.candidates(from, route[step]!);
  // A load balancer gives a bigger server more to do. Everybody else takes turns.
  const weightOf = (node: OpsNode) => (from.kind === 'lb' ? slotsOf(atFullSize(node)) : 1);
  const all = takers.reduce((sum, node) => sum + weightOf(node), 0);
  for (const node of takers) {
    const { role, hitRate } = COMPONENTS[node.kind];
    const share = (rate * weightOf(node)) / all;
    const ticks =
      role === 'compute' ? visit(board, node, route, step) : serviceTicks(node, route[step]!);
    if (ticks === null) continue;
    busy.set(node, (busy.get(node) ?? 0) + (share * ticks) / TICKS_PER_SECOND);
    if (role === 'proxy') {
      const passes = (1 - (hitRate?.[route[step]!] ?? 0)) * (1 - blockRateOf(node, kind));
      hand(stream, node, step, share * passes);
    }
    if (role !== 'compute') continue;
    for (let next = step + 1; next < route.length; next++) {
      hand(stream, node, next, share);
      if (board.topology.candidates(node, route[next]!).some(isQueue)) break;
    }
  }
}
