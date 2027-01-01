import { localised } from '../shared/i18n';
import { COMPONENTS } from './components';
import type { Scenario } from './level';
import type { Topology } from './routing';
import { TRAFFIC, jobsOf, queuedOp } from './traffic';
import type { ComponentKind, Flow, NodeId, Op, OpsNode, TrafficKind } from './types';

/**
 * The five kinds of network traffic a design has to tell apart. Each has one
 * colour everywhere in the campaign, worn by the requests and by the components
 * that exist for them.
 */
export const FLOWS: readonly Flow[] = ['files', 'reads', 'writes', 'live', 'attacks'];

export const FLOW_INFO: Record<Flow, { label: string; description: string }> = localised({
  files: {
    label: 'Files',
    description: 'The same for everyone, so a copy can wait near the user.',
  },
  reads: { label: 'Reads', description: 'Look something up. Copies and indexes make them cheap.' },
  writes: {
    label: 'Writes',
    description: 'Change something. They must reach the primary, now or through a queue.',
  },
  live: { label: 'Live', description: 'Connections that stay open. They hold a place, not a CPU.' },
  attacks: { label: 'Attacks', description: 'Stop them before they reach a server.' },
});

export const FLOW_OF: Record<TrafficKind, Flow> = {
  page: 'files',
  stream: 'files',
  read: 'reads',
  search: 'reads',
  feed: 'reads',
  write: 'writes',
  post: 'writes',
  photo: 'writes',
  upload: 'writes',
  sale: 'writes',
  cart: 'writes',
  report: 'reads',
  product: 'reads',
  listing: 'writes',
  suggest: 'reads',
  metric: 'writes',
  trend: 'reads',
  session: 'reads',
  chat: 'live',
  flood: 'attacks',
  inject: 'attacks',
};

/** Parts on sale that this traffic never gives anything to do, such as a CDN where nobody asks for files. */
export function idleParts({ unlocked, waves, ceilings }: Scenario): ComponentKind[] {
  const kinds = new Set(waves.flatMap(({ spawns }) => spawns.map(({ kind }) => kind)));
  const ops = new Set(
    [...kinds].flatMap((kind) => [...TRAFFIC[kind].route, ...jobsOf(kind).flat()]),
  );
  return unlocked.filter((part) => {
    const { helps, service, blocks } = COMPONENTS[part];
    // Servers, load balancers and monitoring are for everyone.
    if (helps === null || (part === 'limiter' && ceilings)) return false;
    if (blocks) return !Object.keys(blocks).some((kind) => kinds.has(kind as TrafficKind));
    if (part === 'shard') return !ops.has('put');
    return !Object.keys(service).some((op) => ops.has(op as Op));
  });
}

/** Links that a kind of traffic uses on this board, background work included. */
export function pathOf(
  topology: Topology,
  sources: readonly OpsNode[],
  kind: TrafficKind,
): Set<number> {
  const ids = new Map([...topology.links.values()].map((l) => [`${l.from}-${l.to}`, l.id]));
  const { route } = TRAFFIC[kind];
  const used = new Set<number>();
  const seen = new Set<string>();

  const follow = (from: NodeId, to: NodeId) => used.add(ids.get(`${from}-${to}`)!);

  /** `node` needs step `i` done by somebody it is wired to. */
  const call = (node: OpsNode, ops: readonly Op[], i: number): void => {
    const key = `${node.id}/${i}/${ops.join()}`;
    if (i >= ops.length || seen.has(key)) return;
    seen.add(key);
    for (const next of topology.candidates(node, ops[i]!)) {
      follow(node.id, next.id);
      arrive(next, ops, i);
    }
  };

  const arrive = (node: OpsNode, ops: readonly Op[], i: number): void => {
    const { role } = COMPONENTS[node.kind];
    if (role === 'proxy') call(node, ops, i);
    else if (role === 'compute') {
      for (let step = i + 1; step < ops.length; step++) call(node, ops, step);
    } else if (role === 'queue') {
      for (const job of jobsOf(kind)) {
        for (const consumer of topology.consumersOf(node, queuedOp(job))) {
          follow(node.id, consumer.id);
          arrive(consumer, job, 0);
        }
      }
    }
  };

  for (const source of sources) call(source, route, 0);
  return used;
}
