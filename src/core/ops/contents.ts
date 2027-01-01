import { COMPONENTS, isWorker } from './components';
import type { Topology } from './routing';
import type { ComponentKind, NodeId, Op, OpsNode } from './types';

/**
 * Who puts the data where it is read? A store can only answer for what it was given,
 * so each of these must be reached by everything that fills stores of its kind.
 */
const FILLERS: Partial<Record<ComponentKind, (topology: Topology) => OpsNode[]>> = {
  // Any server may be asked to save any cart.
  keyval: (topology) => hostsUsing(topology, 'keyval'),
  // Uploads come from servers, finished videos from transcoders.
  storage: (topology) => hostsUsing(topology, 'storage'),
  // Queue workers store each new post, then copy it into the timelines. Any of them may get it.
  feeds: (topology) => {
    const storesPosts = (worker: OpsNode) =>
      topology.targets(worker.id).some(({ kind }) => COMPONENTS[kind].primary || kind === 'shard');
    const queues = hostsUsing(topology, 'feeds')
      .filter(storesPosts)
      .flatMap((worker) => queuesOf(topology, worker));
    const workers = queues.flatMap((queue) => topology.targets(queue.id));
    return workers.filter((worker) => isWorker(worker.kind) && storesPosts(worker));
  },
  // Any server may be asked to save a product, or a measurement.
  document: (topology) => savers(topology, 'save'),
  timeseries: (topology) => savers(topology, 'append'),
  // Sales are counted by the workers behind an event log, or by servers when there is no log.
  warehouse: (topology) =>
    hostsUsing(topology, 'warehouse').filter((host) =>
      isWorker(host.kind)
        ? queuesOf(topology, host).length > 0
        : !topology.targets(host.id).some(({ kind }) => kind === 'log'),
    ),
};

/** Has this store received everything that it may be asked for? */
export function isFilled(topology: Topology, store: OpsNode): boolean {
  const fillers = FILLERS[store.kind]?.(topology);
  if (!fillers) return true;
  // Files that nobody uploads were put there when the site was made.
  if (fillers.length === 0) return store.kind === 'storage';
  // What one twin receives, the other one has too.
  const twin = topology.twinOf(store);
  const fills = (filler: OpsNode) =>
    topology.hasLink(filler.id, store.id) || (twin && topology.hasLink(filler.id, twin.id));
  if (!fillers.every(fills)) return false;
  if (store.kind !== 'feeds') return true;
  // A server that keeps new posts away from the queue would leave holes in the timelines.
  const queues = new Set(fillers.flatMap((worker) => queuesOf(topology, worker)));
  return callersOf(topology, store.id)
    .filter(({ kind }) => COMPONENTS[kind].runsCode)
    .every((server) => topology.targets(server.id).some((queue) => queues.has(queue)));
}

/** What a database can answer only if it was also the one to save it: the step that reads, and the one that writes. */
export const WRITTEN_BY: Partial<Record<Op, Op>> = { gather: 'save', range: 'append' };

/** Is this store, or what it copies, where every server saves what this step reads? */
export function holdsAll(topology: Topology, store: OpsNode, read: Op): boolean {
  const write = WRITTEN_BY[read]!;
  return savers(topology, write).every((server) =>
    topology.candidates(server, write).some((first) => topology.reaches(first.id, store.id)),
  );
}

/** Servers with a store for this. */
function savers(topology: Topology, write: Op): OpsNode[] {
  return [...topology.nodes.values()].filter(
    (node) => COMPONENTS[node.kind].runsCode && topology.candidates(node, write).length > 0,
  );
}

/** Does this router know every database in use? If not, it sends people where their data is not. */
export function knowsAllShards(topology: Topology, router: OpsNode): boolean {
  return [...topology.nodes.values()].every(
    (node) =>
      !COMPONENTS[node.kind].primary ||
      callersOf(topology, node.id).length === 0 ||
      topology.hasLink(router.id, node.id),
  );
}

function callersOf(topology: Topology, id: NodeId): OpsNode[] {
  return [...topology.nodes.values()].filter((node) => topology.hasLink(node.id, id));
}

/** The queues that give work to this worker, and that receive some themselves. */
function queuesOf(topology: Topology, worker: OpsNode): OpsNode[] {
  return callersOf(topology, worker.id).filter(
    (node) => COMPONENTS[node.kind].role === 'queue' && callersOf(topology, node.id).length > 0,
  );
}

/** Everything that runs code and calls a store of this kind. */
function hostsUsing(topology: Topology, kind: ComponentKind): OpsNode[] {
  return [...topology.nodes.values()].filter(
    (node) =>
      COMPONENTS[node.kind].role === 'compute' &&
      topology.targets(node.id).some((target) => target.kind === kind),
  );
}
