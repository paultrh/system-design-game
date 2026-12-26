import { t } from '../shared/i18n';
import {
  bugsAtLarge,
  fallen,
  farFiles,
  hotRecord,
  incompleteStores,
  liveProblems,
  missingPaths,
  moreServers,
  outgrowsOneDatabase,
  openConnections,
  outsideTrouble,
  saturatedServer,
  saturatedStore,
  stuckRequests,
} from './advisor';
import type { Insight } from './advisor';
import { COMPONENTS, SATURATED, slotsOf, upgradeCost } from './components';
import { dualWrite, lostGateways, sideDoors, unusedParts } from './flaws';
import { TRAFFIC } from './traffic';
import type { Blame } from './diary';
import type { OpsSim } from './sim';
import type { OpsNode, TrafficKind } from './types';

/** Load from which one shard may be called hot. */
const HOT = 0.75;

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
  const videos = queue.jobs.filter(({ kind }) => kind === 'upload').length;
  const isVideo = videos > queue.jobs.length / 2;
  if (!isVideo && needsShards(sim, queue)) return [neverEmpties(queue)];
  return [
    {
      id: 'unfinished',
      severity: 'critical',
      nodeId: queue.id,
      title: t('{count} accepted jobs were never finished', { count: queue.jobs.length }),
      advice: isVideo
        ? t(
            'The queue said “accepted”, and that is a promise. Most of what waits is video: add or upgrade transcoders.',
          )
        : t(
            'The queue said “accepted”, and that is a promise. Add or upgrade workers, and check that the database behind them can keep up.',
          ),
    },
  ];
}

/** Where the consumers of this queue put their work. */
const storesBehind = ({ topology }: OpsSim, queue: OpsNode) =>
  topology
    .targets(queue.id)
    .flatMap((worker) => topology.targets(worker.id))
    .filter(({ kind }) => COMPONENTS[kind].role === 'store');

/** A store that the consumers of this queue wait for. */
const fullStoreBehind = (sim: OpsSim, queue: OpsNode) =>
  storesBehind(sim, queue).find(({ id }) => (sim.diary.peaks.get(id) ?? 0) > SATURATED);

/** Would shards help? Only against more writes than one database can take. */
function needsShards(sim: OpsSim, queue: OpsNode): boolean {
  const isLimit = ({ kind, level }: OpsNode) =>
    COMPONENTS[kind].primary === true && upgradeCost(kind, level) === null;
  return (
    outgrowsOneDatabase(sim) &&
    sim.level.unlocked.includes('shard') &&
    ![...sim.nodes].some(({ kind }) => kind === 'shard') &&
    (fullStoreBehind(sim, queue) !== undefined || storesBehind(sim, queue).some(isLimit))
  );
}

function neverEmpties(queue: OpsNode): Insight {
  return {
    id: 'unfinished',
    severity: 'critical',
    nodeId: queue.id,
    title: t('{name} never emptied', { name: queue.name }),
    advice: t(
      'A queue helps with a peak. When work never stops coming, the line only grows, and one database can only store so much. Split the writes over shards.',
    ),
  };
}

/** Whatever took most of the error budget during this wave. */
function costliest(sim: OpsSim): Insight[] {
  const { worst, late, breached, failed, buggy, refused, unconfirmed, careful } = sim.diary;
  if (refused > Math.max(late, failed, breached)) return [ceilingTooLow(sim)];
  if (breached > Math.max(late, failed)) return [sideDoors(sim, 'waf')[0] ?? breach()];
  if (late > failed) {
    const far = farFiles(sim, () => true);
    if (far.length > 0) return far;
  }
  const outside = outsideTrouble(sim).filter(({ severity }) => severity === 'critical');
  if (outside.length > 0) return outside;
  const node = [...sim.nodes].find(({ id }) => id === worst?.id);
  if (!node || !worst) return [];
  if (buggy > 0 && buggy >= failed / 2)
    return [bugsAtLarge(sim)[0] ?? brokenBy(sim.diary.infected ?? node)];
  if (careful && unconfirmed > failed / 2) return [refusedWrites(careful)];
  return [...inTheDrawing(sim, worst.blame), blamed(sim, node, worst.blame)];
}

/** Flaws of the design that explain a failure better than the part where it showed. */
function inTheDrawing(sim: OpsSim, { zone }: Blame): Insight[] {
  return [
    ...incompleteStores(sim),
    ...unusedParts(sim),
    ...dualWrite(sim),
    ...(zone ? lostGateways(sim, zone) : []),
    ...hotShards(sim),
  ];
}

/** Everybody wanted one record, and nothing on the board keeps copies of it. */
function hotShards(sim: OpsSim): Insight[] {
  const isHot = sim.wave?.spawns.some(({ hot = 0 }) => hot > 0);
  const nodes = [...sim.nodes];
  if (!isHot || nodes.some(({ kind }) => kind === 'cache')) return [];
  const peakOf = ({ id }: OpsNode) => sim.diary.peaks.get(id) ?? 0;
  const [hottest] = nodes
    .filter((node) => sim.topology.shardsWith(node).length > 1 && peakOf(node) > HOT)
    .sort((a, b) => peakOf(b) - peakOf(a));
  return hottest ? [hotRecord(hottest)] : [];
}

function refusedWrites(node: OpsNode): Insight {
  return {
    id: `alone-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} refused writes, because no copy was up', { name: node.name }),
    advice: t(
      'It is set to Safe, so a copy must confirm each write. Keep two copies, in different zones: one can go, and the other still confirms.',
    ),
  };
}

function ceilingTooLow({ totals }: OpsSim): Insight {
  return {
    id: 'ceiling',
    severity: 'critical',
    title: t('{count} people were sent away', { count: totals.failures.refused }),
    advice: t(
      'The ceiling of your rate limiter was too low, so it refused people whom your servers could have helped. Raise it: about twice the slots of your servers is a good start.',
    ),
  };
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
  if (role === 'queue' && falls.accident <= points / 2) return slowQueue(sim, node, zone);
  if (zone && dark > points / 2) return inTheDark(sim, node, blame, zone);
  if (falls.bug > points / 2) return bugsAtLarge(sim)[0] ?? brokenBy(node);
  if (falls.accident > points / 2) return fallen(sim, node, false);
  if (hot > points / 3 && standsOut(sim, node)) {
    return hotRecord(node);
  }
  if (role === 'store') return saturatedStore(sim, node, requestsIn(kinds));
  if (COMPONENTS[node.kind].runsCode) {
    const onChat = (kinds.get('chat') ?? 0) > points / 2 && sim.level.unlocked.includes('gateway');
    return onChat ? openConnections() : fullServer(sim, node);
  }
  if (convertsWhilePeopleWait(sim, node)) return noQueue(node);
  return {
    id: `full-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} was full', { name: node.name }),
    advice: readsBots(sim, node)
      ? t(
          'It read every request of the bots. Put the rate limiter in front of it: counting is much faster than reading.',
        )
      : t('Upgrade it, or share its work with a second one.'),
  };
}

/** A lost write costs more points than a lost read, but it is one request as well. */
const requestsIn = (kinds: Blame['kinds']) => (kind: TrafficKind) =>
  (kinds.get(kind) ?? 0) / (TRAFFIC[kind].penalty || 1);

function convertsWhilePeopleWait({ level, topology, nodes }: OpsSim, node: OpsNode): boolean {
  return (
    node.kind === 'transcoder' &&
    level.unlocked.includes('queue') &&
    [...nodes].some(({ id, kind }) => COMPONENTS[kind].runsCode && topology.hasLink(id, node.id))
  );
}

function noQueue({ id, name }: OpsNode): Insight {
  return {
    id: `full-${id}`,
    severity: 'critical',
    nodeId: id,
    title: t('Everybody waited for {name}', { name }),
    advice: t(
      'A conversion takes long, and nobody has to wait for it. Put a queue between the servers and the transcoders.',
    ),
  };
}

/** A firewall that gets a flood first hand, although a limiter is for sale. */
function readsBots({ wave, level, topology }: OpsSim, { id, kind }: OpsNode): boolean {
  return (
    kind === 'waf' &&
    level.unlocked.includes('limiter') &&
    (wave?.spawns.some((spawn) => spawn.kind === 'flood') ?? false) &&
    ![...topology.links.values()].some(
      ({ from, to }) => to === id && topology.nodes.get(from)?.kind === 'limiter',
    )
  );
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
            advice: moreServers(sim, node),
          })
        : t(
            'What is left must take all the traffic, not half of it. Upgrade it, or add more in its zone.',
          ),
    };
  }
  const home = COMPONENTS[node.kind].zonal ? (sim.zoneOf(node) ?? zone) : zone;
  if (!COMPONENTS[node.kind].primary) return noTwin(sim, node, home);
  const copies = sim.topology.targets(node.id).filter((copy) => sim.topology.duty(copy) !== null);
  if (node.kind === 'db' && copies.length === 0) {
    return {
      ...about,
      title: t('Zone {zone} was dark, and nothing outside it had the data of {name}', {
        zone: home,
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
  if (sim.level.byHand && copies.length > 0) {
    return {
      ...about,
      title: t('{name} went dark, and its copy waited for somebody to promote it', {
        name: node.name,
      }),
      advice: t(
        'The data was safe, but nobody could write until you were there. Whoever sleeps is slow. Turn it into a managed database, which changes over by itself.',
      ),
    };
  }
  return noTwin(sim, node, home);
}

/** It went dark with its zone. Was there anybody to carry on? */
function noTwin(sim: OpsSim, node: OpsNode, zone: string): Insight {
  const about = { id: 'outage', severity: 'critical', nodeId: node.id } as const;
  const servers = [...sim.nodes].filter(({ kind }) => COMPONENTS[kind].runsCode);
  const isAlone = servers.every(
    (server) => !COMPONENTS[server.kind].instances && sim.zoneOf(server) === zone,
  );
  if (servers.includes(node) && isAlone) {
    return {
      ...about,
      title: t('Zone {zone} was dark, and all your servers were in it', { zone }),
      advice: t(
        'The other zone may have the data, but nobody there could answer. Put a server in it, with the same links.',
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

function brokenBy(node: OpsNode): Insight {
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
function slowQueue(sim: OpsSim, node: OpsNode, dark: string | null): Insight {
  const { topology, diary } = sim;
  const full = fullStoreBehind(sim, node);
  const about = { id: `queue-${node.id}`, severity: 'critical', nodeId: node.id } as const;
  const workers = topology.targets(node.id);
  if (dark && workers.length > 0 && workers.every((worker) => sim.zoneOf(worker) === dark)) {
    return {
      ...about,
      title: t('Zone {zone} was dark, and nobody was left to empty {name}', {
        zone: dark,
        name: node.name,
      }),
      advice: t('The queue lives in both zones, but a worker lives in one. Keep one in each zone.'),
    };
  }
  if (needsShards(sim, node)) return neverEmpties(node);
  if (full) {
    return {
      ...about,
      nodeId: full.id,
      title: t('Work waited in {name}, because {store} could not keep up', {
        name: node.name,
        store: full.name,
      }),
      advice: t(
        'More workers would only ask it for more. Upgrade it, or let other parts take some of its work. If the peak is short, a bigger queue can hold it.',
      ),
    };
  }
  return {
    ...about,
    title:
      (diary.peaks.get(node.id) ?? 0) > SATURATED
        ? t('{name} was full', { name: node.name })
        : t('Work waited too long in {name}', { name: node.name }),
    advice: t(
      'It came in faster than it was done. Add or upgrade the workers behind it. A bigger queue only holds a longer line, which can be enough for a short peak.',
    ),
  };
}
