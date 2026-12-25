import { COMPONENTS, slotsOf } from './components';
import type { FailReason, NodeId, OpsNode, Request, TrafficKind, Zone } from './types';

/** Why a part went down: too much work, broken hardware or lost power, or a bug. */
export type Fall = 'load' | 'accident' | 'bug';

/** What went wrong because of one part, in error-budget points. */
export interface Blame {
  points: number;
  kinds: Map<TrafficKind, number>;
  /** Lost on the one record that everybody wants. */
  hot: number;
  /** Lost while the part was down, or was going down. */
  falls: Record<Fall, number>;
  /** Lost while a zone was dark. */
  dark: number;
  zone: Zone | null;
}

interface World {
  readonly nodes: ReadonlyMap<NodeId, OpsNode>;
  readonly requests: ReadonlyMap<number, Request>;
  outage(): { zone: Zone } | null;
  targets(id: NodeId): readonly OpsNode[];
}

interface Failure {
  kind: TrafficKind;
  points: number;
  /** Absent for work that was still in a queue. */
  request?: Request | undefined;
}

/** The one record that everybody asks for. It lives on the first shard. */
export const HOT_KEY = 0;
/** How far to follow calls from one part to the next. */
const MAX_CALLS = 4;

const noBlame = (): Blame => ({
  points: 0,
  kinds: new Map(),
  hot: 0,
  falls: { load: 0, accident: 0, bug: 0 },
  dark: 0,
  zone: null,
});

/** What one wave did to each part: how full it became, and which failures began there. */
export class Diary {
  /** The highest load of each part, as a share of what it can take. */
  readonly peaks = new Map<NodeId, number>();
  private readonly blames = new Map<NodeId, Blame>();
  private readonly fallen = new Map<NodeId, { culprit: NodeId; fall: Fall }>();
  /** Where each request spent its time, in ticks. */
  private spent = new WeakMap<Request, Map<NodeId, number>>();
  /** Of full servers: places held by their own work, and by calls to other parts, in ticks. */
  private readonly places = new Map<NodeId, { own: number; calls: number }>();
  /** Points that went on files that came too late, and on breaches. */
  late = 0;
  breached = 0;
  /** Points that went on failures. */
  failed = 0;

  constructor(private readonly world: World) {}

  startWave(): void {
    this.peaks.clear();
    this.blames.clear();
    this.fallen.clear();
    this.places.clear();
    this.late = 0;
    this.breached = 0;
    this.failed = 0;
  }

  /** Once per tick. */
  watch(): void {
    for (const node of this.world.nodes.values()) {
      const { capacity } = COMPONENTS[node.kind];
      const line = capacity ? node.jobs.length / capacity[node.level - 1]! : 0;
      this.peaks.set(node.id, Math.max(this.peaks.get(node.id) ?? 0, node.load, line));
    }
    for (const request of this.world.requests.values()) {
      this.notePlaces(request);
      if (request.phase === 'travel') continue;
      const spent = this.spent.get(request) ?? new Map<NodeId, number>();
      this.spent.set(request, spent);
      spent.set(request.to, (spent.get(request.to) ?? 0) + 1);
    }
  }

  /** Did this server mostly wait for others while it was full? */
  mostlyWaited(id: NodeId): boolean {
    const { own, calls } = this.places.get(id) ?? { own: 0, calls: 0 };
    return calls > own;
  }

  private notePlaces({ stack, to, phase }: Request): void {
    const held = phase === 'service' ? [...stack, to] : stack;
    for (const id of held) {
      const node = this.world.nodes.get(id);
      if (!node || COMPONENTS[node.kind].role !== 'compute' || node.busy < slotsOf(node)) continue;
      const places = this.places.get(id) ?? { own: 0, calls: 0 };
      this.places.set(id, places);
      if (id === to) places.own++;
      else places.calls++;
    }
  }

  /** Call it while the requests are still inside: they tell what the part was waiting for. */
  noteFall({ id }: OpsNode, fall: Fall): void {
    this.fallen.set(id, { culprit: fall === 'load' ? this.causeOf(id) : id, fall });
  }

  noteFailure(at: NodeId, reason: FailReason, { kind, points, request }: Failure): void {
    const slowest = reason === 'timeout' && request ? this.slowestFor(request) : at;
    const node = this.world.nodes.get(slowest);
    if (!node || reason === 'refused') return;
    this.failed += points;
    const dead = reason === 'down' && node.downTicks === 0 ? this.deadTarget(at, request) : node;
    if (!dead || dead.kind === 'internet') return;
    const down = reason === 'crash' || reason === 'down' ? this.fallen.get(dead.id) : undefined;
    const id = down?.culprit ?? this.causeOf(dead.id);
    const blame = this.blames.get(id) ?? noBlame();
    this.blames.set(id, blame);
    blame.points += points;
    blame.kinds.set(kind, (blame.kinds.get(kind) ?? 0) + points);
    if (request?.key === HOT_KEY) blame.hot += points;
    if (down) blame.falls[down.fall] += points;
    const outage = this.world.outage();
    if (!outage) return;
    blame.dark += points;
    blame.zone = outage.zone;
  }

  /** The part that cost most points, if any did. */
  get worst(): { id: NodeId; blame: Blame } | null {
    const [first] = [...this.blames].sort(([, a], [, b]) => b.points - a.points);
    return first ? { id: first[0], blame: first[1] } : null;
  }

  /** A server that mostly waits for another part is a victim, not a cause. */
  private causeOf(id: NodeId): NodeId {
    let cause = id;
    for (let i = 0; i < MAX_CALLS; i++) {
      const next = this.slowestCallOf(cause);
      if (next === null) break;
      cause = next;
    }
    return cause;
  }

  /** Where a request lost most of its time. */
  private slowestFor(request: Request): NodeId {
    const [longest] = [...(this.spent.get(request) ?? [])].sort(([, a], [, b]) => b - a);
    return longest?.[0] ?? request.to;
  }

  /** Nobody could take the request, because the part that should have is down. */
  private deadTarget(id: NodeId, request?: Request): OpsNode | undefined {
    const op = request?.route[request.step];
    const down = this.world.targets(id).filter(({ downTicks }) => downTicks > 0);
    const able = down.filter(({ kind }) => op && COMPONENTS[kind].service[op] !== undefined);
    // When the power fails, the stand-in that collapsed is the weak spot.
    const collapsed = able.find(({ id }) => this.fallen.get(id)?.fall === 'load');
    return collapsed ?? able[0] ?? down[0];
  }

  /** The part that this one waits for: one with a line in front of it, or one that holds half of its places. */
  private slowestCallOf(id: NodeId): NodeId | null {
    const node = this.world.nodes.get(id);
    if (!node || COMPONENTS[node.kind].role !== 'compute') return null;
    const calls = new Map<NodeId, number>();
    for (const { stack, to, phase } of this.world.requests.values()) {
      if (to === id || phase === 'travel' || !stack.includes(id)) continue;
      calls.set(to, (calls.get(to) ?? 0) + 1);
    }
    const busiest = [...calls].sort(([, a], [, b]) => b - a);
    // More servers would only make that line longer.
    const crowded = busiest.find(([to]) => (this.world.nodes.get(to)?.waiting.length ?? 0) > 0);
    const [longest] = busiest;
    if (crowded) return crowded[0];
    return longest && longest[1] > slotsOf(node) / 2 ? longest[0] : null;
  }
}
