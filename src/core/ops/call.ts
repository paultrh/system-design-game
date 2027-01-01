import { localised } from '../shared/i18n';
import { peakRate } from './arrivals';
import { atFullSize, expectedLoads, mostPerSecond } from './capacity';
import { COMPONENTS, blockRateOf, slotsOf } from './components';
import type { OpsSim } from './sim';
import { TRAFFIC } from './traffic';
import type { NodeId, Op, OpsNode, TrafficKind } from './types';

/**
 * Once the game no longer says how full each part will be, the player may: one part, one guess before each wave.
 * Traffic divided by capacity, in your head, is what a design interview asks for all the time.
 */
export interface Call {
  nodeId: NodeId;
  /** A position in `BANDS`. */
  band: number;
  /** How full it is on paper: the sum that the player was asked for, once the wave has started. */
  onPaper?: number;
  /** Set when the wave is over: how full it really was, and whether the player saw it coming. */
  outcome?: { load: number; isRight: boolean };
}

export const BANDS: readonly { label: string; from: number; to: number }[] = localised([
  { label: 'Under 50%', from: 0, to: 0.5 },
  { label: '50 to 75%', from: 0.5, to: 0.75 },
  { label: '75 to 100%', from: 0.75, to: 1 },
  { label: 'Over 100%', from: 1, to: Infinity },
]);

/** Nobody can tell 74% from 76%. */
const TOLERANCE = 0.04;

/** How far above the sum a crowd that comes unevenly can push a part. Further than that, something else came on top. */
const SWING = 0.3;

const holds = (band: number, load: number): boolean => {
  const { from, to } = BANDS[band]!;
  return load >= from - TOLERANCE && load <= to + TOLERANCE;
};

/**
 * Right on paper, or right about the worst moment. People never come evenly spread, so the peak is often higher
 * than the sum says: whoever did the sum well is right, and so is whoever knew that and left some room.
 */
export const isRight = ({ band, onPaper }: Call, peak: number): boolean =>
  holds(band, peak) || (onPaper !== undefined && holds(band, onPaper));

/** The sum was done well, and the part still got much fuller: that deserves an explanation. */
export const wasOvertaken = ({ band, onPaper }: Call, peak: number): boolean =>
  onPaper !== undefined && holds(band, onPaper) && !holds(band, peak) && peak > onPaper + SWING;

/**
 * The part to ask about: the fullest of those that can be worked out from the forecast. A group is
 * asked about with all its servers, as it may start them. What stands behind a queue gets its work when the workers have time.
 */
export function partToCall(sim: OpsSim): OpsNode | null {
  const loads = expectedLoads(sim);
  const [fullest] = [...sim.nodes]
    .filter((node) => canBeCalled(sim, node, loads))
    .sort((a, b) => loads.get(b.id)! - loads.get(a.id)!);
  return fullest ?? null;
}

/** Can its load be worked out? A part that was asked about may have got a queue in front of it since. */
export function canBeCalled(sim: OpsSim, node: OpsNode, loads = expectedLoads(sim)): boolean {
  const { topology } = sim;
  const { role } = COMPONENTS[node.kind];
  const isFed = [...topology.links.values()].some(({ from, to }) => {
    const giver = topology.nodes.get(from);
    return to === node.id && giver !== undefined && COMPONENTS[giver.kind].role === 'compute'
      ? [...topology.links.values()].some(
          (link) =>
            link.to === giver.id &&
            COMPONENTS[topology.nodes.get(link.from)!.kind].role === 'queue',
        )
      : false;
  });
  return loads.has(node.id) && role !== 'proxy' && role !== 'queue' && !isFed;
}

interface Limit {
  kind: TrafficKind;
  /** What all users send each second at the peak. How much of it comes this far is for the player to say. */
  sent: number;
  most: number;
}

/** What it needs to be worked out: how many of each kind this part can take each second, if it does nothing else. */
export function limitsOf(sim: OpsSim, node: OpsNode): Limit[] {
  const { wave } = sim;
  if (!wave) return [];
  return [...Map.groupBy(wave.spawns, ({ kind }) => kind)].flatMap(([kind, spawns]) => {
    // Too little to change the answer, such as the injections that get past a firewall.
    if ((expectedLoads(sim, kind).get(node.id) ?? 0) < 0.01) return [];
    const most = (mostPerSecond(sim, atFullSize(node), kind) ?? 0) * timesItsShare(sim, node);
    return most === 0 ? [] : [{ kind, sent: peakRate(spawns, wave), most }];
  });
}

/**
 * How many times its own share all of them get together. Its twins may be faster, when their answers
 * have a shorter way: the question is about this one.
 */
function timesItsShare(sim: OpsSim, node: OpsNode): number {
  const isWeighed = [...sim.topology.links.values()].some(
    ({ from, to }) => to === node.id && sim.topology.nodes.get(from)?.kind === 'lb',
  );
  const all = sharers(sim, node);
  if (!isWeighed) return all.length;
  const slots = (part: OpsNode) => slotsOf(atFullSize(part));
  return all.reduce((sum, part) => sum + slots(part), 0) / slots(node);
}

/** The part itself, and those of its kind that get the same work. They may be of other sizes. */
function sharers({ topology }: OpsSim, node: OpsNode): OpsNode[] {
  const callers = [...topology.links.values()].filter(({ to }) => to === node.id);
  const twins = callers.flatMap(({ from }) =>
    topology.targets(from).filter(({ kind }) => kind === node.kind),
  );
  return [...new Set([node, ...twins])];
}

/** All that traffic comes through on its way to this part, the nearest first. */
function upstream({ topology }: OpsSim, node: OpsNode): OpsNode[] {
  const found = new Set([node]);
  for (const part of found)
    for (const { from, to } of topology.links.values())
      if (to === part.id) found.add(topology.nodes.get(from)!);
  return [...found].slice(1);
}

/** What the table does not say: who else takes a part of it, or keeps it away. */
export function helpersOf(
  sim: OpsSim,
  node: OpsNode,
): { twins: number; cache: OpsNode | null; guard: OpsNode | null } {
  // A cache may stand further up, behind a shard router or a load balancer.
  const asked = new Set(limitsOf(sim, node).flatMap(({ kind }) => TRAFFIC[kind].route));
  const keepsAway = ({ kind }: OpsNode) =>
    Object.keys(COMPONENTS[kind].hitRate ?? {}).some((op) => asked.has(op as Op));
  const cache = upstream(sim, node).find(keepsAway);
  const hasBots = limitsOf(sim, node).some(({ kind }) => kind === 'flood');
  const guard = [...sim.nodes].find((other) => blockRateOf(other, 'flood') > 0);
  return {
    twins: sharers(sim, node).length,
    cache: cache ?? null,
    guard: (hasBots && guard) || null,
  };
}

/** How full the part was at its peak, in the wave that is running or has just ended. A group: of all it may start. */
export const peakOf = ({ diary }: OpsSim, { nodeId }: Call): number =>
  diary.peaksAtFullSize.get(nodeId) ?? 0;
