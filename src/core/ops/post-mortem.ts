import { t } from '../shared/i18n';
import {
  bugsAtLarge,
  fallen,
  farFiles,
  hotRecord,
  liveProblems,
  missingPaths,
  moreServers,
  openConnections,
  outsideTrouble,
  saturatedServer,
  saturatedStore,
  slowQuery,
  stuckRequests,
} from './advisor';
import type { Insight } from './advisor';
import { COMPONENTS, SATURATED, slotsOf } from './components';
import type { Blame } from './diary';
import type { OpsSim } from './sim';
import type { OpsNode } from './types';

export interface PostMortem {
  wave: string;
  /** What to fix first. */
  cause: Insight | null;
  /** The fullest parts during the wave, as a share of what they can take. */
  loads: { name: string; load: number }[];
}

/** What ended the run: where the failures began, not how the board looked at the end. */
export function postMortem(sim: OpsSim): PostMortem {
  const { peaks } = sim.diary;
  const loads = [...sim.nodes]
    .filter((node) => node.kind !== 'internet' && slotsOf(node) > 0)
    .map(({ id, name }) => ({ name, load: peaks.get(id) ?? 0 }))
    .sort((a, b) => b.load - a.load)
    .slice(0, 3);
  const [cause = null] = [
    ...missingPaths(sim),
    ...stuckRequests(sim),
    ...neverFinished(sim),
    ...costliest(sim),
    ...liveProblems(sim),
  ];
  return { wave: sim.wave?.name ?? '', cause, loads };
}

/** The wave is over, and a queue still holds what it accepted. */
function neverFinished(sim: OpsSim): Insight[] {
  const queue = [...sim.nodes].find((node) => node.jobs.length > 0);
  if (sim.totals.failures.unfinished === 0 || !queue) return [];
  return [
    {
      id: 'unfinished',
      severity: 'critical',
      nodeId: queue.id,
      title: t('{count} accepted jobs were never finished', { count: queue.jobs.length }),
      advice: t(
        'The queue said “accepted”, and that is a promise. Add or upgrade workers, and check that the database behind them can keep up.',
      ),
    },
  ];
}

/** Whatever took most of the error budget during this wave. */
function costliest(sim: OpsSim): Insight[] {
  const { worst, late, breached, failed } = sim.diary;
  if (breached > Math.max(late, failed)) return [breach()];
  if (late > failed) {
    const far = farFiles(sim, () => true);
    if (far.length > 0) return far;
  }
  const outside = outsideTrouble(sim).filter(({ severity }) => severity === 'critical');
  if (outside.length > 0) return outside;
  const node = [...sim.nodes].find(({ id }) => id === worst?.id);
  return node && worst ? [blamed(sim, node, worst.blame)] : [];
}

function breach(): Insight {
  return {
    id: 'breach',
    severity: 'critical',
    title: t('Injections reached the database'),
    advice: t(
      'Put a web firewall on every way in, before the servers. It misses a few, and an upgrade misses fewer.',
    ),
  };
}

function blamed(sim: OpsSim, node: OpsNode, blame: Blame): Insight {
  const { points, falls, dark, hot, kinds, zone } = blame;
  const { role } = COMPONENTS[node.kind];
  if (role === 'queue' && falls.accident <= points / 2) return slowQueue(sim, node);
  if (zone && dark > points / 2) return inTheDark(sim, node, blame, zone);
  if (falls.bug > points / 2) return bugsAtLarge(sim)[0] ?? buggy(node);
  if (falls.accident > points / 2) return fallen(sim, node, false);
  if (hot > points / 3 && standsOut(sim, node)) {
    return hotRecord(node);
  }
  if (role === 'store')
    return saturatedStore(
      sim,
      node,
      slowQuery((kind) => kinds.get(kind) ?? 0),
    );
  if (COMPONENTS[node.kind].runsCode) {
    const onChat = (kinds.get('chat') ?? 0) > points / 2 && sim.level.unlocked.includes('gateway');
    return onChat ? openConnections() : fullServer(sim, node);
  }
  return {
    id: `full-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} was full', { name: node.name }),
    advice: t('Upgrade it, or share its work with a second one.'),
  };
}

/** A place is held until the answer is back, so a full server may have little to do itself. */
function fullServer(sim: OpsSim, node: OpsNode): Insight {
  const full = saturatedServer(sim, node);
  if (full.id === 'flood' || !sim.diary.mostlyWaited(node.id)) return full;
  return {
    ...full,
    advice: t(
      '{advice} Most of its slots were waiting for other parts, so faster answers would free them too.',
      { advice: full.advice },
    ),
  };
}

/** A shard that was at least twice as full as any other. */
function standsOut({ topology, diary }: OpsSim, node: OpsNode): boolean {
  if (!COMPONENTS[node.kind].primary) return false;
  const others = topology.shardsWith(node).filter((shard) => shard !== node);
  const peakOf = ({ id }: OpsNode) => diary.peaks.get(id) ?? 0;
  return others.length > 0 && others.every((shard) => peakOf(shard) <= peakOf(node) / 2);
}

/** A zone lost power: either something had no twin, or the twin was too small. */
function inTheDark(sim: OpsSim, node: OpsNode, { points, falls }: Blame, zone: string): Insight {
  const about = { id: 'outage', severity: 'critical', nodeId: node.id } as const;
  if (falls.accident <= points / 2) {
    return {
      ...about,
      title: t('With zone {zone} dark, {name} had too much to carry', { zone, name: node.name }),
      advice: COMPONENTS[node.kind].instances
        ? t('A group loses half of its servers with a zone. {advice}', {
            advice: moreServers(node),
          })
        : t(
            'What is left must take all the traffic, not half of it. Upgrade it, or add more in its zone.',
          ),
    };
  }
  const copies = sim.topology.targets(node.id).filter((copy) => sim.topology.duty(copy) !== null);
  if (node.kind === 'db' && copies.length === 0) {
    return {
      ...about,
      title: t('Zone {zone} was dark, and nothing outside it had the data of {name}', {
        zone,
        name: node.name,
      }),
      advice: t(
        'Servers in the other zone cannot help without data. Link the database to a replica over there.',
      ),
    };
  }
  const lost = cutOffFrom(sim, node, copies);
  if (lost) {
    return {
      ...about,
      nodeId: lost.id,
      title: t('{name} went dark, and {caller} had no way to its copy', {
        name: node.name,
        caller: lost.name,
      }),
      advice: t(
        'A copy only takes over for those who are linked to it. Link everything that uses the database to its copy as well.',
      ),
    };
  }
  return {
    ...about,
    title: t('{name} went dark with zone {zone}', { zone, name: node.name }),
    advice: t(
      'Requests on their way through it were lost. Keep a twin in the other zone, with the same links, so that fewer depend on this one.',
    ),
  };
}

/** Somebody who uses this database, and is linked to none of its copies. */
function cutOffFrom(
  { nodes, topology }: OpsSim,
  db: OpsNode,
  copies: readonly OpsNode[],
): OpsNode | undefined {
  if (copies.length === 0) return undefined;
  // A shard router finds the copies by itself.
  return [...nodes].find(({ id, kind }) => {
    const targets = topology.targets(id);
    return (
      kind !== 'shard' && targets.includes(db) && !copies.some((copy) => targets.includes(copy))
    );
  });
}

function buggy(node: OpsNode): Insight {
  return {
    id: 'bugs',
    severity: 'critical',
    nodeId: node.id,
    title: t('A bug took {name} down', { name: node.name }),
    advice: t(
      'Click a bug three times to roll back, or place monitoring nearby to do it for you. Spare servers give you the time.',
    ),
  };
}

/** Work comes in faster than it is done. Workers can be too few, or the store behind them too slow. */
function slowQueue(sim: OpsSim, node: OpsNode): Insight {
  const { topology, diary } = sim;
  const peakOf = ({ id }: OpsNode) => diary.peaks.get(id) ?? 0;
  const full = topology
    .targets(node.id)
    .flatMap((worker) => topology.targets(worker.id))
    .find((store) => COMPONENTS[store.kind].role === 'store' && peakOf(store) > SATURATED);
  const about = { id: `queue-${node.id}`, severity: 'critical', nodeId: node.id } as const;
  if (full) {
    return {
      ...about,
      nodeId: full.id,
      title: t('Work waited in {name}, because {store} could not keep up', {
        name: node.name,
        store: full.name,
      }),
      advice: t(
        'More workers would only ask it for more. Upgrade it, or let other parts take some of its work.',
      ),
    };
  }
  return {
    ...about,
    title:
      peakOf(node) > SATURATED
        ? t('{name} was full', { name: node.name })
        : t('Work waited too long in {name}', { name: node.name }),
    advice: t(
      'It came in faster than it was done. Add or upgrade the workers behind it. A bigger queue only holds a longer line, which can be enough for a short peak.',
    ),
  };
}
