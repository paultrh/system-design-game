import { t } from '../shared/i18n';
import { OK, fail } from '../shared/result';
import type { Result } from '../shared/result';
import { Rng } from '../shared/rng';
import { Arrivals } from './arrivals';
import { Bugs } from './bugs';
import type { Insight } from './advisor';
import { costliest } from './post-mortem';
import { offeredParts } from './offer';
import {
  SCALING,
  SATURATED,
  COMPONENTS,
  blockRateOf,
  evolveCost,
  radiusOf,
  refundValue,
  slotsOf,
  serviceTicks,
  upgradeCost,
  KEPT_PRICE,
  priceOf,
} from './components';
import type { Region, Scenario, Spawn, Wave } from './level';
import {
  CELLS_PER_TICK,
  HOME_ENTRY,
  MS_PER_TICK,
  SLOW_PENALTY,
  entryOf,
  isTooSlow,
  canStand,
  nearestSpot,
  regionAt,
  wireLength,
} from './regions';
import { Diary, HOT_KEY } from './diary';
import type { Fall } from './diary';
import { FLOW_OF } from './flows';
import { Incidents } from './incidents';
import { newNode, pairStartsIn, rest } from './node';
import { noTotals, starsOf } from './outcome';
import type { Stars, Totals } from './outcome';
import { Topology, checkLinkKinds } from './routing';
import { SCALE_UP_TICKS, scaled } from './scaling';
import { Tapes } from './tape';
import type { Tape } from './tape';
import {
  BREACH_PENALTY,
  JOB_PATIENCE_TICKS,
  PATIENCE_TICKS,
  TRAFFIC,
  jobsOf,
  queuedOp,
} from './traffic';
import { BOARD_COLS, BOARD_ROWS, TICKS_PER_SECOND, zoneOf } from './types';
import type {
  ComponentKind,
  FailReason,
  Job,
  Link,
  NodeId,
  Op,
  OpsEvent,
  OpsNode,
  Request,
  TrafficKind,
  Zone,
} from './types';

export type Phase = 'build' | 'wave' | 'won' | 'lost';

const DOWN_TICKS = 8 * TICKS_PER_SECOND;
const MONITORED_DOWN_TICKS = 3 * TICKS_PER_SECOND;
const STRAIN_PER_DROP = 5;
const STRAIN_DECAY = 0.35;
const LOAD_SMOOTHING = 0.06;
/** Weight of each new file in what a region feels: the last thirty or so count. */
const SLOW_SMOOTHING = 0.03;
const WARMTH_PER_FILL = 0.05;
/** What a copy is missing when its database dies. */
const COPY_LAG_TICKS = 3 * TICKS_PER_SECOND;
/** Losing what was confirmed hurts this many times than saying no. */
const BROKEN_PROMISE = 5;
/** People press refresh after this long, or up to twice as long. */
const REFRESH_TICKS = TICKS_PER_SECOND;
/** What a polite refusal costs, as a share of a failure. */
const REFUSAL = 0.1;
const MAX_JOB_ATTEMPTS = 4;
const DRAIN_LIMIT_TICKS = 45 * TICKS_PER_SECOND;

/** The board at one moment, without any traffic on it. */
export type Checkpoint = Pick<OpsSim, 'cash' | 'errorBudget' | 'tick' | 'totals'> & {
  nodes: OpsNode[];
  links: Link[];
  tapes: Tape[];
  names: [ComponentKind, number][];
};

/** A request that stood in front of data it had no way to reach. */
export interface DeadEnd {
  node: OpsNode;
  kind: TrafficKind;
  op: Op;
  key: number;
}

/** Part of the error budget that a second try starts with at least. Less than a star takes, so it wins no medals. */
export const SECOND_CHANCE = 0.35;

/**
 * One campaign run. Pure and deterministic: given the same level, seed and
 * commands at the same ticks, it always plays out identically.
 */
export class OpsSim {
  readonly topology = new Topology();
  /** When each part last went down. */
  private readonly fellAt = new Map<NodeId, number>();
  readonly tapes = new Tapes({
    topology: this.topology,
    newId: () => this.nextId++,
    canLink: (from, to) => this.canLink(from, to),
    link: (from, to) => this.link(from, to),
  });
  /** Copies that stand in for a dead database. */
  private readonly promoted = new Set<NodeId>();
  readonly requests = new Map<number, Request>();
  readonly bugs: Bugs;
  /** What this wave did to the parts, for the post-mortem. */
  readonly diary = new Diary({
    nodes: this.topology.nodes,
    requests: this.requests,
    hasBug: (id) => this.bugs.has(id),
    outage: () => this.outage,
    targets: (id) => this.topology.targets(id),
  });
  private readonly arrivals: Arrivals;
  private readonly incidents: Incidents;
  /** Internet entries, one per region. The first is home. */
  readonly sources: readonly OpsNode[];

  phase: Phase = 'build';
  cash: number;
  errorBudget: number;
  waveIndex = 0;
  waveTick = 0;
  tick = 0;
  /** People who are about to press refresh. */
  private refreshing: { at: number; request: Request }[] = [];
  /** This wave's, by component and step. Some may have been repaired since. */
  private readonly deadEnds = new Map<string, DeadEnd>();
  readonly totals: Totals = noTotals();

  private readonly rng: Rng;
  /** The board as it was when the current wave started. */
  private saved: Checkpoint | null = null;
  private nextId = 1;
  private events: OpsEvent[] = [];
  private readonly nameCounters = new Map<ComponentKind, number>();

  constructor(
    readonly level: Scenario,
    readonly seed = 1,
  ) {
    this.rng = new Rng(seed);
    const { topology, totals, rng } = this;
    this.arrivals = new Arrivals(rng, level.regions);
    this.bugs = new Bugs({
      nodes: topology.nodes,
      rng,
      newId: () => this.nextId++,
      emit: (event) => this.events.push(event),
      isMonitored: (node) => this.isMonitored(node),
      crash: (node) => this.crash(node, 'bug'),
    });
    this.incidents = new Incidents({
      level,
      topology,
      totals,
      rng,
      announce: (text, tone) => this.announce(text, tone),
      zoneOf: (node) => this.zoneOf(node),
      isReachable: (node) => this.isReachable(node),
      takeDown: (node, ticks) => this.takeDown(node, 'accident', ticks),
      loseInstances: (group, oneIn) => this.loseInstances(group, oneIn),
      deployBugs: (count) => this.bugs.deploy(count),
    });
    this.cash = level.cash;
    this.topology.byHand = level.byHand === true;
    this.topology.zones = level.zones;
    this.errorBudget = level.errorBudget;
    this.sources = level.regions
      ? level.regions.map((region) => this.addSource(entryOf(region), region.name))
      : [this.addSource(HOME_ENTRY, t('Internet'))];
    const ids = (level.prebuilt?.nodes ?? []).map((n) => {
      const node = this.addNode(n.kind, n.x, n.y);
      node.level = n.level ?? 1;
      if (COMPONENTS[n.kind].instances) {
        this.setScaling(node.id, n.minimum ?? 1, n.scaleAt ?? SCALING.usual);
      }
      node.ceiling = n.ceiling ?? node.ceiling;
      node.safe = n.safe ?? node.safe;
      return node.id;
    });
    // What the board starts with is a gift.
    this.cash = level.cash;
    this.topology.rebuild();
    for (const [from, to] of level.prebuilt?.links ?? []) {
      const source = from < 0 ? this.sources[-1 - from]?.id : ids[from];
      const target = ids[to];
      if (source !== undefined && target !== undefined) this.link(source, target);
    }
    const idAt = (i: number) => (i < 0 ? this.sources[-1 - i]?.id : ids[i]) ?? -1;
    for (const { x, y, from, to } of level.prebuilt?.tapes ?? []) {
      this.tapes.stick({ x, y, from: from.map(idAt), to: to.map(idAt) });
    }
  }

  // ---------------------------------------------------------------- queries

  /** The internet entry of the home region, and the only one on most boards. */
  get internet(): OpsNode {
    return this.sources[0]!;
  }

  get regions(): readonly Region[] {
    return this.level.regions ?? [];
  }

  /** The zones are buildings at home, so another region never shares their fate. */
  zoneOf(node: OpsNode): Zone | null {
    return regionAt(this.regions, node) ? null : zoneOf(node.y, this.level.zones);
  }

  /** Can users reach this component, from anywhere? */
  isReachable(node: OpsNode): boolean {
    const twin = this.topology.twinOf(node);
    return this.sources.some(
      ({ id }) =>
        this.topology.reaches(id, node.id) || (twin && this.topology.reaches(id, twin.id)),
    );
  }

  get nodes(): IterableIterator<OpsNode> {
    return this.topology.nodes.values();
  }

  get wave(): Wave | undefined {
    return this.level.waves[this.waveIndex];
  }

  /** What everything on the board costs, in dollars. */
  get cost(): number {
    let total = 0;
    for (const node of this.nodes) total += priceOf(node);
    return total;
  }

  get availability(): number {
    const { success, failed } = this.totals;
    return success + failed === 0 ? 1 : success / (success + failed);
  }

  /** People who failed a moment ago and are about to try again. */
  get impatient(): number {
    return this.refreshing.length;
  }

  /** The zone that has no power, if any. */
  get outage(): Incidents['outage'] {
    return this.incidents.outage;
  }

  /** What workers wait for at the moment. */
  get stall(): Incidents['stall'] {
    return this.incidents.stall;
  }

  get finished(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  nodeAt(x: number, y: number): OpsNode | undefined {
    for (const node of this.nodes) if (node.x === x && node.y === y) return node;
    return undefined;
  }

  /** Is `node` within range of a healthy monitor? */
  isMonitored(node: OpsNode): boolean {
    for (const other of this.nodes) {
      if (other.kind !== 'monitor') continue;
      const dx = other.x - node.x;
      const dy = other.y - node.y;
      const radius = radiusOf(other);
      if (dx * dx + dy * dy <= radius * radius) return true;
    }
    return false;
  }

  /** Can it be bought now? Some parts arrive later in a level. */
  isOnSale(kind: ComponentKind): boolean {
    const { unlocked, arrives } = this.level;
    return unlocked.includes(kind) && this.waveIndex >= (arrives?.[kind] ?? 0);
  }

  /** What this component could become here, and for how much. */
  evolutionOf(node: OpsNode): { into: ComponentKind; cost: number } | null {
    const into = COMPONENTS[node.kind].evolvesInto;
    if (!into || !this.isOnSale(into)) return null;
    return { into, cost: evolveCost(node.kind, into, node.level) };
  }

  /** Stars earned so far; only meaningful once the level is won. */
  stars(): Stars {
    return starsOf(this);
  }

  /** Returns and clears what happened since the last call (for effects and sound). */
  drainEvents(): OpsEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  // --------------------------------------------------------------- commands

  canPlace(kind: ComponentKind, x: number, y: number): Result {
    if (this.finished) return fail(t('This run is over.'));
    if (!this.isOnSale(kind)) return fail(t('Not available in this level.'));
    if (!inBoard(x, y)) return fail(t('Outside the board.'));
    if (this.nodeAt(x, y)) return fail(t('This spot is taken.'));
    const stands = canStand(this.level, kind, { x, y });
    if (!stands.ok) return stands;
    const { price, label } = COMPONENTS[kind];
    if (this.cash < price)
      return fail(
        t('{label} costs ${price}. You have ${cash}.', { label, price, cash: this.cashShown() }),
      );
    return OK;
  }

  place(kind: ComponentKind, x: number, y: number): Result & { id?: NodeId } {
    const allowed = this.canPlace(kind, x, y);
    if (!allowed.ok) return allowed;
    this.spend(COMPONENTS[kind].price);
    const node = this.addNode(kind, x, y);
    this.topology.rebuild();
    this.tapes.tidy();
    return { ok: true, id: node.id };
  }

  canLink(from: NodeId, to: NodeId): Result {
    const source = this.topology.nodes.get(from);
    const target = this.topology.nodes.get(to);
    if (!source || !target || from === to) return fail(t('Pick two different components.'));
    if (this.topology.hasLink(from, to)) return fail(t('Already connected.'));
    if (source.kind === target.kind) return this.canPair(source, target);
    const kinds = checkLinkKinds(source.kind, target.kind);
    if (!kinds.ok) return kinds;
    if (this.topology.reaches(to, from))
      return fail(t('That would send requests round in circles.'));
    if (COMPONENTS[target.kind].copy && COMPONENTS[source.kind].primary) {
      const primary = this.topology.primaryOf(target);
      if (primary)
        return fail(
          t('{name} already copies {primary}.', { name: target.name, primary: primary.name }),
        );
    }
    if (
      COMPONENTS[target.kind].primary &&
      source.kind !== 'shard' &&
      this.hasOtherPrimary(target)
    ) {
      return fail(
        t(
          'Two separate databases would each hold half the truth. Copy with a replica, or split by key with a shard router.',
        ),
      );
    }
    const { maxOut, label } = COMPONENTS[source.kind];
    if (this.topology.targets(from).length >= maxOut && maxOut > 1) {
      return fail(t('{label} is limited to {maxOut} outgoing links.', { label, maxOut }));
    }
    return OK;
  }

  /** Two of your own machines, side by side. The provider has done this for its parts already. */
  private canPair(a: OpsNode, b: OpsNode): Result {
    const { managed } = COMPONENTS[a.kind];
    if (!a.own || a.kind === 'cdn' || a.kind === 'asg') {
      return fail(
        managed && !a.own
          ? t('Your provider runs several machines behind this already.')
          : t(
              'Two of these do not talk to each other. For a spare, give it the same links as the first.',
            ),
      );
    }
    const paired = [a, b].find((node) => this.topology.twinOf(node));
    if (paired) {
      return fail(
        this.topology.twinOf(a) === b
          ? t('Already connected.')
          : t(
              '{name} has a twin already. Here a part has one twin at most, while real systems often keep three copies.',
              { name: paired.name },
            ),
      );
    }
    return OK;
  }

  /** Is another database already used directly, without a router deciding who owns what? */
  private hasOtherPrimary(db: OpsNode): boolean {
    return [...this.topology.links.values()].some((link) => {
      const target = this.topology.nodes.get(link.to);
      if (!target || target === db || !COMPONENTS[target.kind].primary) return false;
      return this.topology.nodes.get(link.from)?.kind !== 'shard';
    });
  }

  /** Connects two nodes. A component with a single output is simply re-pointed. */
  link(from: NodeId, to: NodeId): Result {
    const allowed = this.canLink(from, to);
    if (!allowed.ok) return allowed;
    const source = this.topology.nodes.get(from)!;
    const isPair = source.kind === this.topology.nodes.get(to)!.kind;
    if (COMPONENTS[source.kind].maxOut === 1 && !isPair) {
      for (const link of [...this.topology.links.values()]) {
        const next = this.topology.nodes.get(link.to);
        if (link.from === from && next?.kind !== source.kind) this.topology.links.delete(link.id);
      }
    }
    const id = this.nextId++;
    this.topology.links.set(id, { id, from, to });
    this.topology.rebuild();
    this.tapes.tidy();
    return OK;
  }

  /** Several at once, so that a tape can lose one of its arrows and keep the others. */
  unlinkAll(linkIds: readonly number[]): Result {
    const removed = linkIds.filter((id) => this.topology.links.delete(id));
    this.topology.rebuild();
    this.tapes.tidy();
    return removed.length > 0 ? OK : fail(t('No such link.'));
  }

  upgrade(id: NodeId): Result {
    const node = this.topology.nodes.get(id);
    if (!node) return fail(t('No such component.'));
    const cost = upgradeCost(node.kind, node.level);
    if (cost === null) return fail(t('Biggest machine available. Scale out instead.'));
    if (this.cash < cost) return fail(t('The upgrade costs ${cost}.', { cost }));
    this.spend(cost);
    node.level++;
    return OK;
  }

  /** Can it have a second one beside it? Only what runs code: two databases would each hold half the truth. */
  canTwin({ kind }: OpsNode): boolean {
    return COMPONENTS[kind].role === 'compute' && offeredParts(this).includes(kind);
  }

  /** Another one as new, with the same links, in the nearest free square. */
  twin(id: NodeId): Result & { id?: NodeId } {
    const model = this.topology.nodes.get(id);
    if (!model || !this.canTwin(model)) return fail(t('This cannot have a twin.'));
    const spot = nearestSpot(
      this.level,
      model.kind,
      model,
      // Not in the next square if there is a choice: names and wires need room.
      ({ x, y }) =>
        [...this.nodes].every(
          (other) => Math.max(Math.abs(other.x - x), Math.abs(other.y - y)) > 1,
        ),
    );
    const near =
      spot ?? nearestSpot(this.level, model.kind, model, ({ x, y }) => !this.nodeAt(x, y));
    if (!near) return fail(t('There is no room left for it.'));
    const links = [...this.topology.links.values()];
    const placed = this.place(model.kind, near.x, near.y);
    if (!placed.ok || placed.id === undefined) return placed;
    for (const { from, to } of links) {
      if (from === id) this.link(placed.id, to);
      // A part with a single way on keeps the one it has.
      else if (to === id && COMPONENTS[this.topology.nodes.get(from)!.kind].maxOut > 1)
        this.link(from, placed.id);
    }
    return placed;
  }

  /** Replaces a component by a better one, with the same links, and in the same place if it may stand there. */
  evolve(id: NodeId): Result {
    const node = this.topology.nodes.get(id);
    const evolution = node && this.evolutionOf(node);
    if (!evolution) return fail(t('This cannot evolve.'));
    const { into, cost } = evolution;
    if (this.cash < cost) return fail(t('Evolving costs ${cost}.', { cost }));
    // A group runs in every zone, so it leaves the zone of the server that it replaces.
    const stays = canStand(this.level, into, node).ok;
    const spot = stays
      ? node
      : nearestSpot(this.level, into, node, ({ x, y }) => !this.nodeAt(x, y));
    if (!spot) return fail(t('There is no room left between the zones.'));
    this.spend(cost);
    node.activeZone = pairStartsIn(node.y, this.level.zones);
    node.x = spot.x;
    node.y = spot.y;
    const { instances, slots } = COMPONENTS[into];
    // Start with room for everything that the old machine could hold.
    if (instances) {
      node.instances = Math.ceil(slotsOf(node) / slots[node.level - 1]!);
      node.minimum = node.instances;
    }
    node.kind = into;
    node.own = this.level.own?.includes(into) === true;
    node.name = this.newName(into);
    return OK;
  }

  /** Fast confirms a write at once. Safe waits until a copy has it. */
  setSafe(id: NodeId, safe: boolean): Result {
    const node = this.topology.nodes.get(id);
    if (!this.level.copiesLag || node?.kind !== 'db') return fail(t('This has no such switch.'));
    node.safe = safe;
    return OK;
  }

  /** Asks people to come back later when this many requests are in progress. 0 lets everybody in. */
  setCeiling(id: NodeId, ceiling: number): Result {
    const node = this.topology.nodes.get(id);
    if (!this.level.ceilings || node?.kind !== 'limiter') return fail(t('This has no ceiling.'));
    node.ceiling = Math.max(0, Math.round(ceiling));
    return OK;
  }

  /** How many servers a group keeps, and the load above which it adds more. */
  setScaling(id: NodeId, minimum: number, scaleAt: number): Result {
    const node = this.topology.nodes.get(id);
    const max = node && COMPONENTS[node.kind].instances?.[node.level - 1];
    if (!node || max === undefined) return fail(t('This does not scale by itself.'));
    const kept = Math.min(max, Math.max(1, Math.round(minimum)));
    const price = (kept - node.minimum) * KEPT_PRICE;
    if (price > this.cash)
      return fail(t('Each server that you always keep costs ${price}.', { price: KEPT_PRICE }));
    this.cash -= price;
    node.minimum = kept;
    node.scaleAt = Math.min(SCALING.highest, Math.max(SCALING.lowest, scaleAt));
    // Under traffic, servers still take their time to start or stop.
    if (this.phase === 'build') node.instances = node.minimum;
    return OK;
  }

  sell(id: NodeId): Result {
    const node = this.topology.nodes.get(id);
    if (!node || node.kind === 'internet') return fail(t('This cannot be removed.'));
    this.failRequestsAt(node, 'crash');
    this.bugs.forget(id);
    for (const link of [...this.topology.links.values()]) {
      if (link.from === id || link.to === id) this.topology.links.delete(link.id);
    }
    this.topology.nodes.delete(id);
    this.topology.rebuild();
    this.tapes.tidy();
    this.cash += refundValue(node);
    return OK;
  }

  move(id: NodeId, x: number, y: number): Result {
    const node = this.topology.nodes.get(id);
    if (!node || node.kind === 'internet') return fail(t('This cannot be moved.'));
    if (this.phase !== 'build') return fail(t('Moving is only possible between waves.'));
    if (!inBoard(x, y)) return fail(t('Outside the board.'));
    if (this.nodeAt(x, y)) return fail(t('This spot is taken.'));
    const stands = canStand(this.level, node.kind, { x, y });
    if (!stands.ok) return stands;
    node.x = x;
    node.y = y;
    return OK;
  }

  /** One click on a bug. */
  squash(nodeId: NodeId): Result {
    return this.bugs.squash(nodeId) ? OK : fail(t('No bug here.'));
  }

  startWave(): Result {
    if (this.phase !== 'build' || !this.wave) return fail(t('Traffic is already live.'));
    const cutOff = this.sources.find(({ id }) => this.topology.targets(id).length === 0);
    if (cutOff) {
      const who = this.sources.length > 1 ? cutOff.name : t('the internet');
      return fail(t('Connect {who} to something first.', { who }));
    }
    this.saved = this.checkpoint();
    this.phase = 'wave';
    this.waveTick = 0;
    this.deadEnds.clear();
    this.arrivals.startWave();
    this.diary.startWave();
    this.incidents.startWave(this.waveIndex);
    return OK;
  }

  /** The parts that the monkey unplugged in this wave. */
  get struck(): readonly string[] {
    return this.incidents.struck;
  }

  /** The error budget to play the lost wave again with. Too little of it, and not even the right design could win. */
  get secondChance(): number {
    return Math.max(this.saved?.errorBudget ?? 0, this.level.errorBudget * SECOND_CHANCE);
  }

  /** After a defeat: back to the moment before this wave, with the same board and money. */
  rewind(): Result {
    if (this.phase !== 'lost' || !this.saved) return fail(t('Nothing to go back to.'));
    this.requests.clear();
    this.refreshing = [];
    this.bugs.clear();
    this.incidents.endWave();
    this.waveTick = 0;
    this.events = [];
    const { secondChance } = this;
    this.restore(this.saved);
    this.lastWave = null;
    this.errorBudget = secondChance;
    this.phase = 'build';
    return OK;
  }

  checkpoint(): Checkpoint {
    const { cash, errorBudget, tick, totals } = this;
    return structuredClone({
      cash,
      errorBudget,
      tick,
      totals,
      nodes: [...this.nodes],
      links: [...this.topology.links.values()],
      tapes: [...this.tapes.values()],
      names: [...this.nameCounters],
    });
  }

  /** Puts the board back as it was. */
  restore(checkpoint: Checkpoint): void {
    const { nodes, links, tapes, names, totals, ...rest } = structuredClone(checkpoint);
    Object.assign(this, rest);
    Object.assign(this.totals, totals);
    this.topology.nodes.clear();
    this.topology.links.clear();
    this.tapes.restore(tapes);
    this.nameCounters.clear();
    for (const [kind, count] of names) this.nameCounters.set(kind, count);
    for (const node of nodes) {
      const source = this.sources.find(({ id }) => id === node.id);
      this.topology.nodes.set(node.id, source ? Object.assign(source, node) : node);
    }
    for (const link of links) this.topology.links.set(link.id, link);
    this.topology.rebuild();
  }

  /** Between waves: all it takes to go on later, as text. */
  save(): string {
    const { waveIndex, nextId } = this;
    const { lastStruck } = this.incidents;
    return JSON.stringify({ waveIndex, nextId, lastStruck, checkpoint: this.checkpoint() });
  }

  /** Goes on with a game of the same level that `save` wrote. */
  load(text: string): void {
    const { waveIndex, nextId, lastStruck, checkpoint } = JSON.parse(text) as {
      waveIndex: number;
      nextId: number;
      lastStruck: Zone;
      checkpoint: Checkpoint;
    };
    // JSON has no infinity: it writes endless money as null.
    this.restore({ ...checkpoint, cash: checkpoint.cash ?? Infinity });
    this.waveIndex = waveIndex;
    this.nextId = nextId;
    this.incidents.lastStruck = lastStruck;
  }

  // ------------------------------------------------------------- simulation

  step(): void {
    if (this.phase !== 'wave') return;
    this.tick++;
    this.waveTick++;
    this.incidents.update(this.wave?.incidents ?? [], this.waveTick);
    if (this.wave) {
      const due = this.arrivals.at(this.wave, this.waveTick);
      for (const spawn of due) this.spawnRequest(spawn);
    }
    this.updateNodes();
    this.announcePromotions();
    this.refresh();
    this.updateRequests();
    this.bugs.update();
    this.dispatchJobs();
    this.diary.watch();
    this.totals.peakCost = Math.max(this.totals.peakCost, this.cost);
    this.checkEnd();
  }

  private announcePromotions(): void {
    for (const node of this.nodes) {
      const promoted = this.topology.duty(node) === 'promoted';
      if (promoted && !this.promoted.has(node.id)) {
        const primary = this.topology.primaryOf(node)!;
        this.announce(
          t('{name} takes over from {primary}. It accepts writes now.', {
            name: node.name,
            primary: primary.name,
          }),
          'info',
        );
      }
      if (promoted) this.promoted.add(node.id);
      else {
        this.promoted.delete(node.id);
        // The old primary is back, and takes its job again.
        const primary = node.standsIn && this.topology.primaryOf(node);
        if (primary && primary.downTicks === 0) node.standsIn = false;
      }
    }
  }

  /** One server in so many is gone, with all that it was doing. */
  private loseInstances(group: OpsNode, oneIn: number): void {
    if (group.instances === 1) {
      this.takeDown(group, 'accident', SCALE_UP_TICKS);
      return;
    }
    const held = this.requestsAt(group);
    held.forEach((request, i) => {
      if (i % oneIn === 0) this.failRequest(request, 'crash');
    });
    this.setInstances(group, Math.floor((group.instances * (oneIn - 1)) / oneIn));
  }

  private spawnRequest({ kind, hot, cold }: Spawn): void {
    const source = this.sources[this.arrivals.region()] ?? this.internet;
    const request = this.newRequest(
      kind,
      TRAFFIC[kind].route,
      this.patienceAt(source),
      null,
      source,
    );
    if (hot && this.rng.chance(hot)) request.key = HOT_KEY;
    if (cold && this.rng.chance(cold)) request.cold = true;
    this.sendDown(source, request);
  }

  /** People who live far away are used to waiting for the trip itself. */
  private patienceAt(source: OpsNode): number {
    const ping = regionAt(this.regions, source)?.ping ?? 0;
    return PATIENCE_TICKS + ping / MS_PER_TICK;
  }

  private newRequest(
    kind: TrafficKind,
    route: Request['route'],
    patience: number,
    job: Job | null,
    source = this.internet,
  ): Request {
    const request: Request = {
      id: this.nextId++,
      kind,
      source: source.id,
      route,
      step: 0,
      key: job?.key ?? this.rng.next(),
      phase: 'service',
      returning: false,
      from: source.id,
      to: source.id,
      progress: 0,
      length: 1,
      timer: 0,
      age: job?.age ?? 0,
      patience,
      stack: [],
      tries: 0,
      cold: false,
      job,
      reconnected: false,
    };
    this.requests.set(request.id, request);
    return request;
  }

  private updateNodes(): void {
    for (const node of this.nodes) {
      if (node.downTicks > 0) {
        if (--node.downTicks === 0) {
          node.strain = 0;
          // The copy that took over was warm.
          if (!COMPONENTS[node.kind].failover) node.warmth = 0;
          this.events.push({ type: 'recover', nodeId: node.id });
        }
        continue;
      }
      node.strain = Math.max(0, node.strain - STRAIN_DECAY);
      const slots = slotsOf(node);
      const ratio = slots > 0 ? (node.busy + node.waiting.length) / slots : 0;
      node.load += (Math.min(ratio, 2) - node.load) * LOAD_SMOOTHING;
      if (node.load > SATURATED) node.stats.saturatedTicks++;
      const instances = scaled(node);
      if (instances !== node.instances) this.setInstances(node, instances);
      while (node.waiting.length > 0 && node.busy < slots) {
        const next = this.requests.get(node.waiting.shift()!);
        if (next) this.beginService(node, next);
      }
    }
  }

  private setInstances(node: OpsNode, instances: number): void {
    node.instances = instances;
    node.scaleTimer = 0;
    this.events.push({ type: 'scale', nodeId: node.id, instances });
  }

  private updateRequests(): void {
    for (const request of [...this.requests.values()]) {
      if (!this.requests.has(request.id)) continue;
      if (++request.age > request.patience) {
        this.failRequest(request, 'timeout');
        continue;
      }
      if (request.phase === 'travel') {
        request.progress += CELLS_PER_TICK;
        if (request.progress >= request.length) this.arrive(request);
      } else if (request.phase === 'service' && --request.timer <= 0) {
        const node = this.topology.nodes.get(request.to);
        if (node) this.finishService(node, request);
      }
    }
  }

  private arrive(request: Request): void {
    const node = this.topology.nodes.get(request.to);
    if (!node) {
      this.failRequest(request, 'down');
      return;
    }
    if (request.returning) {
      this.resume(node, request);
      return;
    }
    node.inbound--;
    if (node.downTicks > 0) {
      this.discard(request);
      this.recordFailure(request, node.id, 'down');
      return;
    }
    if (node.busy < slotsOf(node)) {
      this.beginService(node, request);
    } else if (node.waiting.length < COMPONENTS[node.kind].backlog * node.level) {
      request.phase = 'queued';
      node.waiting.push(request.id);
    } else {
      this.dropAt(node, request);
    }
  }

  private dropAt(node: OpsNode, request: Request): void {
    node.stats.dropped++;
    node.strain += STRAIN_PER_DROP;
    this.discard(request);
    this.recordFailure(request, node.id, 'overload');
    if (node.strain >= 100) this.crash(node, this.bugs.has(node.id) ? 'bug' : 'load');
  }

  private beginService(node: OpsNode, request: Request): void {
    node.busy++;
    request.phase = 'service';
    const op = request.route[request.step];
    request.timer = serviceTicks(node, op, this.bugs.slowdownOf(node.id));
  }

  private finishService(node: OpsNode, request: Request): void {
    const spec = COMPONENTS[node.kind];
    node.stats.served++;
    switch (spec.role) {
      case 'proxy':
        node.busy--;
        this.finishProxy(node, request);
        break;
      case 'compute':
        request.step++;
        this.resume(node, request);
        break;
      case 'queue':
        node.busy--;
        this.enqueue(node, request);
        break;
      default: {
        const op = request.route[request.step];
        if (op === 'get' || op === 'sum') node.stats.reads++;
        if (op === 'record' || op === 'tally') node.stats.writes++;
        if (op === 'put') this.confirmWrite(node, request);
        node.busy--;
        if (op === 'leak') this.breach(node);
        request.step++;
        this.sendBack(node, request);
      }
    }
  }

  private confirmWrite(db: OpsNode, { kind }: Request): void {
    db.stats.writes++;
    if (!this.level.copiesLag || db.kind !== 'db' || db.safe) return;
    const sent = db.unsent.findIndex(({ tick }) => tick > this.tick - COPY_LAG_TICKS);
    db.unsent.splice(0, sent === -1 ? db.unsent.length : sent);
    db.unsent.push({ kind, tick: this.tick });
  }

  /** A copy takes over from a dead database, without the writes that it never received. */
  private loseUnsent(db: OpsNode): void {
    const heirs = this.topology
      .liveCopies(db)
      .filter((copy) => this.zoneOf(copy) !== this.outage?.zone);
    const gone = db.unsent.filter(({ tick }) => tick > this.tick - COPY_LAG_TICKS);
    db.unsent = [];
    if (heirs.length === 0 || gone.length === 0) return;
    for (const { kind } of gone) {
      this.totals.success--;
      this.recordFailureOf(kind, db.id, 'lost');
      this.errorBudget -= TRAFFIC[kind].penalty * (BROKEN_PROMISE - 1);
    }
    this.announce(
      t('{count} confirmed writes are gone. The copy never got them.', { count: gone.length }),
      'danger',
    );
  }

  private inProgressBehind(node: OpsNode): number {
    let count = 0;
    for (const { stack } of this.requests.values()) if (stack.includes(node.id)) count++;
    return count;
  }

  /** A quick “come back later” disappoints less than a long wait for nothing, and people believe it. */
  private refuse(node: OpsNode, request: Request): void {
    this.discard(request);
    const { threat, penalty } = TRAFFIC[request.kind];
    this.recordFailureOf(request.kind, node.id, 'refused');
    if (!threat) this.errorBudget += penalty * (1 - REFUSAL);
  }

  /**
   * One attack in 50 gets through a small firewall: always the fiftieth, and never three in a row by bad
   * luck, so that a grade is earned by the design.
   */
  private stops(node: OpsNode, kind: TrafficKind): boolean {
    const missed = 1 - blockRateOf(node, kind);
    if (missed === 1) return false;
    node.slipped = (node.slipped ?? 0) + missed;
    if (node.slipped < 1) return true;
    node.slipped -= 1;
    return false;
  }

  private finishProxy(node: OpsNode, request: Request): void {
    const spec = COMPONENTS[node.kind];
    if (spec.blocks && this.stops(node, request.kind)) {
      this.requests.delete(request.id);
      this.releaseHeldSlots(request);
      this.totals.blocked++;
      this.events.push({ type: 'blocked', nodeId: node.id, kind: request.kind });
      return;
    }
    if (node.ceiling > 0 && this.inProgressBehind(node) >= node.ceiling) {
      this.refuse(node, request);
      return;
    }
    const op = request.route[request.step];
    const hitRate = op === undefined ? undefined : spec.hitRate?.[op];
    if (hitRate !== undefined && request.cold) node.stats.misses++;
    else if (hitRate !== undefined) {
      if (this.rng.chance(hitRate * node.warmth)) {
        node.stats.hits++;
        request.step++;
        this.sendBack(node, request);
        return;
      }
      node.stats.misses++;
      node.warmth = Math.min(1, node.warmth + WARMTH_PER_FILL);
    }
    this.sendDown(node, request);
  }

  /** A compute node (or origin) got control back: do the next step or answer. */
  private resume(node: OpsNode, request: Request): void {
    const { role } = COMPONENTS[node.kind];
    if (request.stack.length === 0 && role !== 'compute') {
      this.complete(node, request);
    } else if (role !== 'compute') {
      this.sendBack(node, request);
    } else if (request.step < request.route.length) {
      this.sendDown(node, request);
    } else {
      node.busy--;
      this.sendBack(node, request);
    }
  }

  private enqueue(node: OpsNode, request: Request): void {
    const capacity = COMPONENTS[node.kind].capacity?.[node.level - 1] ?? 0;
    const routes = jobsOf(request.kind);
    // Every reader of a log gets its own copy, which must not make the log look smaller.
    if (node.jobs.length >= capacity * routes.length) {
      this.dropAt(node, request);
      return;
    }
    for (const route of routes) {
      node.jobs.push({ kind: request.kind, route, key: request.key, age: 0, attempts: 0 });
    }
    request.step = request.route.length;
    this.sendBack(node, request);
  }

  private dispatchJobs(): void {
    for (const queue of this.nodes) {
      if (queue.jobs.length === 0) continue;
      for (const job of queue.jobs) job.age++;
      if (queue.own && queue.downTicks > 0) continue;
      // Each kind of job is its own topic, so slow ones never block the others.
      for (const op of new Set(queue.jobs.map(({ route }) => queuedOp(route)))) {
        for (let consumer = this.freeConsumer(queue, op); consumer;) {
          const index = queue.jobs.findIndex(({ route }) => queuedOp(route) === op);
          const [job] = index === -1 ? [] : queue.jobs.splice(index, 1);
          if (!job) break;
          const request = this.newRequest(job.kind, job.route, JOB_PATIENCE_TICKS, job);
          this.travel(queue, consumer, request);
          request.stack.push(queue.id);
          consumer = this.freeConsumer(queue, op);
        }
      }
      this.expireJobs(queue);
    }
  }

  private freeConsumer(queue: OpsNode, op: Op): OpsNode | undefined {
    if (this.incidents.stall) return undefined;
    const consumers = this.topology
      .consumersOf(queue, op)
      .filter(
        (c) => this.topology.isReady(c, op) && c.busy + c.waiting.length + c.inbound < slotsOf(c),
      );
    return consumers[queue.roundRobin++ % Math.max(1, consumers.length)];
  }

  private expireJobs(queue: OpsNode): void {
    const alive = queue.jobs.filter((job) => job.age <= JOB_PATIENCE_TICKS);
    for (let i = alive.length; i < queue.jobs.length; i++) {
      this.recordFailureOf(queue.jobs[0]!.kind, queue.id, 'timeout');
    }
    queue.jobs = alive;
  }

  private sendDown(node: OpsNode, request: Request): void {
    const target = this.topology.route(node, request);
    if (typeof target === 'string') {
      // The slot held by `node` itself is not on the stack yet.
      if (COMPONENTS[node.kind].role === 'compute') node.busy--;
      this.discard(request);
      if (target === 'noroute') this.noteDeadEnd(node, request);
      this.recordFailure(request, node.id, target);
      return;
    }
    request.stack.push(node.id);
    this.travel(node, target, request);
  }

  private noteDeadEnd(node: OpsNode, { kind, route, step, key }: Request): void {
    const op = route[step];
    if (op === undefined || TRAFFIC[kind].threat) return;
    this.deadEnds.set(`${node.id} ${op}`, { node, kind, op, key });
  }

  /** Where requests of this wave got stuck, and still would. */
  openDeadEnds(): DeadEnd[] {
    return [...this.deadEnds.values()].filter(
      ({ node, op, key }) =>
        this.topology.nodes.get(node.id) === node &&
        this.isReachable(node) &&
        this.topology.isDeadEnd(node, op, key),
    );
  }

  private travel(from: OpsNode, to: OpsNode, request: Request): void {
    request.phase = 'travel';
    request.returning = false;
    request.from = from.id;
    request.to = to.id;
    request.progress = 0;
    request.length = wireLength(this.regions, from, to);
    to.inbound++;
  }

  private sendBack(node: OpsNode, request: Request): void {
    const caller = this.topology.nodes.get(request.stack.pop() ?? -1);
    if (!caller) {
      this.complete(node, request);
      return;
    }
    request.phase = 'travel';
    request.returning = true;
    request.from = node.id;
    request.to = caller.id;
    request.progress = 0;
    request.length = wireLength(this.regions, node, caller);
  }

  private complete(node: OpsNode, request: Request): void {
    this.requests.delete(request.id);
    const { threat } = TRAFFIC[request.kind];
    if (threat || request.job) return;
    this.totals.success++;
    this.events.push({ type: 'success', nodeId: node.id, kind: request.kind });
    if (this.sources.length > 1) this.rateSpeed(node, request);
  }

  /** Late files count against the error budget even though they were answered. */
  private rateSpeed(source: OpsNode, { kind, age }: Request): void {
    if (FLOW_OF[kind] !== 'files') return;
    const late = isTooSlow(age);
    source.slow += (+late - source.slow) * SLOW_SMOOTHING;
    if (!late) return;
    this.totals.slow++;
    this.diary.late += SLOW_PENALTY;
    this.errorBudget -= SLOW_PENALTY;
    this.events.push({ type: 'slow', nodeId: source.id });
  }

  private breach(node: OpsNode): void {
    this.totals.breaches++;
    this.diary.breached += BREACH_PENALTY;
    this.errorBudget -= BREACH_PENALTY;
    this.events.push({ type: 'breach', nodeId: node.id });
  }

  // --------------------------------------------------------------- failures

  private failRequest(request: Request, reason: FailReason): void {
    const node = this.topology.nodes.get(request.to);
    if (node && request.phase === 'travel' && !request.returning) node.inbound--;
    if (node && request.phase === 'service') node.busy--;
    if (node && request.phase === 'queued') {
      node.waiting = node.waiting.filter((id) => id !== request.id);
    }
    // A response on its way back to a compute node: that slot is off the stack.
    if (node && request.returning && COMPONENTS[node.kind].role === 'compute') node.busy--;
    this.discard(request);
    if (reason === 'crash' && request.kind === 'chat' && !request.job && !request.reconnected) {
      this.reconnect(request);
      return;
    }
    this.recordFailure(request, request.to, reason);
  }

  /** Phones cut off by a crash all dial again at once: the thundering herd. */
  private reconnect({ source: id }: Request): void {
    const source = this.topology.nodes.get(id)!;
    const request = this.newRequest(
      'chat',
      TRAFFIC.chat.route,
      this.patienceAt(source),
      null,
      source,
    );
    request.reconnected = true;
    this.sendDown(source, request);
  }

  /** Removes a request and frees every slot its callers were holding. */
  private discard(request: Request): void {
    this.requests.delete(request.id);
    this.releaseHeldSlots(request);
  }

  private releaseHeldSlots(request: Request): void {
    for (const id of request.stack) {
      const holder = this.topology.nodes.get(id);
      if (holder && COMPONENTS[holder.kind].role === 'compute') holder.busy--;
    }
  }

  /** A failed request is tried again shortly after, which is one more request for a system in trouble. */
  private willRefresh(request: Request, reason: FailReason): boolean {
    if (request.job || TRAFFIC[request.kind].threat || reason === 'noroute') return false;
    if (request.tries >= (this.level.retries ?? 0)) return false;
    const at = this.tick + REFRESH_TICKS + this.rng.int(REFRESH_TICKS);
    this.refreshing.push({ at, request });
    this.events.push({ type: 'retry', nodeId: request.source });
    return true;
  }

  private refresh(): void {
    const due = this.refreshing.filter(({ at }) => at <= this.tick);
    if (due.length === 0) return;
    this.refreshing = this.refreshing.filter(({ at }) => at > this.tick);
    for (const { request: failed } of due) {
      const source = this.topology.nodes.get(failed.source)!;
      const { route } = TRAFFIC[failed.kind];
      const request = this.newRequest(failed.kind, route, this.patienceAt(source), null, source);
      const { key, cold, tries } = failed;
      Object.assign(request, { key, cold, tries: tries + 1 });
      this.sendDown(source, request);
    }
  }

  private recordFailure(request: Request, nodeId: NodeId, reason: FailReason): void {
    const { job } = request;
    if (this.willRefresh(request, reason)) return;
    if (job && job.attempts < MAX_JOB_ATTEMPTS) {
      // At-least-once delivery: failed jobs go back to their queue.
      const queue = this.topology.nodes.get(request.stack[0] ?? -1);
      if (queue && COMPONENTS[queue.kind].role === 'queue') {
        this.topology.onDuty(queue).jobs.push({ ...job, attempts: job.attempts + 1 });
        return;
      }
    }
    this.recordFailureOf(request.kind, nodeId, reason, request);
  }

  private recordFailureOf(
    kind: TrafficKind,
    nodeId: NodeId,
    reason: FailReason,
    request?: Request,
  ): void {
    const { threat, penalty } = TRAFFIC[kind];
    if (threat) return;
    this.totals.failed++;
    this.totals.failures[reason]++;
    this.errorBudget -= penalty;
    this.diary.noteFailure(nodeId, reason, { kind, points: penalty, request });
    this.events.push({ type: 'fail', nodeId, kind, reason });
  }

  private crash(node: OpsNode, fall: Fall): void {
    this.totals.crashes++;
    this.takeDown(node, fall);
  }

  /** Whose copy waits to be promoted, and for how many ticks you still sleep. */
  get waitingForYou(): { primary: OpsNode; copy: OpsNode; ticks: number } | null {
    if (!this.level.byHand || this.phase !== 'wave') return null;
    for (const primary of this.nodes) {
      if (primary.downTicks === 0 || !COMPONENTS[primary.kind].primary) continue;
      // The provider is on it already.
      if (primary.downTicks <= (COMPONENTS[primary.kind].failover ?? 0)) continue;
      const copy = this.topology.liveCopies(primary)[0];
      if (!copy || this.topology.heirOf(primary)) continue;
      const asleep = (this.wave?.asleep ?? 0) * TICKS_PER_SECOND;
      const awake = (this.fellAt.get(primary.id) ?? 0) + asleep;
      return { primary, copy, ticks: Math.max(0, awake - this.tick) };
    }
    return null;
  }

  /** You, on call: makes the copy of a dead database take its place. */
  promote(): Result {
    const call = this.waitingForYou;
    if (!call) return fail(t('Nothing waits to be promoted.'));
    if (call.ticks > 0) return fail(t('You are still asleep.'));
    call.copy.standsIn = true;
    return OK;
  }

  /** The zone where the standby of this pair can take over, if it has power. */
  private standbyZone({ kind, activeZone }: OpsNode): Zone | null {
    const other = activeZone === 'A' ? 'B' : 'A';
    return COMPONENTS[kind].failover && this.outage?.zone !== other ? other : null;
  }

  private takeDown(node: OpsNode, fall: Fall, planned = this.recoveryTicks(node)): void {
    let ticks = planned;
    // Too much work would drown the standby as well.
    const standby = fall === 'accident' && node.downTicks === 0 ? this.standbyZone(node) : null;
    if (standby) {
      ticks = COMPONENTS[node.kind].failover!;
      node.activeZone = standby;
      this.announce(t('{name} moves to its standby by itself.', { name: node.name }), 'info');
    }
    this.fellAt.set(node.id, this.tick);
    this.diary.noteFall(node, fall);
    node.downTicks = Math.max(node.downTicks, ticks);
    node.strain = 0;
    node.load = 0;
    this.events.push({ type: 'crash', nodeId: node.id });
    this.failRequestsAt(node, 'crash');
    this.loseUnsent(node);
    if (node.own) this.handOver(node);
  }

  /** Your own machine died. Its twin goes on, with all that it had. Alone, it takes its jobs with it. */
  private handOver(node: OpsNode): void {
    const jobs = node.jobs;
    const heir = this.topology.onDuty(node);
    if (heir !== node) {
      node.jobs = [];
      heir.jobs.push(...jobs);
      this.announce(
        t('{name} takes over from {other}.', { name: heir.name, other: node.name }),
        'info',
      );
      return;
    }
    this.diary.orphan = { node, jobs: jobs.length };
    if (jobs.length === 0) return;
    node.jobs = [];
    for (const { kind } of jobs) this.recordFailureOf(kind, node.id, 'lost');
    this.announce(
      t('{count} accepted jobs died with {name}. Nobody had a copy.', {
        count: jobs.length,
        name: node.name,
      }),
      'danger',
    );
  }

  private recoveryTicks(node: OpsNode): number {
    return this.isMonitored(node) ? MONITORED_DOWN_TICKS : DOWN_TICKS;
  }

  private failRequestsAt(node: OpsNode, reason: FailReason): void {
    for (const request of this.requestsAt(node)) this.failRequest(request, reason);
  }

  /** Requests in this component, or whose slot it keeps while they are elsewhere. */
  private requestsAt(node: OpsNode): Request[] {
    const holdsSlot = COMPONENTS[node.kind].role === 'compute';
    return [...this.requests.values()].filter((request) => {
      const present = request.to === node.id && (request.phase !== 'travel' || request.returning);
      return present || (holdsSlot && request.stack.includes(node.id));
    });
  }

  // ------------------------------------------------------------------- end

  private checkEnd(): void {
    if (this.errorBudget <= 0) {
      this.errorBudget = Math.max(0, this.errorBudget);
      this.finish(false);
      return;
    }
    const wave = this.wave;
    if (!wave) return;
    const overtime = this.waveTick - wave.duration * TICKS_PER_SECOND;
    if (overtime <= 0) return;
    const idle =
      this.requests.size === 0 &&
      this.refreshing.length === 0 &&
      [...this.nodes].every((n) => n.jobs.length === 0);
    if (idle || overtime > DRAIN_LIMIT_TICKS) this.endWave(wave);
  }

  /** Whoever was told “accepted” will never get what they were promised. */
  private failUnfinishedJobs(): number {
    const { unfinished } = this.totals.failures;
    for (const node of this.nodes) {
      for (const { kind } of node.jobs) this.recordFailureOf(kind, node.id, 'unfinished');
    }
    for (const { job, to } of this.requests.values()) {
      if (job) this.recordFailureOf(job.kind, to, 'unfinished');
    }
    return this.totals.failures.unfinished - unfinished;
  }

  /** The wave that cost most of the error budget, among those that were survived, and why. */
  worstWave: { name: string; spent: number; cause: Insight | null } | null = null;

  /** What the latest wave took from the error budget, as a share of all of it, and the main reason. */
  lastWave: { share: number; cause: Insight | null } | null = null;

  private noteCost({ name }: Wave): void {
    const spent = (this.saved?.errorBudget ?? this.level.errorBudget) - this.errorBudget;
    const [cause = null] = spent > 0 ? costliest(this) : [];
    this.lastWave = { share: spent / this.level.errorBudget, cause };
    if (spent > (this.worstWave?.spent ?? 0)) this.worstWave = { name, spent, cause };
  }

  private endWave(wave: Wave): void {
    const unfinished = this.failUnfinishedJobs();
    // A system that cannot reach its own data does not work, however few people noticed.
    if (this.errorBudget <= 0 || this.openDeadEnds().length > 0) {
      this.errorBudget = Math.max(0, this.errorBudget);
      this.finish(false);
      return;
    }
    this.noteCost(wave);
    this.requests.clear();
    this.refreshing = [];
    this.bugs.clear();
    this.incidents.endWave();
    for (const node of this.nodes) rest(node);
    this.cash += wave.bonus;
    this.events.push({ type: 'waveEnd', index: this.waveIndex });
    if (unfinished > 0) {
      this.announce(
        t('{count} accepted jobs were never finished. Add workers.', { count: unfinished }),
        'danger',
      );
    }
    this.waveIndex++;
    if (this.waveIndex >= this.level.waves.length) this.finish(true);
    else this.phase = 'build';
  }

  private finish(won: boolean): void {
    this.phase = won ? 'won' : 'lost';
    this.events.push({ type: 'finished', won });
  }

  // ---------------------------------------------------------------- helpers

  private announce(text: string, tone: 'info' | 'danger'): void {
    this.events.push({ type: 'announce', text, tone });
  }

  private cashShown(): number {
    return Math.max(0, Math.floor(this.cash));
  }

  private spend(amount: number): void {
    this.cash -= amount;
  }

  private addSource({ x, y }: { x: number; y: number }, name: string): OpsNode {
    const source = this.addNode('internet', x, y);
    source.name = name;
    return source;
  }

  private newName(kind: ComponentKind): string {
    const count = (this.nameCounters.get(kind) ?? 0) + 1;
    this.nameCounters.set(kind, count);
    return `${COMPONENTS[kind].short.toLowerCase()}-${count}`;
  }

  private addNode(kind: ComponentKind, x: number, y: number): OpsNode {
    const node = newNode(this.nextId++, kind, this.newName(kind), { x, y }, this.level.zones);
    node.safe = kind === 'db' && this.level.safe === true;
    node.own = this.level.own?.includes(kind) === true;
    this.topology.nodes.set(node.id, node);
    return node;
  }
}

function inBoard(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < BOARD_COLS && y < BOARD_ROWS;
}
