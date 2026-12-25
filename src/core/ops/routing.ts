import { inSentence, t } from '../shared/i18n';
import { OK, fail } from '../shared/result';
import type { Result } from '../shared/result';
import { COMPONENTS } from './components';
import { isFilled, knowsAllShards } from './contents';
import { jobsOf, queuedOp } from './traffic';
import { zoneOf } from './types';
import type { ComponentKind, Link, NodeId, Op, OpsNode, Request } from './types';

/** Which component may call which. */
export function mayCall(from: ComponentKind, to: ComponentKind): boolean {
  return COMPONENTS[from].calls.includes(to) || (COMPONENTS[to].calledBy?.includes(from) ?? false);
}

/** For parts that do not say how good they are at a job. */
const DEFAULT_RANK = 5;
/** Share of a dependency's backlog that background work may fill. */
const BACKPRESSURE = 0.5;
/** Only a primary may do these. */
const WRITES: readonly Op[] = ['put', 'item', 'record', 'tally'];
/** Numbers live in one place: what the statistics miss while it is down, no other store can answer. */
const IN_ONE_PLACE: readonly Op[] = ['tally', 'sum'];
/** Reading what somebody else had to put there first. */
const READS_OF_OTHERS: readonly Op[] = ['feed', 'sum', 'static', 'video', 'item'];
/** What must be reachable behind a log before it can accept an event. */
const EVENT_NEEDS = jobsOf('sale').map(queuedOp);

export function checkLinkKinds(from: ComponentKind, to: ComponentKind): Result {
  if (mayCall(from, to)) return OK;
  if (from === 'internet') {
    if (to === 'db' || to === 'replica' || to === 'cache') {
      return fail(t('Never expose a data store to the internet. Put a server in front.'));
    }
    return fail(
      t('Users cannot talk to a {label} directly.', { label: inSentence(COMPONENTS[to].label) }),
    );
  }
  if (from === 'monitor' || to === 'monitor') {
    return fail(t('Monitoring needs no wires. It watches everything in range.'));
  }
  if (to === 'internet') return fail(t('Traffic starts at the internet; draw the link from it.'));
  if (from === 'lb')
    return fail(t('A load balancer spreads traffic over servers and gateways only.'));
  if (mayCall(to, from)) {
    return fail(
      t('Draw it the other way: {caller} calls {called}.', {
        caller: COMPONENTS[to].label,
        called: inSentence(COMPONENTS[from].label),
      }),
    );
  }
  return fail(
    t('{caller} has no reason to call {called}.', {
      caller: COMPONENTS[from].label,
      called: COMPONENTS[to].label,
    }),
  );
}

/** A copy that can become the database. A search index is a copy too, but cannot. */
function isStandby({ kind }: OpsNode): boolean {
  return COMPONENTS[kind].copy === true && COMPONENTS[kind].service.put !== undefined;
}

/** `promoted`: a copy that stands in for its dead primary. */
export type Duty = 'primary' | 'copy' | 'promoted';

/** The wiring diagram: answers "who can handle this next?". */
export class Topology {
  readonly nodes = new Map<NodeId, OpsNode>();
  readonly links = new Map<number, Link>();
  /** The zones cannot reach each other. */
  split = false;
  /** A copy waits for somebody to promote it. */
  byHand = false;
  private outgoing = new Map<NodeId, NodeId[]>();
  /** Stores that lack a part of their data, and routers that lack a database. Worked out when asked for. */
  private incomplete = new Map<NodeId, boolean>();

  /** Must be called after any change to nodes or links. */
  rebuild(): void {
    this.incomplete.clear();
    this.outgoing = new Map([...this.nodes.keys()].map((id) => [id, []]));
    for (const link of this.links.values()) this.outgoing.get(link.from)?.push(link.to);
  }

  targets(id: NodeId): OpsNode[] {
    const ids = this.outgoing.get(id) ?? [];
    return ids.map((target) => this.nodes.get(target)).filter((n) => n !== undefined);
  }

  hasLink(from: NodeId, to: NodeId): boolean {
    return (this.outgoing.get(from) ?? []).includes(to);
  }

  /** Is there a path from `from` to `to`? Used to refuse cycles. */
  reaches(from: NodeId, to: NodeId): boolean {
    return from === to || this.targets(from).some((next) => this.reaches(next.id, to));
  }

  /** The database that this one copies. */
  primaryOf(replica: OpsNode): OpsNode | undefined {
    for (const link of this.links.values()) {
      if (link.to !== replica.id) continue;
      const source = this.nodes.get(link.from);
      if (source && COMPONENTS[source.kind].primary) return source;
    }
    return undefined;
  }

  /** A shard has its own keys and no others, and so does its copy. */
  private holds(node: OpsNode, key: number): boolean {
    const { primary: isPrimary, copy } = COMPONENTS[node.kind];
    const primary = isPrimary ? node : copy && this.primaryOf(node);
    if (!primary) return true;
    const shards = this.shardsWith(primary);
    return shards[Math.floor(key * shards.length)] === primary;
  }

  /** Copies of this database that are up. */
  liveCopies(db: OpsNode): OpsNode[] {
    return this.targets(db.id).filter(
      (node) => isStandby(node) && node.downTicks === 0 && this.inReach(db, node),
    );
  }

  /** The copy that stands in for a dead database. Only one: two would each write their own truth. */
  heirOf(db: OpsNode): OpsNode | undefined {
    if (db.downTicks === 0) return undefined;
    return this.targets(db.id).find(
      (node) => isStandby(node) && node.downTicks === 0 && (node.standsIn || !this.byHand),
    );
  }

  /** What a database may do now, or null where there are no copies to tell apart. */
  duty(node: OpsNode): Duty | null {
    if (isStandby(node)) {
      const primary = this.primaryOf(node);
      if (!primary) return null;
      return this.heirOf(primary) === node ? 'promoted' : 'copy';
    }
    const copied = COMPONENTS[node.kind].primary && this.targets(node.id).some(isStandby);
    return copied ? 'primary' : null;
  }

  private inReach(from: OpsNode, to: OpsNode): boolean {
    const zonal = COMPONENTS[from.kind].zonal && COMPONENTS[to.kind].zonal;
    return !this.split || !zonal || zoneOf(from.y) === zoneOf(to.y);
  }

  /** Up, and willing: a safe database refuses writes that no copy can confirm. */
  private accepts(node: OpsNode, op: Op): boolean {
    if (node.downTicks > 0) return false;
    return !(node.safe && WRITES.includes(op) && this.liveCopies(node).length === 0);
  }

  /** The databases that share the keys with this one, itself included. */
  shardsWith(db: OpsNode): OpsNode[] {
    const router = this.callers(db.id, 'shard')[0];
    return router === undefined ? [db] : this.targets(router);
  }

  private callers(id: NodeId, kind: ComponentKind): NodeId[] {
    return [...this.links.values()]
      .filter((link) => link.to === id && this.nodes.get(link.from)?.kind === kind)
      .map((link) => link.from);
  }

  /** Can `node` complete `op`, itself or through what it is wired to? */
  canServe(node: OpsNode, op: Op): boolean {
    const spec = COMPONENTS[node.kind];
    if (spec.copy) {
      const primary = this.primaryOf(node);
      if (!primary) return false;
      // A copy takes writes only in place of a dead primary.
      if (WRITES.includes(op)) {
        if (primary.downTicks === 0) return false;
        const heir = this.heirOf(primary);
        if (heir ? heir !== node : this.byHand) return false;
      }
    }
    if ((READS_OF_OTHERS.includes(op) || node.kind === 'shard') && this.isIncomplete(node))
      return false;
    if (spec.role === 'queue') {
      if (spec.service[op] === undefined) return false;
      const needs = op === 'record' ? EVENT_NEEDS : [op];
      return needs.every((need) => this.consumersOf(node, need).length > 0);
    }
    if (spec.role === 'proxy') return this.targets(node.id).some((next) => this.canServe(next, op));
    return spec.service[op] !== undefined;
  }

  /** Would this store or router give wrong answers, because data went somewhere else? */
  isIncomplete(node: OpsNode): boolean {
    let known = this.incomplete.get(node.id);
    if (known === undefined) {
      known = node.kind === 'shard' ? !knowsAllShards(this, node) : !isFilled(this, node);
      this.incomplete.set(node.id, known);
    }
    return known;
  }

  /** Who takes this kind of job from a queue. */
  consumersOf(queue: OpsNode, op: Op): OpsNode[] {
    const able = this.targets(queue.id).filter((consumer) => this.canConsume(consumer, op));
    if (!IN_ONE_PLACE.includes(op)) return able;
    const rank = (consumer: OpsNode) =>
      Math.min(...this.candidates(consumer, op).map((target) => rankOf(target, op)));
    const best = Math.min(...able.map(rank));
    return able.filter((consumer) => rank(consumer) === best);
  }

  /** Can this queue consumer finish a queued `op`? */
  private canConsume(consumer: OpsNode, op: Op): boolean {
    if (op === 'transcode') {
      return consumer.kind === 'transcoder' && this.callable(consumer, 'blob');
    }
    return consumer.kind === 'worker' && this.callable(consumer, op);
  }

  /**
   * Is the consumer up, with a live and unsaturated dependency behind it?
   * Queues hold on to their jobs until then (backpressure), which is how they
   * ride out a database outage.
   */
  isReady(consumer: OpsNode, op: Op): boolean {
    if (consumer.downTicks > 0 || !this.canConsume(consumer, op)) return false;
    const next = op === 'transcode' ? 'blob' : op;
    const targets = IN_ONE_PLACE.includes(op)
      ? this.candidates(consumer, op)
      : this.targets(consumer.id);
    return targets.some((target) => {
      const pending = target.waiting.length + target.inbound;
      const hasRoom = pending <= COMPONENTS[target.kind].backlog * BACKPRESSURE;
      return (
        this.accepts(target, next) &&
        this.inReach(consumer, target) &&
        hasRoom &&
        this.canServe(target, next)
      );
    });
  }

  /** Where `node` sends `op` when everything is up. */
  candidates(node: OpsNode, op: Op): OpsNode[] {
    return preferred(
      this.targets(node.id).filter((target) => this.canServe(target, op)),
      op,
    );
  }

  private callable(node: OpsNode, op: Op): boolean {
    return this.targets(node.id).some((next) => this.canServe(next, op));
  }

  /**
   * Is there no way at all from `node` to what this step needs, even with everything up?
   */
  isDeadEnd(node: OpsNode, op: Op, key: number): boolean {
    return !this.targets(node.id).some(
      (target) => this.canServe(target, op) && this.holds(target, key),
    );
  }

  /**
   * Picks where `node` sends `request` for its current step.
   * Returns the reason when nothing suitable is up.
   */
  route(node: OpsNode, request: Request): OpsNode | 'noroute' | 'down' {
    const op = request.route[request.step];
    if (op === undefined) return 'noroute';
    const all = this.targets(node.id).filter(
      (target) => this.canServe(target, op) && this.holds(target, request.key),
    );
    const able = IN_ONE_PLACE.includes(op) ? preferred(all, op) : all;
    if (able.length === 0) return 'noroute';

    if (node.kind === 'shard') {
      const owner = able[Math.floor(request.key * able.length)];
      if (!owner) return 'down';
      if (owner.downTicks === 0) return this.accepts(owner, op) ? owner : 'down';
      // Each shard fails over to its own replica, if it has one.
      const spare = this.targets(owner.id).find(
        (node) => node.kind === 'replica' && node.downTicks === 0 && this.canServe(node, op),
      );
      return spare ?? 'down';
    }

    const healthy = able.filter((target) => this.accepts(target, op) && this.inReach(node, target));
    if (healthy.length === 0) return 'down';

    const choices = preferred(healthy, op);

    if (node.kind === 'lb') return leastBusy(choices, node.roundRobin++);
    return choices[node.roundRobin++ % choices.length] ?? 'noroute';
  }
}

function preferred(nodes: OpsNode[], op: Op): OpsNode[] {
  const best = Math.min(...nodes.map((n) => rankOf(n, op)));
  return nodes.filter((n) => rankOf(n, op) === best);
}

function rankOf(node: OpsNode, op: Op): number {
  return COMPONENTS[node.kind].rank?.[op] ?? DEFAULT_RANK;
}

/** Least-connections balancing, rotating between ties. */
function leastBusy(nodes: OpsNode[], offset: number): OpsNode | 'noroute' {
  let best: OpsNode | undefined;
  let bestLoad = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[(i + offset) % nodes.length]!;
    const weight = (COMPONENTS[node.kind].slots[node.level - 1] ?? 1) * node.instances;
    const load = (node.busy + node.waiting.length + node.inbound) / weight;
    if (load < bestLoad) {
      best = node;
      bestLoad = load;
    }
  }
  return best ?? 'noroute';
}
