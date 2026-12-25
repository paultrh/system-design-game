import { COMPONENTS } from './components';
import type { Topology } from './routing';
import type { ComponentKind, NodeId, OpsNode } from './types';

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
    return workers.filter((worker) => worker.kind === 'worker' && storesPosts(worker));
  },
  // Sales are counted by the workers behind an event log, or by servers when there is no log.
  warehouse: (topology) =>
    hostsUsing(topology, 'warehouse').filter((host) =>
      host.kind === 'worker'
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
  if (!fillers.every((filler) => topology.hasLink(filler.id, store.id))) return false;
  if (store.kind !== 'feeds') return true;
  // A server that keeps new posts away from the queue would leave holes in the timelines.
  const queues = new Set(fillers.flatMap((worker) => queuesOf(topology, worker)));
  return callersOf(topology, store.id)
    .filter(({ kind }) => COMPONENTS[kind].runsCode)
    .every((server) => topology.targets(server.id).some((queue) => queues.has(queue)));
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
