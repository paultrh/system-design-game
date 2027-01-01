import { inSentence, listOf, percentage, t } from '../shared/i18n';
import { OVERFULL, atFullSize, expectedLoads } from './capacity';
import { COMPONENTS, SATURATED, isZonal, slotsOf, upgradeCost } from './components';
import { sideDoors, unusedParts } from './flaws';
import { FLOW_OF } from './flows';
import { offeredParts } from './offer';
import { isTooSlow, roundTrip } from './regions';
import type { OpsSim } from './sim';
import { TRAFFIC } from './traffic';
import { TICKS_PER_SECOND } from './types';
import type { ComponentKind, NodeId, Op, OpsNode, TrafficKind } from './types';

/**
 * The on-call advisor: reads the state of the system like an engineer reads a
 * dashboard, and explains what is wrong and which pattern addresses it.
 */
export interface Insight {
  /** Stable identity, so the UI does not flicker. */
  id: string;
  severity: 'critical' | 'warning' | 'tip';
  nodeId?: NodeId;
  title: string;
  advice: string;
}

const BUSY = 0.75;
/** Share of late files at which a region starts to complain. A few misses are normal. */
export const COMPLAINS = 0.3;

const MISSING: Partial<Record<Op, string>> = {
  static: t('Connect the internet to a server.'),
  video: t('Video needs a CDN at the front door, linked to object storage.'),
  compute: t('Requests need an app server to run your code.'),
  get: t('Servers need a link to a database to answer reads.'),
  put: t('Servers need a link to a database, or to a queue whose workers reach one.'),
  blob: t('Servers need a link to object storage to keep uploaded files.'),
  hold: t('Live connections need a gateway, or an app server, behind the internet.'),
  feed: t('Servers need a database, or a timeline store that queue workers keep up to date.'),
  find: t('Servers need a link to a database, or to a search index fed by one.'),
  item: t(
    'Servers need a link to a key-value store, or to a database, to find items by their key.',
  ),
  record: t('Servers need a link to a database to store sales.'),
  tally: t('Something must count each sale: a database, or a data warehouse.'),
  sum: t('Servers need a link to a database or a data warehouse to draw reports.'),
  gather: t(
    'Servers need a link to the store where products are saved: a database, or a document store.',
  ),
  save: t('Servers need a link to a database, or to a document store, to save products.'),
  hop: t('Servers need a link to a database, or to a graph database fed by one.'),
  append: t(
    'Servers need a link to a database, or to a time-series database, to store measurements.',
  ),
  range: t(
    'A chart needs all the measurements between two moments. A database or a time-series database can find them, if every measurement is saved there. A simple key-value store finds one key at a time.',
  ),
  transcode: t(
    'Link servers to a queue, the queue to a transcoder, and the transcoder to object storage.',
  ),
};

/** Stores that would answer with holes in them, and what puts the rest there. */
const FILLED_BY: Partial<Record<ComponentKind, string>> = {
  feeds: t(
    'New posts do not all get here, so nobody reads it. Servers must send posts to a queue, and all its workers need a link to the database and to this store.',
  ),
  warehouse: t(
    'Sales do not all get here, so no report can use it. Every worker that counts sales needs a link to it, and the event log needs a link to those workers.',
  ),
  storage: t(
    'Some files are saved in another storage, so this one cannot serve them. Everything that saves files must be linked to the storage that people read from.',
  ),
  keyval: t(
    'Some servers save carts in another store, so customers would find theirs empty. Link the same servers to both stores, or keep one.',
  ),
  document: t(
    'Some servers save products in another store, so their pages would be missing here. Link all of them to this one.',
  ),
  timeseries: t(
    'Some servers save measurements in another store, so charts would have holes. Link all of them to this one.',
  ),
  shard: t(
    'A database is in use that this router does not know, so it would look for data in the wrong place. Link the router to every database.',
  ),
};

const SLOW_QUERIES = {
  find: t(
    'Searching scans every row. Link the database to a search index, and servers to the index.',
  ),
  sum: t('Each report reads every row. Let a data warehouse answer them, and feed it every sale.'),
  item: t(
    'Small items, each found by its key, fill this database. Let a key-value store keep them, and leave here what needs a real database.',
  ),
  gather: t(
    'Each product is put together from many tables. Let a document store keep products in one piece, and leave the orders here.',
  ),
  hop: t(
    'It follows friendships row by row, and starts again for each friend. Link it to a graph database, and the servers to the graph.',
  ),
  append: t(
    'Measurements never stop, and each one updates the indexes of a big table. Let a time-series database take them.',
  ),
  range: t(
    'Each chart collects measurements from all over a big table. Let a time-series database keep them in order of time, and answer the charts.',
  ),
  feed: t('Each timeline is gathered from scratch. Let queue workers fill a timeline store.'),
};

export function advise(sim: OpsSim): Insight[] {
  const waiting = sim.phase === 'build' ? shutOut(sim) : [];
  if (waiting.length > 0) return [...waiting, ...(sim.level.unwarned ? [] : forecastRisks(sim))];
  const insights: Insight[] = [
    ...halfPairs(sim),
    ...missingPaths(sim),
    ...incompleteStores(sim),
    ...unusedParts(sim),
    ...(sim.phase === 'wave' ? liveProblems(sim) : designReview(sim)),
  ];
  const order = { critical: 0, warning: 1, tip: 2 };
  return insights.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** Requests that reached a component with no way on to their data. */
export function stuckRequests(sim: OpsSim): Insight[] {
  return sim.openDeadEnds().map(({ node, op, kind }) => ({
    id: `stuck-${node.id}-${op}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} has no way to the data for: {traffic}', {
      name: node.name,
      traffic: inSentence(TRAFFIC[kind].label),
    }),
    advice: t('{advice} A wave only counts when every request can reach its data.', {
      advice: MISSING[op] ?? t('A connection is missing.'),
    }),
  }));
}

/** Stores that are linked for reading, while a part of the data goes somewhere else. */
export function incompleteStores(sim: OpsSim): Insight[] {
  return [...sim.nodes].flatMap((node) => {
    const advice = FILLED_BY[node.kind];
    if (!advice || !sim.isReachable(node) || !sim.topology.isIncomplete(node)) return [];
    return {
      id: `incomplete-${node.id}`,
      severity: 'critical' as const,
      nodeId: node.id,
      title: t('{name} does not have all the data', { name: node.name }),
      advice,
    };
  });
}

/** Users without any link. Until they have one, nothing else on the board means much. */
function shutOut({ sources, topology }: OpsSim): Insight[] {
  return sources
    .filter(({ id }) => topology.targets(id).length === 0)
    .map(({ id, name }) => ({
      id: `shut-out-${id}`,
      severity: 'critical',
      nodeId: id,
      title:
        sources.length > 1
          ? t('{name} is not connected yet', { name })
          : t('The internet is not connected yet'),
      advice: t('Drag its yellow dot to the part that should meet the visitors first.'),
    }));
}

/** Two of a kind that are linked look like a chain, but no request travels from one to the other. */
function halfPairs({ nodes, topology }: OpsSim): Insight[] {
  return [...nodes].flatMap((node) => {
    const twin = topology.twinOf(node);
    if (!twin || topology.targets(node.id).length > 0) return [];
    return {
      id: `pair-${node.id}`,
      severity: 'critical' as const,
      nodeId: node.id,
      title: t('{name} leads nowhere', { name: node.name }),
      advice: t(
        'Two of the same kind that are linked stand in for each other: when one dies, the other takes over. No request travels between them, so link {name} to what comes next as well.',
        { name: node.name },
      ),
    };
  });
}

/** Traffic announced for this wave that the current design cannot answer. */
export function missingPaths(sim: OpsSim): Insight[] {
  const insights = new Map<Op, Insight>();
  for (const kind of new Set(sim.wave?.spawns.map((s) => s.kind))) {
    if (TRAFFIC[kind].threat) continue;
    const gap = firstGap(sim, kind);
    if (!gap) continue;
    insights.set(gap.op, {
      id: `gap-${gap.op}`,
      severity: 'critical',
      nodeId: gap.node.id,
      title: t(
        gap.node.kind !== 'internet'
          ? '{name} has no way to the data for: {traffic}'
          : sim.regions.length > 0
            ? '{name} has no way in for: {traffic}'
            : 'Nothing can handle: {traffic}',
        { name: gap.node.name, traffic: inSentence(TRAFFIC[kind].label) },
      ),
      advice:
        gap.op === 'static' && sim.level.unlocked.includes('cdn')
          ? t('Connect the internet to a server, or to a CDN with storage behind it.')
          : gap.op === 'put' && !sim.level.unlocked.includes('queue')
            ? t('Servers need a link to a database to store writes.')
            : (MISSING[gap.op] ?? t('A connection is missing.')),
    });
  }
  return [...insights.values()];
}

function firstGap(sim: OpsSim, kind: TrafficKind): { op: Op; node: OpsNode } | null {
  const { topology } = sim;
  const [entry, ...rest] = TRAFFIC[kind].route;
  if (entry === undefined) return null;
  const cutOff = sim.sources.find(
    ({ id }) => !topology.targets(id).some((n) => topology.canServe(n, entry)),
  );
  if (cutOff) return { op: entry, node: cutOff };
  for (const server of reachableHosts(sim, entry)) {
    for (const op of rest) {
      if (!topology.targets(server.id).some((n) => topology.canServe(n, op))) {
        return { op, node: server };
      }
    }
  }
  return null;
}

/** Compute nodes that users can reach and that take in this kind of request. */
function reachableHosts(sim: OpsSim, entry: Op): OpsNode[] {
  return [...sim.nodes].filter(
    (node) =>
      COMPONENTS[node.kind].role === 'compute' &&
      COMPONENTS[node.kind].service[entry] !== undefined &&
      sim.isReachable(node),
  );
}

/** What goes wrong under traffic. Causes come before their symptoms. */
export function liveProblems(sim: OpsSim): Insight[] {
  const nodes = [...sim.nodes];
  return [
    ...farFiles(sim, (source) => source.slow > COMPLAINS),
    ...darkZone(sim, nodes),
    ...outsideTrouble(sim),
    ...nodes.flatMap((node) => partInTrouble(sim, node)),
    ...busyParts(sim, nodes),
    ...bugsAtLarge(sim),
  ].slice(0, 4);
}

function darkZone(sim: OpsSim, nodes: readonly OpsNode[]): Insight[] {
  if (!sim.outage) return [];
  const { zone } = sim.outage;
  const orphaned = nodes.find(
    (n) => n.kind === 'db' && n.downTicks > 0 && sim.topology.liveCopies(n).length === 0,
  );
  const what = orphaned
    ? {
        title: t('Zone {zone} is dark, and nothing outside it has the data of {name}', {
          zone,
          name: orphaned.name,
        }),
        advice: t(
          'Servers in another zone cannot help without data. Link the database to a replica over there.',
        ),
      }
    : {
        title: t('Zone {zone} is dark', { zone }),
        advice: t('Whatever runs elsewhere has to carry the load until power is back.'),
      };
  return [{ id: 'outage', severity: 'critical', ...what }];
}

/** Impatient people, providers that hang, cut lines, and what they cost. */
export function outsideTrouble(sim: OpsSim): Insight[] {
  const insights: Insight[] = [];
  if (sim.impatient > 15) {
    insights.push({
      id: 'storm',
      severity: 'critical',
      title: t('{count} people are pressing refresh', { count: sim.impatient }),
      advice: sim.level.ceilings
        ? t(
            'Each failure comes back as a new request, so the rush does not end. Let fewer people in: set a ceiling on a rate limiter in front, or lower it.',
          )
        : t('Each failure comes back as a new request, so the rush does not end.'),
    });
  }
  if (sim.stall) {
    insights.push({
      id: 'stall',
      severity: 'warning',
      title: t('{who} does not answer', { who: sim.stall.who }),
      advice: t(
        'Workers can only wait. The queue keeps the work until it is full, then new work is refused. Afterwards they must catch up.',
      ),
    });
  }
  if (sim.topology.split) {
    insights.push({
      id: 'split',
      severity: 'critical',
      title: t('The zones cannot reach each other'),
      advice: t('A copy in another zone cannot confirm writes. One in the same zone still can.'),
    });
  }
  if (sim.level.copiesLag && sim.totals.failures.lost > 0) {
    insights.push({
      id: 'lost-writes',
      severity: 'critical',
      title: t('Confirmed writes were lost'),
      advice: t(
        'The database died before a copy had them. Set it to Safe, and it will only confirm what a copy has too.',
      ),
    });
  }
  return insights;
}

function partInTrouble(sim: OpsSim, node: OpsNode): Insight[] {
  const insights: Insight[] = [];
  if (node.safe && node.downTicks === 0 && sim.topology.liveCopies(node).length === 0) {
    insights.push({
      id: `alone-${node.id}`,
      severity: 'critical',
      nodeId: node.id,
      title: t('{name} refuses writes', { name: node.name }),
      advice: t(
        'It is set to Safe, and no copy is up to confirm them. Keep two copies, in different zones.',
      ),
    });
  }
  const inDarkZone = isZonal(node) && sim.outage?.zone === sim.zoneOf(node);
  if (node.downTicks > 0 && !inDarkZone) {
    insights.push(fallen(sim, node));
  }
  if (node.jobs.length > 60) {
    insights.push({
      id: `backlog-${node.id}`,
      severity: 'warning',
      nodeId: node.id,
      title: t('{count} jobs waiting in {name}', { count: node.jobs.length, name: node.name }),
      advice: t('Fine during a peak. If it never shrinks, add consumers behind the queue.'),
    });
  }
  return insights;
}

/** Full parts. Only the cause is named, since whatever waits for it looks busy too. */
function busyParts(sim: OpsSim, nodes: readonly OpsNode[]): Insight[] {
  const insights: Insight[] = [];
  const count = (kind: TrafficKind) =>
    [...sim.requests.values()].filter((r) => r.kind === kind).length;
  const servers = nodes.filter((n) => COMPONENTS[n.kind].runsCode);
  if (count('chat') > sim.requests.size / 2 && servers.some((n) => n.load > SATURATED)) {
    insights.push(openConnections());
  }

  // A hot shard slows everybody down well before it is completely full.
  const stores = nodes.filter(
    (n) =>
      COMPONENTS[n.kind].role === 'store' &&
      (n.load > SATURATED || (n.load > HOT && hotShard(sim, n))),
  );
  for (const store of stores)
    insights.push(hotShard(sim, store) ?? saturatedStore(sim, store, count));

  const [busiest] = servers.sort((a, b) => b.load - a.load);
  if (stores.length === 0 && busiest && busiest.load > SATURATED) {
    insights.push(saturatedServer(sim, busiest));
  }
  return insights;
}

export function openConnections(): Insight {
  return {
    id: 'connections',
    severity: 'critical',
    title: t('Open connections fill your servers'),
    advice: t('Give live connections their own gateway, next to the servers.'),
  };
}

/** Traffic that some other store answers much faster than a database. */
const SLOW_KINDS: Partial<Record<TrafficKind, keyof typeof SLOW_QUERIES>> = {
  ...{ report: 'sum', cart: 'item', session: 'item', search: 'find', feed: 'feed' },
  ...{ product: 'gather', listing: 'gather', suggest: 'hop', trend: 'range', metric: 'append' },
};

/** Does anybody still ask this store for it? Another one may have taken over. */
function isAsked({ nodes, topology }: OpsSim, store: OpsNode, op: Op): boolean {
  // A cache in between passes the question on.
  const leadsThere = (from: OpsNode): boolean =>
    topology
      .candidates(from, op)
      .some((to) => to === store || (COMPONENTS[to.kind].role === 'proxy' && leadsThere(to)));
  return [...nodes].some((node) => COMPONENTS[node.kind].role === 'compute' && leadsThere(node));
}

/** The query that weighs most on a database, among those being asked. */
function slowQuery(
  sim: OpsSim,
  store: OpsNode,
  count: (kind: TrafficKind) => number,
): keyof typeof SLOW_QUERIES | null {
  const [heaviest] = (Object.entries(SLOW_KINDS) as [TrafficKind, keyof typeof SLOW_QUERIES][])
    .filter(([kind, op]) => count(kind) > 0 && isAsked(sim, store, op))
    .sort(([a], [b]) => count(b) - count(a));
  return heaviest?.[1] ?? null;
}

export function bugsAtLarge(sim: OpsSim): Insight[] {
  const { bugs, level, topology } = sim;
  if (!bugs.first) return [];
  const host = topology.nodes.get(bugs.first.nodeId);
  const isWatched = !level.unlocked.includes('monitor') || (host && sim.isMonitored(host));
  return [
    {
      id: 'bugs',
      severity: 'critical',
      nodeId: bugs.first.nodeId,
      title:
        bugs.size === 1
          ? t('1 bug in production')
          : t('{count} bugs in production', { count: bugs.size }),
      advice: isWatched
        ? t('Click the bug three times to roll back, before it spreads.')
        : [...topology.nodes.values()].some(({ kind }) => kind === 'monitor')
          ? t(
              'Click the bug three times to roll back, before it spreads. Your monitoring does not reach this part: move it closer.',
            )
          : t(
              'Click the bug three times to roll back, before it spreads. Clicking does not keep up for long: monitoring near the servers does it for you.',
            ),
    },
  ];
}

/** Regions that fetch their files from the other side of an ocean. */
export function farFiles(sim: OpsSim, suffers: (source: OpsNode) => boolean): Insight[] {
  const hasFiles = sim.wave?.spawns.some(({ kind }) => FLOW_OF[kind] === 'files');
  if (!hasFiles) return [];
  return sim.regions.flatMap((region, i) => {
    const source = sim.sources[i]!;
    const [first] = sim.topology.targets(source.id);
    if (!region.area || !first || !suffers(source)) return [];
    // A CDN in another region can still do, if that region is close enough.
    if (first.kind === 'cdn' && !isTooSlow(roundTrip(sim.regions, source, first))) return [];
    return {
      id: `far-${source.id}`,
      severity: 'warning',
      nodeId: source.id,
      title: t('{name} waits too long for files', { name: region.name }),
      advice: t(
        'They come from {ping} ms away, and each late one costs error budget. Place a CDN inside the {name} area, connect {name} to it, then connect the CDN to your storage and servers.',
        { ping: region.ping, name: region.name },
      ),
    };
  });
}

/** Down because it was asked for too much, or down for another reason: the remedies differ. */
export function fallen(sim: OpsSim, node: OpsNode, worn = node.stats.dropped > 0): Insight {
  const servers = [...sim.nodes].filter((n) => COMPONENTS[n.kind].runsCode);
  const group = COMPONENTS[node.kind].instances !== undefined;
  const alone = servers.length === 1 && servers[0] === node && !group;
  const { unlocked } = sim.level;
  return {
    id: `down-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: worn
      ? t('{name} crashed under the load', { name: node.name })
      : t('{name} is down', { name: node.name }),
    advice:
      node.own && !sim.topology.twinOf(node)
        ? t(
            'It is your own machine, and nobody takes over from it. Place a second one, and link the two.',
          )
        : alone && unlocked.includes('lb')
          ? t('It was the only server. Put a load balancer in front and add a second one.')
          : worn && group
            ? t(
                'The rush was faster than the group could grow. Upgrade it, or select it before the wave to keep more servers ready.',
              )
            : worn
              ? t(
                  'It refused requests until it fell over. Upgrade it, or share its work with a second one.',
                )
              : unlocked.includes('monitor')
                ? t('{twin} Monitoring nearby shortens recovery.', { twin: twinAdvice(sim, node) })
                : twinAdvice(sim, node),
  };
}

/** What a second one would do, or what more of them would. */
const twinAdvice = ({ nodes }: OpsSim, { kind }: OpsNode): string =>
  [...nodes].filter((node) => node.kind === kind).length > 1
    ? t('The others had to carry its share. Keep enough of them to do without one.')
    : t('A second one would keep serving.');

/** Load from which one shard may be called hot. */
const HOT = 0.75;

/** One shard is full while the others have little to do: its keys are popular, not its share large. */
function hotShard(sim: OpsSim, node: OpsNode): Insight | null {
  if (node.kind !== 'db') return null;
  const others = sim.topology.shardsWith(node).filter((shard) => shard !== node);
  if (others.length === 0 || others.some((shard) => shard.load > SATURATED / 2)) return null;
  return hotRecord(node);
}

export function hotRecord(node: OpsNode, hasCache = false): Insight {
  return {
    id: `hot-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} is full, while the other shards have little to do', { name: node.name }),
    advice: hasCache
      ? t(
          'Everybody wants the same record, and your cache did not hold them back. A cache that restarts is empty, and one that is full lets everything pass. Keep two of them.',
        )
      : t(
          'Everybody wants the same record, and a record lives on one shard. More shards will not divide it. Copies will: put a cache between the servers and the shards.',
        ),
  };
}

const canGrow = ({ kind, level }: OpsNode) => upgradeCost(kind, level) !== null;

/** Are there more writes that never pause than the biggest database can store? A queue helps with a peak, not with these. */
export function outgrowsOneDatabase({ wave }: OpsSim): boolean {
  const { slots, service } = COMPONENTS.db;
  const steady = (wave?.spawns ?? [])
    .filter(({ kind, from }) => from === undefined && TRAFFIC[kind].route.includes('put'))
    .reduce((sum, { rate }) => sum + rate, 0);
  const perSecond = (slots.at(-1)! * TICKS_PER_SECOND) / service.put!;
  return steady > perSecond;
}

/** Remedies for a full database, among the parts on sale. */
function relief(sim: OpsSim, node: OpsNode, isRead: boolean): string {
  const remedies: [ComponentKind, string][] = isRead
    ? [
        ['cache', t('add a cache in front of it')],
        ['replica', t('add a read replica')],
      ]
    : [
        ['queue', t('queue them')],
        ['shard', t('split them over shards')],
      ];
  if (!isRead && outgrowsOneDatabase(sim)) remedies.reverse();
  // One queue is enough: a second one would not make the database faster.
  const there = new Set([...sim.nodes].map(({ kind }) => kind));
  const possible = remedies.filter(
    ([kind]) => sim.level.unlocked.includes(kind) && !(kind === 'queue' && there.has(kind)),
  );
  const ways = possible.map(([, text]) => text);
  if (canGrow(node)) ways.push(t('upgrade it'));
  const advice = listOf(ways.length > 0 ? ways : [t('give it less to do')], 'or');
  return isRead
    ? t('Mostly reads: {advice}.', { advice })
    : t('Mostly writes: {advice}. Caches and replicas will not help.', { advice });
}

/** What fills it now, and not since the start of the level: a rush of orders comes after hours of reading. */
function mostlyReads({ stats }: OpsNode, count: (kind: TrafficKind) => number): boolean {
  const kinds = Object.keys(FLOW_OF) as TrafficKind[];
  const sum = (flow: 'reads' | 'writes') =>
    kinds.filter((kind) => FLOW_OF[kind] === flow).reduce((all, kind) => all + count(kind), 0);
  const [reads, writes] = [sum('reads'), sum('writes')];
  return reads + writes > 0 ? reads >= writes : stats.reads >= stats.writes;
}

export function saturatedStore(
  sim: OpsSim,
  node: OpsNode,
  /** How much of each kind of traffic made it so. */
  count: (kind: TrafficKind) => number,
): Insight {
  const slow = slowQuery(sim, node, count);
  const advice =
    (COMPONENTS[node.kind].primary || node.kind === 'replica') && slow
      ? SLOW_QUERIES[slow]
      : node.kind === 'storage'
        ? t('Put a CDN in front so most files never reach it, or upgrade it.')
        : relief(sim, node, mostlyReads(node, count));
  return {
    id: `store-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} is the bottleneck', { name: node.name }),
    advice,
  };
}

function moreGuard(sim: OpsSim): string {
  const limiters = [...sim.nodes].filter(({ kind }) => kind === 'limiter');
  if (limiters.length === 0)
    return t('Put a rate limiter near the internet so junk is refused early.');
  const hasFallen = sim.wave?.incidents?.some(
    (incident) =>
      incident.type === 'crash' &&
      incident.target === 'limiter' &&
      incident.at * TICKS_PER_SECOND <= sim.waveTick,
  );
  return hasFallen && limiters.length === 1
    ? t('Your only rate limiter died, and the bots came in. Give it a second one for company.')
    : t(
        'Your rate limiter lets a few of them through, and a few of very many is still a crowd. Upgrade it.',
      );
}

export function saturatedServer(sim: OpsSim, node: OpsNode): Insight {
  const floods = [...sim.requests.values()].filter((r) => r.kind === 'flood').length;
  if (floods > sim.requests.size / 3) {
    const [door] = sideDoors(sim, 'limiter');
    if (door) return door;
    return {
      id: 'flood',
      severity: 'critical',
      nodeId: node.id,
      title: t('Servers are busy answering bots'),
      advice: moreGuard(sim),
    };
  }
  return {
    id: `server-${node.id}`,
    severity: 'critical',
    nodeId: node.id,
    title: t('{name} has no free slots', { name: node.name }),
    advice: copiesFiles(sim, node)
      ? t(
          'Files fill it, and they are the same for everybody. Let a CDN answer them, with storage behind it.',
        )
      : moreServers(sim, node),
  };
}

/** A server that is busy with files, although a CDN is for sale. */
function copiesFiles(sim: OpsSim, { id }: OpsNode): boolean {
  if (!sim.level.unlocked.includes('cdn')) return false;
  if ([...sim.nodes].some(({ kind }) => kind === 'cdn')) return false;
  const inside = [...sim.requests.values()].filter(
    ({ to, stack }) => to === id || stack.includes(id),
  );
  return inside.filter(({ kind }) => FLOW_OF[kind] === 'files').length > inside.length / 2;
}

export function moreServers(sim: OpsSim, node: OpsNode): string {
  if (COMPONENTS[node.kind].instances) {
    // All of them were ready from the start, or all together are too few: keeping more ready is no help.
    const isTooSmall = (expectedLoads(sim).get(node.id) ?? 0) > OVERFULL;
    if (node.minimum >= atFullSize(node).instances || isTooSmall) {
      return canGrow(node)
        ? t('Even all its servers together are too few. Upgrade it, so that it may start more.')
        : offeredParts(sim).includes(node.kind)
          ? t(
              'Even all its servers together are too few. Add a second group, or give them less to wait for.',
            )
          : t(
              'Even all its servers together are too few. Give them less to wait for: a faster store behind them, or shorter wires.',
            );
    }
    if (canGrow(node)) {
      return t(
        'It is scaling up, but slowly. Select it before the wave to keep more servers ready, or upgrade it.',
      );
    }
    return offeredParts(sim).includes(node.kind)
      ? t(
          'It is the biggest on sale. Add a second group, or select it before the wave to keep more servers ready.',
        )
      : t(
          'It is the biggest on sale. Select it before the wave to keep more servers ready, or give them less to wait for.',
        );
  }
  const canShare = offeredParts(sim).includes('lb') || [...sim.nodes].some((n) => n.kind === 'lb');
  if (canGrow(node) && !canShare)
    return t('Upgrade it: a bigger server takes more visitors at once.');
  return canGrow(node)
    ? t('Add servers behind a load balancer, or upgrade this one.')
    : t('It is the biggest on sale. Add servers behind a load balancer.');
}

/** Between waves: what would hurt if it broke? */
function designReview(sim: OpsSim): Insight[] {
  const insights: Insight[] = sim.level.unwarned ? [] : forecastRisks(sim);
  for (const node of sim.nodes) {
    if (node.kind === 'internet' || node.kind === 'monitor') continue;
    if (sim.isReachable(node)) continue;
    insights.push({
      id: `orphan-${node.id}`,
      severity: 'warning',
      nodeId: node.id,
      title: t('{name} receives no traffic', { name: node.name }),
      advice: t('Nothing points to it. Drag the yellow dot of another component to it.'),
    });
  }
  return insights;
}

/** What the forecast will punish. Later acts leave this to the player. */
function forecastRisks(sim: OpsSim): Insight[] {
  const insights: Insight[] = farFiles(sim, () => true);
  const nodes = [...sim.nodes];
  insights.push(...tooSmall(sim, nodes), ...tooFewLeft(sim, nodes));
  const count = (kind: OpsNode['kind']) => nodes.filter((n) => n.kind === kind).length;
  const incidents = sim.wave?.incidents ?? [];
  const spawns = sim.wave?.spawns ?? [];
  const has = (kind: TrafficKind) => spawns.some((s) => s.kind === kind);

  if (has('inject') && count('waf') === 0) {
    insights.push({
      id: 'need-waf',
      severity: 'warning',
      title: t('Injections are expected'),
      advice: t('A web firewall between the internet and your servers stops them.'),
    });
  }
  if (has('flood') && count('limiter') === 0) {
    insights.push({
      id: 'need-limiter',
      severity: 'warning',
      title: t('A botnet is on its way'),
      advice: t('A rate limiter turns bots away before they use up your servers.'),
    });
  }
  if (incidents.some((i) => i.type === 'zoneOutage') && count('db') > 0 && count('replica') === 0) {
    insights.push({
      id: 'spof-db',
      severity: 'warning',
      title: t('Your data lives in one zone'),
      advice: t('Link the database to a replica in another zone.'),
    });
  }
  return insights;
}

/** Enough on paper, but a crowd never comes evenly. */
const JUST_FULL = 0.9;

/** An accident is announced. Would the servers that are left carry everybody? */
function tooFewLeft(sim: OpsSim, nodes: readonly OpsNode[]): Insight[] {
  const servers = nodes.filter(({ kind }) => kind === 'server');
  const loads = expectedLoads(sim);
  const slotsIn = (some: readonly OpsNode[]) => some.reduce((sum, node) => sum + slotsOf(node), 0);
  const work = servers.reduce((sum, node) => sum + (loads.get(node.id) ?? 0) * slotsOf(node), 0);
  const [biggest] = [...servers].sort((a, b) => slotsOf(b) - slotsOf(a));
  for (const incident of sim.wave?.incidents ?? []) {
    const dark = incident.type === 'zoneOutage' ? incident.zone : null;
    const dies = incident.type === 'crash' && incident.target === 'server';
    if (work === 0 || (dark === null && !dies)) continue;
    const left = servers.filter((node) =>
      dark === null ? node !== biggest : sim.zoneOf(node) !== dark,
    );
    const load = left.length === 0 ? Infinity : work / slotsIn(left);
    if (load <= JUST_FULL) continue;
    if (load <= OVERFULL)
      return [
        {
          id: 'just-enough-left',
          severity: 'tip',
          title: t('It may just hold, with nothing to spare'),
          advice: t(
            'After the accident, the servers that are left would be {load} full. That can be enough to survive, and too little for the star.',
            { load: percentage(load) },
          ),
        },
      ];
    return [
      {
        id: 'too-few-left',
        severity: 'warning',
        title:
          dark === null
            ? t('What if a server dies?')
            : t('What if zone {zone} goes dark?', { zone: dark }),
        advice:
          left.length === 0
            ? t('No server would be left to answer. Put one more where it is safe.')
            : t('The others would be {load} full. Add a server, or bigger ones.', {
                load: percentage(load),
              }),
      },
    ];
  }
  return [];
}

/** A little too full is not lost yet: some of the crowd waits in line until the peak is over. */
const MAY_HOLD = 1.3;

/** The part that the coming wave would fill first. One at a time: the next one shows when this one is solved. */
function tooSmall(sim: OpsSim, nodes: readonly OpsNode[]): Insight[] {
  const loads = expectedLoads(sim);
  const loadOf = ({ id }: OpsNode) => loads.get(id) ?? 0;
  const [fullest] = [...nodes].sort((a, b) => loadOf(b) - loadOf(a));
  if (!fullest || loadOf(fullest) <= OVERFULL) return [];
  const spawns = sim.wave?.spawns ?? [];
  const rateOf = (kind: TrafficKind) =>
    spawns.filter((spawn) => spawn.kind === kind).reduce((sum, { rate }) => sum + rate, 0);
  const isStore = COMPONENTS[fullest.kind].role === 'store';
  return [
    {
      id: `small-${fullest.id}`,
      severity: 'warning',
      nodeId: fullest.id,
      title: t('{name} will be {load} full', {
        name: fullest.name,
        load: percentage(loadOf(fullest)),
      }),
      advice: [
        loadOf(fullest) <= MAY_HOLD && t('It may just hold: for a short time, requests can wait.'),
        isStore ? saturatedStore(sim, fullest, rateOf).advice : moreServers(sim, fullest),
      ]
        .filter(Boolean)
        .join(' '),
    },
  ];
}

export type Health = 'down' | 'saturated' | 'busy' | 'ok' | 'idle';

export function healthOf(node: OpsNode): Health {
  if (node.downTicks > 0) return 'down';
  if (slotsOf(node) === 0) return 'ok';
  if (node.load > SATURATED) return 'saturated';
  if (node.load > BUSY) return 'busy';
  return node.load < 0.02 ? 'idle' : 'ok';
}
