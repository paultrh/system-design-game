import { t } from '../shared/i18n';
import type { Rng } from '../shared/rng';
import { COMPONENTS } from './components';
import type { Incident, Scenario } from './level';
import type { Topology } from './routing';
import { TICKS_PER_SECOND } from './types';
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
  loseInstances(group: OpsNode): void;
  deployBugs(count: number): void;
}

/** A database stays a target when the provider runs it. */
const isTarget = (kind: ComponentKind, target: ComponentKind): boolean =>
  kind === target || (target === 'db' && COMPONENTS[kind].primary === true);

/** What goes wrong without being anybody's fault: planned by the level, or by the monkey. */
export class Incidents {
  /** A zone without power. */
  outage: { zone: Zone; ticks: number } | null = null;
  /** What workers wait for at the moment. */
  stall: { who: string; ticks: number } | null = null;
  private splitTicks = 0;
  /** When the monkey strikes in this wave. */
  private strikes: number[] = [];
  private lastStruck: Zone = 'A';

  constructor(private readonly world: World) {}

  startWave(index: number): void {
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
      const { instances, zonal, failover } = COMPONENTS[node.kind];
      if (instances) this.cutGroup(node, zone);
      else if (failover && node.activeZone === zone) world.takeDown(node, ticks);
      else if (zonal && world.zoneOf(node) === zone) world.takeDown(node, ticks);
    }
  }

  /** A group is spread over both zones, unless it has a single instance: that one stands where it is drawn. */
  private cutGroup(group: OpsNode, zone: Zone): void {
    const here = this.world.zoneOf(group);
    if (here === null || group.downTicks > 0) return;
    if (group.instances > 1 || here === zone) this.world.loseInstances(group);
  }

  /** A group runs in both zones, so it does not tip the scale. */
  private struckZone(zone: Zone | 'busiest' | 'other'): Zone {
    const { topology, rng } = this.world;
    if (zone === 'other') return this.lastStruck === 'A' ? 'B' : 'A';
    if (zone !== 'busiest') return zone;
    const running = [...topology.nodes.values()].filter((node) => {
      const { zonal, instances } = COMPONENTS[node.kind];
      return zonal && !instances && node.downTicks === 0 && this.world.isReachable(node);
    });
    const inA = running.filter((node) => this.world.zoneOf(node) === 'A').length;
    const inB = running.length - inA;
    if (inA === inB) return rng.chance(0.5) ? 'A' : 'B';
    return inA > inB ? 'A' : 'B';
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
    if (COMPONENTS[victim.kind].instances) {
      world.announce(t('The monkey unplugged half of {name}.', { name: victim.name }), 'danger');
      world.loseInstances(victim);
      return;
    }
    world.announce(t('The monkey unplugged {name}!', { name: victim.name }), 'danger');
    world.takeDown(victim);
  }

  /** The monkey is cruel but fair: it only breaks what this level lets players double. */
  private canHaveSpare({ kind }: OpsNode): boolean {
    const { unlocked } = this.world.level;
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
