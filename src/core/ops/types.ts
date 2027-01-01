/** Shared vocabulary of the campaign ("ops") simulation. */

export const TICKS_PER_SECOND = 20;
export const BOARD_COLS = 18;
export const BOARD_ROWS = 10;

export type NodeId = number;

/** In cells. The centre of a part is a whole number, and tape or a pointer may be in between. */
export interface Point {
  x: number;
  y: number;
}

export type ComponentKind =
  | 'internet'
  | 'server'
  | 'asg'
  | 'lb'
  | 'cache'
  | 'cdn'
  | 'storage'
  | 'db'
  | 'manageddb'
  | 'managedcache'
  | 'replica'
  | 'shard'
  | 'waf'
  | 'limiter'
  | 'queue'
  | 'log'
  | 'worker'
  | 'functions'
  | 'transcoder'
  | 'gateway'
  | 'feeds'
  | 'index'
  | 'keyval'
  | 'warehouse'
  | 'document'
  | 'graph'
  | 'timeseries'
  | 'monitor';

/** A unit of work that some component must perform for a request. */
export type Op =
  | 'static'
  | 'video'
  | 'compute'
  | 'get'
  | 'put'
  | 'blob'
  | 'transcode'
  | 'work'
  | 'leak'
  /** Keep a connection open and push messages through it. */
  | 'hold'
  /** Assemble a personal timeline. */
  | 'feed'
  /** Work out which followers must see a post, then store it in their timelines. */
  | 'fanout'
  | 'fill'
  /** Search text. */
  | 'find'
  /** Read and save one item, found by its key alone. */
  | 'item'
  /** Store something that happened. */
  | 'record'
  /** Add it to the statistics. */
  | 'tally'
  /** Add up everything that ever happened, for a chart. */
  | 'sum'
  /** Put together one thing whose fields are spread over many tables. */
  | 'gather'
  /** Save it, with all its fields. */
  | 'save'
  /** Follow links from person to person. */
  | 'hop'
  /** Add one measurement, with its time. */
  | 'append'
  /** Read all the measurements between two moments. */
  | 'range';

export type TrafficKind =
  | 'page'
  | 'read'
  | 'write'
  | 'photo'
  | 'upload'
  | 'stream'
  | 'search'
  | 'cart'
  | 'feed'
  | 'post'
  | 'chat'
  | 'sale'
  | 'report'
  | 'product'
  | 'listing'
  | 'suggest'
  | 'metric'
  | 'trend'
  | 'session'
  | 'flood'
  | 'inject';

/** The kinds of network traffic a design has to tell apart. See flows.ts. */
export type Flow = 'files' | 'reads' | 'writes' | 'live' | 'attacks';

type BugKind = 'leak' | 'loop';

export interface Bug {
  id: number;
  nodeId: NodeId;
  kind: BugKind;
  /** Remaining squashes needed. */
  hp: number;
  age: number;
}

/** A background job parked in a queue until a consumer is free. */
export interface Job {
  kind: TrafficKind;
  route: readonly Op[];
  key: number;
  age: number;
  attempts: number;
}

export interface OpsNode {
  id: NodeId;
  kind: ComponentKind;
  name: string;
  x: number;
  y: number;
  level: number;
  /** Slots occupied by requests in service or waiting on a downstream call. */
  busy: number;
  /** Requests waiting for a free slot, first in first out. */
  waiting: number[];
  /** Requests currently travelling towards this node. */
  inbound: number;
  /** Ticks until the node is back up; 0 means healthy. */
  downTicks: number;
  /** 0..100. Rises with every dropped request; the node crashes at 100. */
  strain: number;
  /** Running instances: always 1, unless it scales by itself. */
  instances: number;
  scaleTimer: number;
  /** Groups only: servers that run even when nobody comes. */
  minimum: number;
  /** Groups only: the load, from 0 to 1, above which servers are added. */
  scaleAt: number;
  /** Caches and CDNs only: 0 (cold) to 1 (warm). */
  warmth: number;
  /** Internet entries only: smoothed share of files that reached their users too late. */
  slow: number;
  jobs: Job[];
  /** A provider could run it, but you do: one machine, in one zone, that dies when its zone does. */
  own: boolean;
  /** Rate limiters only: how many requests may be in progress behind it. 0: no ceiling. */
  ceiling: number;
  /** Copies only: somebody promoted it by hand while its primary was down. */
  standsIn: boolean;
  /** Pairs run by the provider only: the zone of the half that does the work, A or B. */
  activeZone: Zone;
  /** Databases only: a write is confirmed once a copy has it too, and not before. */
  safe: boolean;
  /** Writes confirmed so recently that no copy has them yet. */
  unsent: { kind: TrafficKind; tick: number }[];
  roundRobin: number;
  /** Filters only: the share of an attack that has got through since the last one. */
  slipped?: number;
  /** Smoothed busy/slots ratio, for display, autoscaling and advice. */
  load: number;
  stats: NodeStats;
}

interface NodeStats {
  served: number;
  dropped: number;
  /** Time spent with no slot free. */
  saturatedTicks: number;
  hits: number;
  misses: number;
  reads: number;
  writes: number;
}

export interface Link {
  id: number;
  from: NodeId;
  to: NodeId;
}

type RequestPhase = 'travel' | 'queued' | 'service';

export interface Request {
  id: number;
  kind: TrafficKind;
  /** The internet entry it came through. */
  source: NodeId;
  route: readonly Op[];
  step: number;
  /** 0..1, stands in for the partition key. */
  key: number;
  phase: RequestPhase;
  /** true while the response is travelling back to the caller. */
  returning: boolean;
  from: NodeId;
  to: NodeId;
  progress: number;
  length: number;
  timer: number;
  age: number;
  patience: number;
  /** Nodes to walk back through, origin first. Compute nodes in it hold a slot. */
  stack: NodeId[];
  /** Times this person has failed and pressed refresh. */
  tries: number;
  /** No cache can have the answer. */
  cold: boolean;
  /** Set when this request is a background job taken from a queue. */
  job: Job | null;
  /** A live connection that was cut and is connecting again. */
  reconnected: boolean;
}

export type FailReason =
  | 'timeout'
  | 'overload'
  | 'down'
  | 'noroute'
  | 'crash'
  /** Accepted into a queue, and still there when the wave was over. */
  | 'unfinished'
  /** Confirmed by a database or accepted by a queue that died before a copy had it. */
  | 'lost'
  /** Asked to come back later, because the ceiling was reached. */
  | 'refused';

export type OpsEvent =
  | { type: 'success'; nodeId: NodeId; kind: TrafficKind }
  | { type: 'fail'; nodeId: NodeId; kind: TrafficKind; reason: FailReason }
  | { type: 'slow'; nodeId: NodeId }
  | { type: 'retry'; nodeId: NodeId }
  | { type: 'blocked'; nodeId: NodeId; kind: TrafficKind }
  | { type: 'breach'; nodeId: NodeId }
  | { type: 'crash'; nodeId: NodeId }
  | { type: 'recover'; nodeId: NodeId }
  | { type: 'bug'; nodeId: NodeId }
  | { type: 'squash'; nodeId: NodeId; done: boolean }
  | { type: 'scale'; nodeId: NodeId; instances: number }
  | { type: 'announce'; text: string; tone: 'info' | 'danger' }
  | { type: 'waveEnd'; index: number }
  | { type: 'finished'; won: boolean };

export type Zone = 'A' | 'B' | 'C';

/** A board has no zones, two of them, or three. */
export type Zones = boolean | 3;

/** The row where each zone starts. */
const TWO: readonly [Zone, number][] = [
  ['A', 0],
  ['B', BOARD_ROWS / 2],
];
const THREE: readonly [Zone, number][] = [
  ['A', 0],
  ['B', 2],
  ['C', 6],
];

const bandsOf = (zones?: Zones) => (zones === 3 ? THREE : TWO);

export const zonesOf = (zones?: Zones): Zone[] => bandsOf(zones).map(([zone]) => zone);

export function zoneOf(y: number, zones?: Zones): Zone {
  return bandsOf(zones).findLast(([, top]) => y >= top)?.[0] ?? 'A';
}

/** The rows of a zone. `to` is the first one of the next zone. */
export function rowsOf(zone: Zone, zones?: Zones): { from: number; to: number } {
  const bands = bandsOf(zones);
  const i = bands.findIndex(([name]) => name === zone);
  return { from: bands[i]![1], to: bands[i + 1]?.[1] ?? BOARD_ROWS };
}

/** How hard the campaign is, from the easiest to the hardest. */
export const DIFFICULTIES = ['normal', 'hard', 'chaos'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
