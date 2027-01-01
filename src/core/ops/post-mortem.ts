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
import { COMPONENTS, SATURATED, isZonal, slotsOf, upgradeCost } from './components';
import { dualWrite, lostGateways, sideDoors, unusedParts } from './flaws';
import { wireLength } from './regions';
import { isStandby } from './routing';
import { JOB_PATIENCE_TICKS, TRAFFIC } from './traffic';
import type { Blame } from './diary';
import type { OpsSim } from './sim';
import { TICKS_PER_SECOND } from './types';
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
    // Every part that was too full, or there would be one more defeat for each of them.
    .filter(({ load }, i) => i < 3 || (load > SATURATED && i < 6));
  const [cause = null] = [
    ...missingPaths(sim),
    ...diedAlone(sim),
    ...stuckRequests(sim),
    ...neverFinished(sim),
    ...costliest(sim),
    ...liveProblems(sim),
  ];
  return { wave: sim.wave?.name ?? '', cause, loads };
}

/** The machine that this level is about went down, or one that held work, and it had no twin. */
function diedAlone(sim: OpsSim): Insight[] {
  const { diary, level } = sim;
  if (!diary.orphan) return [];
  const { node, jobs } = diary.orphan;
  // A second one would fill up as well.
  if (diary.collapsed(node.id))
    return COMPONENTS[node.kind].role === 'queue' ? [slowQueue(sim, node, null)] : [];
  if (jobs === 0 && node.kind !== level.earns) return [];
  const zone = sim.zoneOf(node);
  const twins = [...sim.nodes].filter(({ id, kind }) => id !== node.id && kind === node.kind);
  const zoneFails = sim.wave?.incidents?.some(({ type }) => type === 'zoneOutage') ?? false;
  if (zone && zoneFails && twins.length > 0 && twins.every((twin) => sim.zoneOf(twin) === zone))
    return [
      {
        id: 'same-zone',
        severity: 'critical',
        nodeId: node.id,
        title: t('{name} and its double both stood in zone {zone}', { name: node.name, zone }),
        advice: t(
          'What stops a whole zone stops them together. Move one of them to the other zone, and keep its links.',
        ),
      },
    ];
  return [
    {
      id: 'alone',
      severity: 'critical',
      nodeId: node.id,
      title:
        jobs > 0
          ? t('{name} died, and {count} accepted jobs died with it', {
              name: node.name,
              count: jobs,
            })
          : t('{name} died, and nobody took over', { name: node.name }),
      advice: [
        t(
          'It is one machine, and you run it yourself. Place a second one, link the two, and give it the same links as the first. Then each has a copy of what the other holds.',
        ),
        zone && zoneFails && t('Put it in the other zone, because a whole zone can fail.'),
      ]
        .filter(Boolean)
        .join(' '),
    },
  ];
}

/** The wave is over, and a queue still holds what it accepted. */
function neverFinished(sim: OpsSim): Insight[] {
  const queue = [...sim.nodes].find((node) => node.jobs.length > 0);
  if (sim.totals.failures.unfinished === 0 || !queue) return [];
  const videos = queue.jobs.filter(({ kind }) => kind === 'upload').length;
  const isVideo = videos > queue.jobs.length / 2;
  const dark = sim.diary.worst?.blame.zone ?? null;
  if (dark && leftAlone(sim, queue, dark)) return [slowQueue(sim, queue, dark)];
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

/** The copy that did the work of a database without power, if that was too much for it. */
function tiredHeir(
  sim: OpsSim,
  queue: OpsNode,
  dark: string,
): { copy: OpsNode; primary: OpsNode } | undefined {
  return storesBehind(sim, queue)
    .filter((store) => isZonal(store) && sim.zoneOf(store) === dark)
    .flatMap((primary) =>
      sim.topology
        .targets(primary.id)
        .filter((copy) => isStandby(copy) && (sim.diary.peaks.get(copy.id) ?? 0) > SATURATED)
        .map((copy) => ({ copy, primary })),
    )[0];
}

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
export function costliest(sim: OpsSim): Insight[] {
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
    return [bugsAtLarge(sim)[0] ?? brokenBy(sim, sim.diary.infected ?? node)];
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
      'The ceiling of your rate limiter was too low, so it refused people whom your servers could have helped. Raise it: about one and a half times the slots of your servers is a good start.',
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
  if (falls.bug > points / 2) return bugsAtLarge(sim)[0] ?? brokenBy(sim, node);
  if (falls.accident > points / 2) return fallen(sim, node, false);
  if (hot > points / 3 && standsOut(sim, node)) {
    return hotRecord(
      node,
      [...sim.nodes].some(({ kind }) => kind === 'cache'),
    );
  }
  if (role === 'store')
    return standsIn(sim, node, kinds) ?? saturatedStore(sim, node, requestsIn(kinds));
  if (COMPONENTS[node.kind].runsCode) {
    const onChat = (kinds.get('chat') ?? 0) > points / 2 && sim.level.unlocked.includes('gateway');
    return onChat ? openConnections() : fullServer(sim, node, kinds);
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

const FAR_TOO_FULL = 1.5;

/** A place is held until the answer is back, so a full server may have little to do itself. */
function fullServer(sim: OpsSim, node: OpsNode, kinds: Blame['kinds']): Insight {
  const full = saturatedServer(sim, node);
  if (full.id === 'flood') return full;
  const orphaned = carriesForAnother(sim, node, full);
  if (orphaned) return orphaned;
  if (!sim.diary.mostlyWaited(node.id)) return full;
  const peakOf = ({ id }: OpsNode) => sim.diary.peaks.get(id) ?? 0;
  const slowest = sim.topology
    .targets(node.id)
    .filter((store) => COMPONENTS[store.kind].role === 'store' && peakOf(store) > SATURATED)
    .sort((a, b) => peakOf(b) - peakOf(a))[0];
  // More servers would only ask that store for more.
  if (slowest) {
    return {
      ...saturatedStore(sim, slowest, requestsIn(kinds)),
      title: t('{store} was too slow, and {name} filled up waiting for it', {
        store: slowest.name,
        name: node.name,
      }),
    };
  }
  // Twice as many as it can take: the length of the wires is a detail by now.
  if (peakOf(node) > FAR_TOO_FULL) return full;
  return {
    ...full,
    advice: answersComeFar(sim, node)
      ? t(
          '{advice} Its answers also come a long way, and it keeps a slot until they are back. Shorter wires would free some.',
          { advice: full.advice },
        )
      : t(
          '{advice} Most of its slots were waiting for other parts, so faster answers would free them too.',
          { advice: full.advice },
        ),
  };
}

/** Its twin died, as machines do, and the work of two was too much for it. */
function carriesForAnother(sim: OpsSim, node: OpsNode, full: Insight): Insight | null {
  const lost = [...sim.nodes].find(
    ({ id, kind }) => id !== node.id && kind === node.kind && sim.diary.hadAccident(id),
  );
  if (!lost) return null;
  return {
    ...full,
    title: t('{lost} died, and {name} could not carry its work as well', {
      lost: lost.name,
      name: node.name,
    }),
    advice: t(
      'Plan for the day when one is missing: the others must have room for everybody. One more of them, or a bigger size, gives that room.',
    ),
  };
}

/** The only store made for these questions died, and they all went to another one. */
function standsIn(sim: OpsSim, node: OpsNode, kinds: Blame['kinds']): Insight | null {
  // A copy is made for the same questions as its original.
  if (isStandby(node)) return null;
  const { service } = COMPONENTS[node.kind];
  const isMadeFor = (store: OpsNode) =>
    [...kinds.keys()].some((kind) =>
      TRAFFIC[kind].route.some(
        (op) => service[op] !== undefined && COMPONENTS[store.kind].service[op] !== undefined,
      ),
    );
  const stores = [...sim.nodes].filter(
    (store) =>
      store.kind !== node.kind && COMPONENTS[store.kind].role === 'store' && !isStandby(store),
  );
  const lost = stores.find((store) => sim.diary.hadAccident(store.id) && isMadeFor(store));
  if (!lost || stores.some((store) => store !== lost && store.kind === lost.kind)) return null;
  return {
    id: `stands-in-${node.id}`,
    severity: 'critical',
    nodeId: lost.id,
    title: t('{lost} died, and {name} had to answer in its place', {
      lost: lost.name,
      name: node.name,
    }),
    advice: t(
      'These questions are slow for it, which is why {lost} was there. Keep a second one, with the same links, so that one of them always answers.',
      { lost: lost.name },
    ),
  };
}

/** In squares, from which the way there and back takes about as long as the work. */
const FAR = 4;

function answersComeFar({ regions, topology }: OpsSim, node: OpsNode): boolean {
  const ways = topology.targets(node.id).map((to) => wireLength(regions, node, to));
  return ways.length > 0 && ways.reduce((sum, way) => sum + way, 0) / ways.length >= FAR;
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
  if (falls.accident <= points / 2 && COMPONENTS[node.kind].failover !== undefined) {
    return {
      ...about,
      title: t('{name} had too much to carry', { name: node.name }),
      advice: t(
        'Its standby takes over when a zone goes dark, and does no work before that. So it was as small with both zones as with one. Upgrade it, or let other parts take some of its work.',
      ),
    };
  }
  if (falls.accident <= points / 2) {
    return {
      ...about,
      title: t('With zone {zone} dark, {name} had too much to carry', { zone, name: node.name }),
      advice: COMPONENTS[node.kind].instances
        ? sim.level.zones === 3
          ? t('A group loses a third of its servers with a zone. {advice}', {
              advice: moreServers(sim, node),
            })
          : t('A group loses half of its servers with a zone. {advice}', {
              advice: moreServers(sim, node),
            })
        : t(
            'What is left must take all the traffic, not half of it. Upgrade it, or add more in its zone.',
          ),
    };
  }
  const home = isZonal(node) ? (sim.zoneOf(node) ?? zone) : zone;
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
        'Servers in another zone cannot help without data. Link the database to a replica over there.',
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
        'Another zone may have the data, but nobody there could answer. Put a server in it, with the same links.',
      ),
    };
  }
  const title = t('{name} went dark with zone {zone}', { zone, name: node.name });
  if (COMPONENTS[node.kind].failover !== undefined) {
    return {
      ...about,
      title: t('{name} changed over to its other zone', { name: node.name }),
      advice: t(
        'Its copy took over by itself, but that takes a few seconds, and what was waiting in it was lost. A larger one, or other parts that take some of its work, would have held fewer requests at that moment.',
      ),
    };
  }
  const isCovered =
    servers.includes(node) &&
    servers.some(
      (other) => COMPONENTS[other.kind].instances || sim.zoneOf(other) !== sim.zoneOf(node),
    );
  if (isCovered) {
    return {
      ...about,
      title,
      advice: t(
        'You had servers in another zone, and that saved you: only the requests inside this one were lost. Servers with room to spare hold fewer of them, and can carry everybody for a while.',
      ),
    };
  }
  return {
    ...about,
    title,
    advice: t(
      'Requests on their way through it were lost. Keep a twin in another zone, with the same links, so that fewer depend on this one.',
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

function brokenBy(sim: OpsSim, node: OpsNode): Insight {
  return {
    id: 'bugs',
    severity: 'critical',
    nodeId: node.id,
    title: t('A bug took {name} down', { name: node.name }),
    advice: sim.isMonitored(node)
      ? afterRollback(sim, node)
      : [...sim.nodes].some(({ kind }) => kind === 'monitor')
        ? t(
            'Your monitoring did not reach it. Move it closer, and it rolls back by itself. Spare servers give it the time.',
          )
        : t(
            'Click a bug three times to roll back, or place monitoring nearby to do it for you. Spare servers give you the time.',
          ),
  };
}

/** Monitoring did its work. What is still lost is what the server held when it fell. */
function afterRollback(sim: OpsSim, node: OpsNode): string {
  const peakOf = ({ id }: OpsNode) => sim.diary.peaks.get(id) ?? 0;
  const [store] = [...sim.nodes]
    .filter((other) => COMPONENTS[other.kind].role === 'store' && peakOf(other) > SATURATED)
    .sort((a, b) => peakOf(b) - peakOf(a));
  if (store) {
    return t(
      'Monitoring rolled it back, but the requests inside the server were lost. Many were waiting there for {store}, which was {load}% full. Make room in {store} first: then servers hold fewer requests.',
      { store: store.name, load: Math.round(peakOf(store) * 100) },
    );
  }
  const count = [...sim.nodes].filter(({ kind }) => kind === node.kind).length;
  if (node.kind !== 'server' || count < 2) {
    return t(
      'Monitoring rolled it back, and only the requests inside the server were lost. More servers hold fewer requests each, so each fall costs less. Clicking the bug wins a few seconds.',
    );
  }
  return t(
    'Monitoring rolled it back, and only the requests inside the server were lost. With {count} servers, each holds about {share}% of them. With {more}, it would be {less}%.',
    {
      count,
      share: Math.round(100 / count),
      more: count + 2,
      less: Math.round(100 / (count + 2)),
    },
  );
}

/** Were all its workers in the zone that went dark? */
function leftAlone(sim: OpsSim, queue: OpsNode, dark: string): boolean {
  const workers = sim.topology.targets(queue.id);
  return (
    workers.length > 0 && workers.every((worker) => isZonal(worker) && sim.zoneOf(worker) === dark)
  );
}

/** Work comes in faster than it is done. Workers can be too few, or the store behind them too slow. */
function slowQueue(sim: OpsSim, node: OpsNode, dark: string | null): Insight {
  const { diary } = sim;
  const full = fullStoreBehind(sim, node);
  const about = { id: `queue-${node.id}`, severity: 'critical', nodeId: node.id } as const;
  if (dark && leftAlone(sim, node, dark)) {
    return {
      ...about,
      title: t('Zone {zone} was dark, and nobody was left to empty {name}', {
        zone: dark,
        name: node.name,
      }),
      advice: t('A worker lives in one zone, and goes dark with it. Keep workers in at least two.'),
    };
  }
  const heir = dark ? tiredHeir(sim, node, dark) : undefined;
  if (heir) {
    return {
      ...about,
      nodeId: heir.copy.id,
      title: t('{copy} took over from {primary}, and could not keep up', {
        copy: heir.copy.name,
        primary: heir.primary.name,
      }),
      advice: t(
        'Zone {zone} was dark, and the work waited in {queue}. A copy that may have to replace the original must be as strong: upgrade it as well.',
        { zone: dark!, queue: node.name },
      ),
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
      advice:
        (diary.peaks.get(node.id) ?? 0) > SATURATED
          ? t(
              '{name} had no place left and refused work, and {store} was {load}% full. If the peak is short, a bigger queue can hold it. If not, upgrade {store}, or let other parts take some of its work. More workers would only ask it for more.',
              {
                name: node.name,
                store: full.name,
                load: Math.round((diary.peaks.get(full.id) ?? 0) * 100),
              },
            )
          : t(
              'More workers would only ask it for more. Upgrade it, or let other parts take some of its work. If the peak is short, a bigger queue can hold it.',
            ),
    };
  }
  if ((diary.peaks.get(node.id) ?? 0) <= SATURATED)
    return {
      ...about,
      title: t('Work waited too long in {name}', { name: node.name }),
      advice: t(
        'It came in faster than it was done, and a job is given up after {seconds} s in line. Add or upgrade the workers behind it. A bigger queue would not help: it was not full.',
        { seconds: JOB_PATIENCE_TICKS / TICKS_PER_SECOND },
      ),
    };
  return {
    ...about,
    title: t('{name} was full', { name: node.name }),
    advice: t(
      'It came in faster than it was done. Add or upgrade the workers behind it. A bigger queue only holds a longer line, which can be enough for a short peak.',
    ),
  };
}
