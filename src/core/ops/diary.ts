import { atFullSize } from './capacity';
import { COMPONENTS, SATURATED, slotsOf } from './components';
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
  hasBug(id: NodeId): boolean;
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

const raise = (peaks: Map<NodeId, number>, id: NodeId, load: number) =>
  peaks.set(id, Math.max(peaks.get(id) ?? 0, load));

/** What one wave did to each part: how full it became, and which failures began there. */
export class Diary {
  /** The highest load of each part, as a share of what it can take. */
  readonly peaks = new Map<NodeId, number>();
  /** The same, as a share of what it could take with every server that it may start. */
  readonly peaksAtFullSize = new Map<NodeId, number>();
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
  /** Those that began in a part with a bug: it was slow, or full, or had crashed. */
  buggy = 0;
  /** Points that went on people whom a ceiling sent away. */
  refused = 0;
  /** Points that went on writes that a safe database refused, because no copy could confirm them. */
  unconfirmed = 0;
  /** That database. */
  careful: OpsNode | null = null;
  /** The last part that a bug made fail. */
  infected: OpsNode | null = null;

  /** A machine of your own that died without a twin, and the jobs that died with it. */
  orphan: { node: OpsNode; jobs: number } | null = null;

  constructor(private readonly world: World) {}

  startWave(): void {
    this.peaks.clear();
    this.peaksAtFullSize.clear();
    this.blames.clear();
    this.fallen.clear();
    this.places.clear();
    this.late = 0;
    this.breached = 0;
    this.failed = 0;
    this.buggy = 0;
    this.infected = null;
    this.refused = 0;
    this.unconfirmed = 0;
    this.careful = null;
    this.orphan = null;
  }

  /** Once per tick. */
  watch(): void {
    for (const node of this.world.nodes.values()) {
      const { capacity } = COMPONENTS[node.kind];
      const line = capacity ? node.jobs.length / capacity[node.level - 1]! : 0;
      raise(this.peaks, node.id, Math.max(node.load, line));
      const started = slotsOf(node) / slotsOf(atFullSize(node));
      // A line in front of servers that are still starting is no lack of servers.
      const atFull = started < 1 ? Math.min(1, node.load) * started : node.load;
      raise(this.peaksAtFullSize, node.id, atFull);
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

  /** Did it go down in this wave through no fault of the design? */
  hadAccident(id: NodeId): boolean {
    return this.fallen.get(id)?.fall === 'accident';
  }

  /** Or was there simply more work than it could hold? */
  collapsed(id: NodeId): boolean {
    return this.fallen.get(id)?.fall === 'load';
  }

  /** Call it while the requests are still inside: they tell what the part was waiting for. */
  noteFall({ id }: OpsNode, fall: Fall): void {
    this.fallen.set(id, { culprit: fall === 'load' ? this.causeOf(id) : id, fall });
  }

  noteFailure(at: NodeId, reason: FailReason, { kind, points, request }: Failure): void {
    const slowest = this.whereItWentWrong(at, reason, request);
    const node = this.world.nodes.get(slowest);
    if (reason === 'refused') this.refused += points;
    if (!node || reason === 'refused') return;
    this.failed += points;
    if (reason === 'down') this.noteRefusal(at, points, request);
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
    this.noteBug(dead, down?.fall, points);
    const outage = this.world.outage();
    if (!outage) return;
    blame.dark += points;
    blame.zone = outage.zone;
  }

  /** A write that found its database up, but unwilling. */
  private noteRefusal(at: NodeId, points: number, request?: Request): void {
    if (request?.route[request.step] !== 'put') return;
    const careful = this.world.targets(at).find(({ safe, downTicks }) => safe && downTicks === 0);
    if (!careful) return;
    this.unconfirmed += points;
    this.careful = careful;
  }

  /** A part that is down fell for a reason. One that is up may still be slowed down by a bug. */
  private noteBug(node: OpsNode, fall: Fall | undefined, points: number): void {
    const isBug = fall ? fall === 'bug' : this.world.hasBug(node.id);
    if (!isBug) return;
    this.buggy += points;
    this.infected = node;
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

  private whereItWentWrong(at: NodeId, reason: FailReason, request?: Request): NodeId {
    if (!request) return at;
    if (reason === 'timeout') return this.slowestFor(request);
    if (reason !== 'crash' || this.isDown(at)) return at;
    // A server takes its requests with it, also those that were at the database at that moment.
    return request.stack.find((id) => this.isDown(id)) ?? at;
  }

  private isDown(id: NodeId): boolean {
    return (this.world.nodes.get(id)?.downTicks ?? 0) > 0;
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
    // A part that never was full is not what everybody waits for, however many calls it has.
    const busiest = [...calls]
      .filter(([to]) => (this.peaks.get(to) ?? 0) > SATURATED)
      .sort(([, a], [, b]) => b - a);
    // More servers would only make that line longer.
    const crowded = busiest.find(([to]) => (this.world.nodes.get(to)?.waiting.length ?? 0) > 0);
    const [longest] = busiest;
    if (crowded) return crowded[0];
    return longest && longest[1] > slotsOf(node) / 2 ? longest[0] : null;
  }
}
