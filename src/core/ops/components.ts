import { localised } from '../shared/i18n';
import type { ComponentKind, Flow, Op, OpsNode, TrafficKind } from './types';

/**
 * How a component treats a request once it has been serviced:
 * - `compute`: runs a step and keeps its slot while calling dependencies
 * - `proxy`: forwards, possibly answering from cache or filtering
 * - `store`: answers directly
 * - `queue`: accepts the work and answers before it is done
 * - `passive`: handles no traffic
 */
type Role = 'origin' | 'compute' | 'proxy' | 'store' | 'queue' | 'passive';

export interface ComponentSpec {
  label: string;
  short: string;
  role: Role;
  /** The traffic it exists for, which gives it its colour. `null` if it serves everything. */
  helps: Flow | null;
  /** One line for the palette. */
  tagline: string;
  /** Longer codex entry. */
  lesson: string;
  realWorld: string;
  price: number;
  /** Concurrent requests, by level. Per instance, if it has several. */
  slots: readonly number[];
  /** Requests that may wait for a slot before new ones are dropped. */
  backlog: number;
  /** Service time in ticks for each operation it performs itself. */
  service: Partial<Record<Op, number>>;
  /** Service time for merely forwarding. */
  forward?: number;
  /** Zonal components go down with their availability zone. */
  zonal: boolean;
  /** Your cloud provider runs it: what you no longer do, and what is still up to you. */
  managed?: string;
  /** Holds the truth. Its copies follow it. */
  primary?: true;
  /** Has a standby in the other zone, which takes over by itself after this many ticks. */
  failover?: number;
  maxOut: number;
  hitRate?: Partial<Record<Op, number>>;
  blocks?: Partial<Record<TrafficKind, number>>;
  /** Queues only: jobs it can hold, by level. A log counts events, however many readers it has. */
  capacity?: readonly number[];
  /** Range of effect in cells (monitoring only). */
  radius?: number;
  /** What it may be wired to. What is missing here is a design lesson. */
  calls: readonly ComponentKind[];
  /** Who else may be wired to it, so that a new part need not edit the others. */
  calledBy?: readonly ComponentKind[];
  /**
   * Who calls it in a sensible design, for the drawings on the level cards. Of
   * each group, the first one that the level has is drawn.
   */
  drawnAfter: readonly (readonly ComponentKind[])[];
  /** When several targets can do the job, the lowest rank is preferred. */
  rank?: Partial<Record<Op, number>>;
  /** Runs your code, so a bad release can break it. */
  runsCode?: true;
  /** Adds and removes instances by itself, up to this many, by level. */
  instances?: readonly number[];
  /** The part that can take its place, with the same links, once a level has taught why. */
  evolvesInto?: ComponentKind;
  /** Copies a database, and is useless without a wire from one. */
  copy?: true;
}

export const MAX_LEVEL = 3;
/** Load at which a component has nothing left to give. */
export const SATURATED = 0.95;

/** App servers can keep a connection open, but each one costs them a whole slot. */
const HOLD_TICKS = 50;
const COMPUTE_SERVICE = { static: 6, compute: 7, hold: HOLD_TICKS } as const;
/** Gathering a timeline or scanning for words is far slower than reading one row. */
const DATABASE_SERVICE = {
  get: 7,
  put: 10,
  leak: 6,
  feed: 22,
  fill: 1,
  find: 36,
  item: 10,
  record: 10,
  tally: 8,
  sum: 60,
} as const;

const COMPUTE_CALLS: readonly ComponentKind[] = [
  'cache',
  'db',
  'replica',
  'shard',
  'storage',
  'queue',
  'transcoder',
  'feeds',
  'index',
  'keyval',
];
/** Whoever may use a database may use one that the provider runs. */
const DATABASE_CALLERS: readonly ComponentKind[] = [
  'server',
  'asg',
  'cache',
  'shard',
  'worker',
  'gateway',
];
const FRONT: readonly ComponentKind[] = ['lb', 'waf', 'limiter', 'cdn', 'internet'];

/** In the order of the palette and the codex. */
export const COMPONENTS: Record<ComponentKind, ComponentSpec> = localised({
  internet: {
    label: 'Internet',
    short: 'WWW',
    role: 'origin',
    helps: null,
    tagline: 'Where your users (and attackers) come from.',
    lesson:
      'DNS turns your domain into an address. It can return several, but clients cache the answer and keep using a dead one, so one resilient entry point is the usual choice. The game allows exactly one per region.',
    realWorld: 'DNS (Route 53, Cloudflare DNS)',
    price: 0,
    slots: [9999],
    backlog: 0,
    service: {},
    zonal: false,
    maxOut: 1,
    calls: ['cdn', 'waf', 'limiter', 'lb', 'server', 'asg', 'gateway'],
    drawnAfter: [],
  },
  cdn: {
    label: 'CDN',
    short: 'CDN',
    role: 'proxy',
    helps: 'files',
    tagline: 'Serves static files and video from the edge.',
    lesson:
      'Copies of your files live in hundreds of cities near your users. Hits never touch your infrastructure, and never cross an ocean. Put it at the front door: what it cannot answer, it forwards to your origin. On a board with several regions, a CDN serves the region it stands in, so give each one its own.',
    realWorld: 'Cloudflare, Fastly, CloudFront',
    price: 150,
    slots: [80, 160, 320],
    backlog: 80,
    service: { static: 1, video: 2 },
    forward: 1,
    zonal: false,
    managed:
      'No machines to run in a hundred cities. But an old copy stays until it expires, or until you clear it.',
    maxOut: 3,
    hitRate: { static: 0.93, video: 0.92 },
    calls: ['waf', 'limiter', 'lb', 'server', 'asg', 'gateway', 'storage'],
    drawnAfter: [['internet']],
  },
  limiter: {
    label: 'Rate limiter',
    short: 'RATE',
    role: 'proxy',
    helps: 'attacks',
    tagline: 'Turns away clients that ask too much.',
    lesson:
      'Counting requests per client and refusing the excess is cheap, while serving junk is not. It works when each client is greedy. A botnet of a million polite clients also needs filtering at the edge, by a provider with more bandwidth than the attacker.',
    realWorld: 'API gateways, Envoy, token buckets in Redis',
    price: 110,
    slots: [50, 100, 200],
    backlog: 50,
    service: {},
    forward: 1,
    zonal: false,
    managed:
      'No counters to keep in step between machines. But you choose the limit, and a wrong one turns away customers.',
    maxOut: 1,
    blocks: { flood: 0.92 },
    calls: ['waf', 'lb', 'server', 'asg', 'gateway'],
    drawnAfter: [['cdn', 'internet']],
  },
  waf: {
    label: 'Web firewall',
    short: 'WAF',
    role: 'proxy',
    helps: 'attacks',
    tagline: 'Inspects requests and stops injections.',
    lesson:
      'A web application firewall reads each request and drops known attack patterns such as SQL injection. It is a safety net, not an excuse: parameterised queries remain the real fix.',
    realWorld: 'Cloudflare WAF, AWS WAF, ModSecurity',
    price: 130,
    slots: [30, 60, 120],
    backlog: 30,
    service: {},
    // It reads each request, where a limiter only counts it.
    forward: 3,
    zonal: false,
    managed:
      'No list of attacks to keep up to date. But you answer for the honest requests that it stops by mistake.',
    maxOut: 1,
    blocks: { inject: 0.98 },
    calls: ['limiter', 'lb', 'server', 'asg', 'gateway'],
    drawnAfter: [['limiter', 'cdn', 'internet']],
  },
  lb: {
    label: 'Load balancer',
    short: 'LB',
    role: 'proxy',
    helps: null,
    tagline: 'Spreads requests over healthy servers.',
    lesson:
      'One address in front, many servers behind. It sends each request to the least busy healthy server and skips dead ones, which gives you capacity and fault tolerance at once.',
    realWorld: 'NGINX, HAProxy, AWS ALB',
    price: 80,
    slots: [40, 80, 160],
    backlog: 40,
    service: {},
    forward: 1,
    zonal: false,
    managed:
      'No machine to replace at night. But the servers behind it are yours, and so is their number.',
    maxOut: 12,
    calls: ['server', 'asg', 'gateway'],
    drawnAfter: [['waf', 'limiter', 'cdn', 'internet']],
  },
  server: {
    label: 'App server',
    short: 'APP',
    role: 'compute',
    helps: null,
    tagline: 'Runs your code. Holds a slot while it waits on others.',
    lesson:
      'A server handles a limited number of requests at once. While it waits for a slow database, that slot is still taken, so a slow dependency makes the server look overloaded too.',
    realWorld: 'EC2, a VM running Node, Rails, Django, Go…',
    price: 100,
    slots: [8, 14, 24],
    backlog: 10,
    service: COMPUTE_SERVICE,
    zonal: true,
    maxOut: 8,
    calls: COMPUTE_CALLS,
    drawnAfter: [FRONT],
    rank: { hold: 1 },
    runsCode: true,
    evolvesInto: 'asg',
  },
  asg: {
    label: 'Autoscaling group',
    short: 'ASG',
    role: 'compute',
    helps: null,
    tagline: 'Adds and removes identical servers as load changes.',
    lesson:
      'Horizontal scaling on autopilot. It only works if servers are stateless, and it reacts with a delay: new instances need time to boot, so a sudden spike still hurts. Its servers are spread over the zones: when one goes dark, half of them are gone, and the rest must carry everybody until new ones have started. A group of one server is still one server.',
    realWorld: 'AWS Auto Scaling, Kubernetes HPA',
    price: 220,
    slots: [8, 8, 8],
    backlog: 16,
    service: COMPUTE_SERVICE,
    zonal: false,
    maxOut: 8,
    calls: COMPUTE_CALLS,
    drawnAfter: [FRONT],
    rank: { hold: 1 },
    runsCode: true,
    instances: [4, 7, 10],
  },
  cache: {
    label: 'Cache',
    short: 'RAM',
    role: 'proxy',
    helps: 'reads',
    tagline: 'Answers repeated reads from memory. Starts cold.',
    lesson:
      'Most reads ask for the same few things. Keeping them in memory answers in under a millisecond and spares the database. A cold cache helps nobody: it warms up as misses fill it.',
    realWorld: 'Redis, Memcached',
    price: 120,
    slots: [20, 40, 80],
    backlog: 30,
    service: { get: 1 },
    forward: 1,
    zonal: true,
    maxOut: 4,
    hitRate: { get: 0.85 },
    calls: ['db', 'replica', 'shard'],
    drawnAfter: [['server'], ['asg']],
    rank: { get: 0 },
  },
  db: {
    label: 'Database',
    short: 'SQL',
    role: 'store',
    helps: null,
    tagline: 'The source of truth. Often the first thing to break.',
    lesson:
      'You can clone servers freely because they hold no state. The primary database holds all of it, so writes cannot simply be spread around. Protect it: cache reads, queue writes, replicate, and only then shard.',
    realWorld: 'PostgreSQL, MySQL',
    price: 150,
    slots: [5, 9, 15],
    backlog: 10,
    service: DATABASE_SERVICE,
    zonal: true,
    maxOut: 4,
    calls: ['replica', 'index'],
    drawnAfter: [['shard', 'cache', 'server', 'asg'], ['worker']],
    rank: { get: 3, put: 2, feed: 3, find: 3 },
    primary: true,
    evolvesInto: 'manageddb',
  },
  manageddb: {
    label: 'Managed database',
    short: 'PAIR',
    role: 'store',
    helps: null,
    tagline: 'A database and its standby, run by your provider.',
    lesson:
      'Two databases in two zones, sold as one. Each write reaches both before it is confirmed, so it takes a little longer and nothing confirmed is lost. When the active one dies, the provider moves everybody to the standby. That takes a minute or two in real life, and nobody has to wake up. The standby answers no reads: for those, add replicas.',
    realWorld: 'Amazon RDS Multi-AZ, Google Cloud SQL with high availability',
    price: 330,
    slots: [5, 9, 15],
    backlog: 10,
    // Each write waits for the standby too.
    service: { ...DATABASE_SERVICE, put: 14 },
    zonal: false,
    managed:
      'No failover, backup or patch to do at night. But you choose the size, the tables and the queries, and you pay for two machines.',
    maxOut: 4,
    calls: ['replica', 'index'],
    calledBy: DATABASE_CALLERS,
    drawnAfter: [['shard', 'cache', 'server', 'asg'], ['worker']],
    rank: { get: 3, put: 2, feed: 3, find: 3 },
    primary: true,
    failover: 30,
  },
  replica: {
    label: 'Read replica',
    short: 'REPL',
    role: 'store',
    helps: 'reads',
    tagline: 'A live copy: serves reads, takes over if the primary dies.',
    lesson:
      'The primary streams its changes to replicas. They share the read load, and one can be promoted if the primary fails. Every write still goes through the primary, so replicas never fix a write bottleneck.',
    realWorld: 'PostgreSQL streaming replication, MySQL replicas',
    price: 130,
    slots: [5, 9, 15],
    backlog: 10,
    service: DATABASE_SERVICE,
    zonal: true,
    maxOut: 0,
    calls: [],
    drawnAfter: [['db', 'manageddb']],
    rank: { get: 1, put: 3, feed: 1, find: 1, sum: 4 },
    copy: true,
  },
  shard: {
    label: 'Shard router',
    short: 'SHRD',
    role: 'proxy',
    helps: 'writes',
    tagline: 'Splits data across several primaries by key.',
    lesson:
      'When one primary cannot absorb your writes, split the data: a hash of the user id decides which database owns each user. Each shard takes its share of writes. The price is complexity: a dead shard takes its users down with it, unless it has a replica of its own.',
    realWorld: 'Vitess, Citus, MongoDB mongos',
    price: 140,
    slots: [40, 80, 160],
    backlog: 30,
    service: {},
    forward: 1,
    zonal: false,
    maxOut: 6,
    calls: ['db'],
    drawnAfter: [['server'], ['asg']],
    rank: { get: 2, put: 1, feed: 2, find: 2, item: 2 },
  },
  storage: {
    label: 'Object storage',
    short: 'BLOB',
    role: 'store',
    helps: 'files',
    tagline: 'Cheap, endless home for files. Not a database.',
    lesson:
      'Files do not belong in a database or on a server disk. Object storage is cheap, durable and practically unlimited, but it is slower than memory, so it pairs with a CDN.',
    realWorld: 'Amazon S3, Google Cloud Storage',
    price: 90,
    slots: [14, 28, 56],
    backlog: 20,
    service: { static: 8, video: 10, blob: 10 },
    zonal: false,
    managed:
      'No disk to replace, and no space to plan. But you pay for what is stored and downloaded, and you decide who may read it.',
    maxOut: 0,
    calls: [],
    drawnAfter: [['cdn', 'server', 'asg'], ['transcoder']],
    rank: { static: 0, video: 0 },
  },
  queue: {
    label: 'Message queue',
    short: 'MQ',
    role: 'queue',
    helps: 'writes',
    tagline: 'Says “accepted” now, lets workers do it later.',
    lesson:
      'The user does not need the email sent or the video converted before the page answers. Park the work in a queue: spikes become a longer line instead of an outage, and failed jobs are retried.',
    realWorld: 'RabbitMQ, SQS',
    capacity: [200, 400, 800],
    price: 100,
    slots: [30, 60, 120],
    backlog: 30,
    service: { put: 1, transcode: 1 },
    zonal: false,
    managed:
      'No machine to repair. But a message can arrive twice, so your workers must cope with that.',
    maxOut: 6,
    calls: ['worker', 'transcoder'],
    drawnAfter: [['server'], ['asg'], ['gateway']],
    rank: { put: 0, transcode: 0 },
  },
  log: {
    label: 'Event log',
    short: 'LOG',
    role: 'queue',
    helps: 'writes',
    tagline: 'Keeps every event, for as many readers as you like.',
    lesson:
      'A queue hands each job to one worker, then forgets it. A log keeps events in order, and every reader follows along at its own pace with a bookmark of its own. One team stores orders, another counts them, and neither waits for the other. When a reader comes back after a failure, it continues where it stopped.',
    realWorld: 'Kafka, Amazon Kinesis, Pulsar',
    capacity: [1000, 2000, 4000],
    price: 130,
    slots: [40, 80, 160],
    backlog: 40,
    service: { record: 1, put: 1 },
    zonal: false,
    managed:
      'No cluster to repair. But you choose how many partitions it has, and how long it keeps events.',
    maxOut: 6,
    calls: ['worker'],
    calledBy: ['server', 'asg'],
    drawnAfter: [['server'], ['asg']],
    rank: { record: 0, put: 1 },
  },
  worker: {
    label: 'Worker',
    short: 'WORK',
    role: 'compute',
    helps: 'writes',
    tagline: 'Drains the queue at its own steady pace.',
    lesson:
      'Workers pull jobs only when they have room, so they can never be flooded. Fewer workers mean a longer queue, not more errors.',
    realWorld: 'Sidekiq, Celery, a Lambda on SQS',
    price: 80,
    slots: [6, 10, 16],
    backlog: 4,
    service: { work: 4, fanout: 9 },
    zonal: true,
    maxOut: 4,
    calls: ['db', 'replica', 'shard', 'storage', 'feeds'],
    drawnAfter: [['queue', 'log']],
  },
  transcoder: {
    label: 'Transcoder',
    short: 'GPU',
    role: 'compute',
    helps: 'writes',
    tagline: 'Converts raw video into every format. Slow and hot.',
    lesson:
      'Each upload is re-encoded into several resolutions and cut into segments. It takes far longer than a user will wait, so it must run in the background on specialised machines.',
    realWorld: 'FFmpeg fleets, AWS MediaConvert, YouTube’s VCU chips',
    price: 180,
    slots: [4, 7, 12],
    backlog: 4,
    service: { transcode: 70 },
    zonal: true,
    maxOut: 2,
    calls: ['storage'],
    drawnAfter: [['queue', 'server', 'asg']],
    rank: { transcode: 1 },
  },
  gateway: {
    label: 'Connection gateway',
    short: 'WS',
    role: 'compute',
    helps: 'live',
    tagline: 'Keeps thousands of quiet connections open at once.',
    lesson:
      'A web page asks and leaves. A chat app stays, so the server can push messages to it. An app server built to work hard on a few requests runs out of slots; a gateway does almost nothing per connection and holds a great many. It remembers who is connected, so losing one means its users must reconnect elsewhere.',
    realWorld: 'WebSocket servers in Go or Erlang, AWS API Gateway WebSockets',
    price: 170,
    slots: [70, 140, 280],
    backlog: 30,
    service: { hold: HOLD_TICKS },
    zonal: true,
    maxOut: 6,
    calls: ['queue', 'db', 'shard'],
    drawnAfter: [FRONT],
    rank: { hold: 0 },
  },
  feeds: {
    label: 'Timeline store',
    short: 'FEED',
    role: 'store',
    helps: 'reads',
    tagline: 'One ready-made list per user, kept in memory.',
    lesson:
      'Instead of gathering posts each time somebody opens the app, workers add each new post to the list of every follower. Reading becomes one quick lookup. This is fan-out on write: posting costs more so that reading costs almost nothing. It only stays fresh if workers fed by a queue write to it.',
    realWorld: 'Redis lists, as Twitter described in its timeline talks',
    price: 160,
    slots: [16, 32, 64],
    backlog: 20,
    service: { feed: 2, fill: 2 },
    zonal: true,
    maxOut: 0,
    calls: [],
    drawnAfter: [['worker', 'server', 'asg']],
    rank: { feed: 0, fill: 0 },
  },
  index: {
    label: 'Search index',
    short: 'FIND',
    role: 'store',
    helps: 'reads',
    tagline: 'Knows which records contain each word.',
    lesson:
      'An inverted index is the list at the end of a book: for each word, the pages where it appears. The database streams its changes to the index, which therefore lags a little behind. It is a copy built for one kind of question, never the source of truth.',
    realWorld: 'Elasticsearch, OpenSearch, Lucene',
    price: 160,
    slots: [10, 20, 40],
    backlog: 20,
    service: { find: 4 },
    zonal: true,
    maxOut: 0,
    calls: [],
    drawnAfter: [['db'], ['server'], ['asg']],
    rank: { find: 0 },
    copy: true,
  },
  keyval: {
    label: 'Key-value store',
    short: 'KV',
    role: 'store',
    helps: 'writes',
    tagline:
      'One item per key, at any scale. It cannot join, and rarely changes many items at once.',
    lesson:
      'If you always know the key, you do not need a database that can answer any question. A key-value store hashes the key to find the machine, so more machines mean more reads and more writes, and each item has copies in several zones. The price: no joins, and in general no transaction over many items.',
    realWorld: 'Amazon DynamoDB, Apache Cassandra, Riak',
    price: 140,
    slots: [8, 16, 32],
    backlog: 30,
    service: { item: 2 },
    zonal: false,
    managed:
      'No cluster to repair or to spread. But it finds things by their key only, and your code depends on this provider.',
    maxOut: 0,
    calls: [],
    drawnAfter: [['server'], ['asg']],
    rank: { item: 1 },
  },
  warehouse: {
    label: 'Data warehouse',
    short: 'STAT',
    role: 'store',
    helps: 'reads',
    tagline: 'Adds up millions of rows in a moment.',
    lesson:
      'A database keeps each row together, which is right for finding one order. A warehouse keeps each column together, so adding up all the prices reads the prices and nothing else. The price is slow inserts: it prefers to be fed in the background, and never holds the only copy.',
    realWorld: 'BigQuery, Snowflake, ClickHouse',
    price: 190,
    slots: [12, 24, 48],
    backlog: 24,
    service: { tally: 12, sum: 5 },
    zonal: true,
    maxOut: 0,
    calls: [],
    calledBy: ['server', 'asg', 'worker'],
    drawnAfter: [['worker'], ['server'], ['asg']],
    rank: { tally: 0, sum: 0 },
  },
  monitor: {
    label: 'Monitoring',
    short: 'OBS',
    role: 'passive',
    helps: null,
    tagline: 'Spots bad releases nearby and rolls them back.',
    lesson:
      'You cannot fix what you cannot see. Metrics, logs and traces cut the time to detect a problem. Monitoring alone repairs nothing: here it also triggers automated rollbacks and restarts, which cut the time to recover.',
    realWorld: 'Prometheus and Grafana, Datadog, Sentry',
    price: 120,
    slots: [0, 0, 0],
    backlog: 0,
    service: {},
    zonal: false,
    maxOut: 0,
    radius: 3.6,
    calls: [],
    drawnAfter: [],
  },
});

const UPGRADE_FACTOR = [0, 1.4, 2.4] as const;
const REFUND = 0.7;

export function upgradeCost(kind: ComponentKind, level: number): number | null {
  if (level >= MAX_LEVEL || kind === 'internet') return null;
  return Math.round((COMPONENTS[kind].price * (UPGRADE_FACTOR[level] ?? 0)) / 5) * 5;
}

/** Each server that a group always keeps, after the first. */
export const KEPT_PRICE = 60;

/** What this part costs in all, upgrades and servers kept ready included. */
export function priceOf({
  kind,
  level = 1,
  minimum = 1,
}: {
  kind: ComponentKind;
  level?: number;
  minimum?: number;
}): number {
  const kept = COMPONENTS[kind].instances ? Math.max(0, minimum - 1) : 0;
  return paidFor(kind, level) + kept * KEPT_PRICE;
}

function paidFor(kind: ComponentKind, level: number): number {
  let paid = COMPONENTS[kind].price;
  for (let l = 1; l < level; l++) paid += upgradeCost(kind, l) ?? 0;
  return paid;
}

/** What selling a node gives back, including part of its upgrades. */
export function refundValue(node: OpsNode): number {
  return Math.floor(priceOf(node) * REFUND);
}

/** The difference in price between two parts of the same size. */
export function evolveCost(from: ComponentKind, into: ComponentKind, level: number): number {
  return paidFor(into, level) - paidFor(from, level);
}

/** How a group may be set. Below the lowest load it would never stop growing. */
export const SCALING = { lowest: 0.3, highest: 0.9, usual: 0.75 };

/** A safe write waits for the trip to a copy and back. */
const CONFIRM_TICKS = 10;

/** How long this step keeps a slot, not counting what the part waits for elsewhere. */
export function serviceTicks({ kind, safe }: OpsNode, op: Op | undefined, slowdown = 1): number {
  const { service, forward = 1 } = COMPONENTS[kind];
  const own = Math.round(((op && service[op]) ?? forward) * slowdown);
  return own + (safe && op === 'put' ? CONFIRM_TICKS : 0);
}

export function slotsOf(node: OpsNode): number {
  return (COMPONENTS[node.kind].slots[node.level - 1] ?? 0) * node.instances;
}

/** Chance that a filter stops this traffic. Each level lets through a third as much. */
export function blockRateOf(node: OpsNode, kind: TrafficKind): number {
  let missed = 1 - (COMPONENTS[node.kind].blocks?.[kind] ?? 0);
  if (missed === 1) return 0;
  for (let l = 1; l < node.level; l++) missed /= 3;
  return 1 - missed;
}

export function radiusOf(node: OpsNode): number {
  return (COMPONENTS[node.kind].radius ?? 0) + (node.level - 1) * 1.2;
}
