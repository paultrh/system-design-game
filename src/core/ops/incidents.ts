import { t } from '../shared/i18n';
import type { Rng } from '../shared/rng';
import { COMPONENTS, isZonal } from './components';
import type { Incident, Scenario } from './level';
import { serversIn } from './regions';
import type { Topology } from './routing';
import { TICKS_PER_SECOND, zonesOf } from './types';
import type { ComponentKind, OpsNode, Zone } from './types';

/** What incidents need from the simulation that they strike. */
interface World {
  readonly level: Scenario;
  readonly topology: Topology;
  readonly totals: { outages: number };
  readonly rng: Rng;
  isReachable(node: OpsNode): boolean;
  zoneOf(node: OpsNode): Zone | null;
  announce(text: string, tone: 'info' | 'danger'): void;
  /** For as long as a repair takes, unless told otherwise. */
  takeDown(node: OpsNode, ticks?: number): void;
  loseInstances(group: OpsNode, oneIn: number): void;
  deployBugs(count: number): void;
}

/** A database or a cache stays a target when the provider runs it. */
const isTarget = (kind: ComponentKind, target: ComponentKind): boolean =>
  kind === target ||
  (COMPONENTS[target].evolvesInto === kind && COMPONENTS[kind].failover !== undefined);

/** What goes wrong without being anybody's fault: planned by the level, or by the monkey. */
export class Incidents {
  /** A zone without power. */
  outage: { zone: Zone; ticks: number } | null = null;
  /** What workers wait for at the moment. */
  stall: { who: string; ticks: number } | null = null;
  private splitTicks = 0;
  /** When the monkey strikes in this wave. */
  private strikes: number[] = [];
  lastStruck: Zone = 'A';
  /** The parts that the monkey unplugged in this wave. */
  readonly struck: string[] = [];

  constructor(private readonly world: World) {}

  startWave(index: number): void {
    this.struck.length = 0;
    this.strikes = this.world.level.monkey ? this.planStrikes(index) : [];
  }

  endWave(): void {
    this.strikes = [];
    this.outage = null;
    this.stall = null;
    this.splitTicks = 0;
    this.world.topology.split = false;
  }

  update(planned: readonly Incident[], waveTick: number): void {
    const { topology } = this.world;
    for (const incident of planned) {
      if (Math.round(incident.at * TICKS_PER_SECOND) === waveTick) this.trigger(incident);
    }
    if (this.strikes.includes(waveTick)) this.unleashMonkey();
    if (this.outage && --this.outage.ticks <= 0) {
      this.world.announce(t('Zone {zone} is back online.', { zone: this.outage.zone }), 'info');
      this.outage = null;
    }
    if (this.stall && --this.stall.ticks <= 0) {
      this.world.announce(t('{who} answers again.', { who: this.stall.who }), 'info');
      this.stall = null;
    }
    if (this.splitTicks > 0 && --this.splitTicks === 0) {
      topology.split = false;
      this.world.announce(t('The zones can reach each other again.'), 'info');
    }
  }

  private trigger(incident: Incident): void {
    const { world } = this;
    switch (incident.type) {
      case 'badDeploy':
        world.deployBugs(incident.bugs);
        world.announce(t('Bad deploy! Click the bugs to roll them back.'), 'danger');
        break;
      case 'zoneOutage':
        this.cutPower(this.struckZone(incident.zone), incident.duration * TICKS_PER_SECOND);
        break;
      case 'stall':
        this.stall = { who: incident.who, ticks: incident.duration * TICKS_PER_SECOND };
        world.announce(
          t('{who} does not answer. Workers have to wait.', { who: incident.who }),
          'danger',
        );
        break;
      case 'split':
        this.splitTicks = incident.duration * TICKS_PER_SECOND;
        world.topology.split = true;
        world.announce(t('The line between the zones is cut!'), 'danger');
        break;
      case 'crash': {
        const victim = world.rng.pick(this.victims(({ kind }) => isTarget(kind, incident.target)));
        if (victim) {
          world.announce(t('{name} died: hardware failure.', { name: victim.name }), 'danger');
          world.takeDown(victim);
        }
        break;
      }
    }
  }

  // ------------------------------------------------------------------ zones

  private cutPower(zone: Zone, ticks: number): void {
    const { world } = this;
    this.outage = { zone, ticks };
    this.lastStruck = zone;
    world.totals.outages++;
    world.announce(t('Zone {zone} lost power!', { zone }), 'danger');
    for (const node of world.topology.nodes.values()) {
      const { instances, failover } = COMPONENTS[node.kind];
      if (instances) this.cutGroup(node, zone);
      else if (failover && node.activeZone === zone) world.takeDown(node, ticks);
      else if (isZonal(node) && world.zoneOf(node) === zone) world.takeDown(node, ticks);
    }
  }

  private cutGroup(group: OpsNode, zone: Zone): void {
    const { zones } = this.world.level;
    if (this.world.zoneOf(group) === null || group.downTicks > 0) return;
    const all = zonesOf(zones);
    if (serversIn(group, zone, all, zones) > 0) this.world.loseInstances(group, all.length);
  }

  /** A group runs in every zone, so it does not tip the scale. */
  private struckZone(zone: Zone | 'busiest' | 'other'): Zone {
    const { topology, rng } = this.world;
    const zones = zonesOf(this.world.level.zones);
    if (zone === 'other') return zones[(zones.indexOf(this.lastStruck) + 1) % zones.length]!;
    // A stage may plan for a third zone that it no longer has.
    if (zone !== 'busiest' && zones.includes(zone)) return zone;
    const running = [...topology.nodes.values()].filter((node) => {
      return isZonal(node) && node.downTicks === 0 && this.world.isReachable(node);
    });
    // A copy can do the work of its database.
    const jobOf = ({ kind }: OpsNode) => (kind === 'replica' ? 'db' : kind);
    const isAlone = (node: OpsNode) =>
      !running.some(
        (other) =>
          jobOf(other) === jobOf(node) && this.world.zoneOf(other) !== this.world.zoneOf(node),
      );
    // First whatever has nobody to take over, or a crowd in one zone would protect it in the other.
    const pain = (one: Zone) => {
      const parts = running.filter((node) => this.world.zoneOf(node) === one);
      return parts.filter(isAlone).length * running.length + parts.length;
    };
    const most = Math.max(...zones.map(pain));
    const busiest = zones.filter((one) => pain(one) === most);
    return busiest.length === 1 ? busiest[0]! : rng.pick(busiest)!;
  }

  // ------------------------------------------------------------- the monkey

  /** Never in the first wave, before anybody could pay for a spare. In the last one, once in each half. */
  private planStrikes(index: number): number[] {
    const { level, rng } = this.world;
    if (index === 0 && level.waves.length > 1) return [];
    const { duration } = level.waves[index]!;
    const at = (from: number, to: number) =>
      Math.round((from + rng.next() * (to - from)) * duration * TICKS_PER_SECOND);
    const isLast = index === level.waves.length - 1;
    return isLast ? [at(0.2, 0.4), at(0.6, 0.8)] : [at(0.25, 0.75)];
  }

  private unleashMonkey(): void {
    const { world } = this;
    const victim = world.rng.pick(this.victims((node) => this.canHaveSpare(node)));
    if (!victim) return;
    this.struck.push(victim.name);
    if (COMPONENTS[victim.kind].instances) {
      world.announce(t('The monkey unplugged half of {name}.', { name: victim.name }), 'danger');
      world.loseInstances(victim, 2);
      return;
    }
    world.announce(t('The monkey unplugged {name}!', { name: victim.name }), 'danger');
    world.takeDown(victim);
  }

  /** The monkey is cruel but fair: it only breaks what this level lets players double. */
  private canHaveSpare({ kind, own }: OpsNode): boolean {
    const { unlocked, earns } = this.world.level;
    // Nobody has heard of twins yet when they earn the balancer, and a CDN has none.
    if (own) return kind === earns && !['cdn', 'lb'].includes(kind) && unlocked.includes(kind);
    if (kind === 'db') return unlocked.includes('replica');
    if (kind === 'server') return unlocked.includes('server') && unlocked.includes('lb');
    if (COMPONENTS[kind].instances || COMPONENTS[kind].failover) return true;
    return COMPONENTS[kind].zonal && unlocked.includes(kind);
  }

  /** Bad luck finds what matters: a loose part would make a cheap lightning rod. */
  private victims(fits: (node: OpsNode) => boolean): OpsNode[] {
    const inUse = (node: OpsNode) =>
      COMPONENTS[node.kind].role === 'passive' || this.world.isReachable(node);
    return [...this.world.topology.nodes.values()].filter(
      (node) => !node.downTicks && fits(node) && inUse(node),
    );
  }
}
