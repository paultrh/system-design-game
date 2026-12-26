import type { Rng } from '../shared/rng';
import { COMPONENTS } from './components';
import { TICKS_PER_SECOND } from './types';
import type { Bug, NodeId, OpsEvent, OpsNode } from './types';

/** Clicks that it takes to roll one back. */
const HP = 3;
const LEAK_STRAIN = 0.75;
const LOOP_SLOWDOWN = 2.4;
const SPREAD_TICKS = 14 * TICKS_PER_SECOND;
/** Monitoring rolls back by itself, one click at a time. */
const MONITOR_TICKS = 1.2 * TICKS_PER_SECOND;

/** What bugs need from the simulation that they live in. */
interface Host {
  readonly nodes: ReadonlyMap<NodeId, OpsNode>;
  readonly rng: Rng;
  newId(): number;
  emit(event: OpsEvent): void;
  isMonitored(node: OpsNode): boolean;
  crash(node: OpsNode): void;
}

/** The bugs that a bad release brought into production. A leak ends in a crash, a loop is slow. */
export class Bugs {
  private readonly all = new Map<number, Bug>();

  constructor(private readonly host: Host) {}

  get size(): number {
    return this.all.size;
  }

  values(): IterableIterator<Bug> {
    return this.all.values();
  }

  /** The oldest. */
  get first(): Bug | undefined {
    const [bug] = this.all.values();
    return bug;
  }

  clear(): void {
    this.all.clear();
  }

  /** The part was sold, and its bugs went with it. */
  forget(nodeId: NodeId): void {
    for (const bug of [...this.all.values()]) if (bug.nodeId === nodeId) this.all.delete(bug.id);
  }

  /** A bad release. The same code may land twice on one server. */
  deploy(count: number): void {
    const { rng } = this.host;
    const targets = this.targets();
    for (let i = 0; i < count; i++) {
      const node = rng.pick(targets);
      if (node) this.add(node, rng.chance(0.5) ? 'leak' : 'loop');
    }
  }

  /** One click. Returns whether there was a bug. */
  squash(nodeId: NodeId): boolean {
    const bug = [...this.all.values()].find((one) => one.nodeId === nodeId);
    if (bug) this.hit(bug);
    return bug !== undefined;
  }

  has(nodeId: NodeId): boolean {
    return [...this.all.values()].some((bug) => bug.nodeId === nodeId);
  }

  slowdownOf(nodeId: NodeId): number {
    for (const bug of this.all.values()) {
      if (bug.nodeId === nodeId && bug.kind === 'loop') return LOOP_SLOWDOWN;
    }
    return 1;
  }

  update(): void {
    for (const bug of [...this.all.values()]) {
      const node = this.host.nodes.get(bug.nodeId)!;
      bug.age++;
      if (bug.kind === 'leak' && node.downTicks === 0) {
        node.strain += LEAK_STRAIN;
        if (node.strain >= 100) this.host.crash(node);
      }
      if (bug.age % SPREAD_TICKS === 0) this.spread(bug);
      if (bug.age % MONITOR_TICKS === 0 && this.host.isMonitored(node)) this.hit(bug);
    }
  }

  private targets(): OpsNode[] {
    return [...this.host.nodes.values()].filter(({ kind }) => COMPONENTS[kind].runsCode);
  }

  private add(node: OpsNode, kind: Bug['kind']): void {
    const id = this.host.newId();
    this.all.set(id, { id, nodeId: node.id, kind, hp: HP, age: 0 });
    this.host.emit({ type: 'bug', nodeId: node.id });
  }

  private spread(bug: Bug): void {
    const infected = new Set([...this.all.values()].map(({ nodeId }) => nodeId));
    const next = this.host.rng.pick(this.targets().filter(({ id }) => !infected.has(id)));
    if (next) this.add(next, bug.kind);
  }

  private hit(bug: Bug): void {
    bug.hp--;
    if (bug.hp <= 0) this.all.delete(bug.id);
    this.host.emit({ type: 'squash', nodeId: bug.nodeId, done: bug.hp <= 0 });
  }
}
