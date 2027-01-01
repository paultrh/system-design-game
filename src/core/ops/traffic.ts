import { localised } from '../shared/i18n';
import { TICKS_PER_SECOND } from './types';
import type { Op, TrafficKind } from './types';

export interface TrafficSpec {
  label: string;
  description: string;
  /** Steps performed while the user is waiting. */
  route: readonly Op[];
  /** Steps left for a background consumer when the last step is queued. */
  asyncRoute?: readonly Op[];
  /** For an event log: each of these reads every event, at its own pace. */
  readers?: readonly (readonly Op[])[];
  /** Error-budget points lost when it fails. */
  penalty: number;
  threat: boolean;
}

/** How long a user waits before giving up. */
export const PATIENCE_TICKS = 5 * TICKS_PER_SECOND;
export const JOB_PATIENCE_TICKS = 60 * TICKS_PER_SECOND;
export const BREACH_PENALTY = 6;

export const TRAFFIC: Record<TrafficKind, TrafficSpec> = localised({
  page: {
    label: 'Static page',
    description:
      'HTML, images, scripts. The same bytes for everyone, so it can be cached anywhere.',
    route: ['static'],
    penalty: 1,
    threat: false,
  },
  read: {
    label: 'Read',
    description: 'Needs a server to run code, then a lookup in a data store.',
    route: ['compute', 'get'],
    penalty: 1,
    threat: false,
  },
  write: {
    label: 'Write',
    description: 'Must reach a primary database, now or later through a queue.',
    route: ['compute', 'put'],
    asyncRoute: ['work', 'put'],
    penalty: 2,
    threat: false,
  },
  photo: {
    label: 'Photo upload',
    description:
      'A file to keep for good. A server checks it, then only object storage will do: a server disk dies with its server.',
    route: ['compute', 'blob'],
    penalty: 2,
    threat: false,
  },
  upload: {
    label: 'Video upload',
    description: 'A raw file to store, then many CPU-seconds of transcoding.',
    route: ['compute', 'blob', 'transcode'],
    asyncRoute: ['transcode', 'blob'],
    penalty: 3,
    threat: false,
  },
  stream: {
    label: 'Video segment',
    description: 'A few seconds of video. Huge volume, perfect for the edge.',
    route: ['video'],
    penalty: 1,
    threat: false,
  },
  search: {
    label: 'Search',
    description:
      'Looks for words in every record. A database scans row by row; an index knows where to look.',
    route: ['compute', 'find'],
    penalty: 1,
    threat: false,
  },
  cart: {
    label: 'Cart update',
    description:
      'Reads and saves one cart, found by its customer number. No other table is involved, so any store that knows keys will do.',
    route: ['compute', 'item'],
    penalty: 1,
    threat: false,
  },
  feed: {
    label: 'Open timeline',
    description:
      'Recent posts of everyone you follow. Gathering them from a database on each visit is slow.',
    route: ['compute', 'feed'],
    penalty: 1,
    threat: false,
  },
  post: {
    label: 'New post',
    description:
      'Stored once, then shown to every follower. Workers can copy it into their timelines.',
    route: ['compute', 'put'],
    asyncRoute: ['fanout', 'put', 'fill'],
    penalty: 2,
    threat: false,
  },
  chat: {
    label: 'Live connection',
    description:
      'A phone that stays connected to receive messages. It takes little work but holds its place for a long time.',
    route: ['hold', 'put'],
    asyncRoute: ['work', 'put'],
    penalty: 1,
    threat: false,
  },
  sale: {
    label: 'Sale',
    description:
      'One event that several teams need: the order must be stored, and the statistics must count it.',
    route: ['compute', 'record', 'tally'],
    readers: [
      ['work', 'record'],
      ['work', 'tally'],
    ],
    penalty: 2,
    threat: false,
  },
  report: {
    label: 'Report',
    description:
      'A chart over every sale ever made. A database reads all the rows to add up one column.',
    route: ['compute', 'sum'],
    penalty: 0.5,
    threat: false,
  },
  product: {
    label: 'Product page',
    description:
      'One product with all its fields, which are never the same twice. In a database they are spread over many tables; a document store keeps them in one piece.',
    route: ['compute', 'gather'],
    penalty: 1,
    threat: false,
  },
  listing: {
    label: 'New listing',
    description:
      'A seller saves one product with all its fields. It has to go where product pages are read.',
    route: ['compute', 'save'],
    penalty: 2,
    threat: false,
  },
  suggest: {
    label: 'Friends of friends',
    description:
      'Friends of your friends. A database looks up each friend, then each of their friends. A graph database follows the links.',
    route: ['compute', 'hop'],
    penalty: 1,
    threat: false,
  },
  metric: {
    label: 'Sensor data',
    description:
      'A number, its time, and the device that sent it. There is always another one, and nobody ever changes an old one.',
    route: ['compute', 'append'],
    asyncRoute: ['work', 'append'],
    penalty: 0.5,
    threat: false,
  },
  trend: {
    label: 'Trend',
    description:
      'A chart of the last hours. It needs all the measurements between two moments, so the store must keep them in order of time.',
    route: ['compute', 'range'],
    penalty: 1,
    threat: false,
  },
  session: {
    label: 'Session check',
    description:
      'Who is asking? One small item, found by its key, before anything else can happen. Any store that knows keys will do.',
    route: ['compute', 'item'],
    penalty: 1,
    threat: false,
  },
  flood: {
    label: 'DDoS bot',
    description: 'Junk traffic. It eats capacity until something filters it.',
    route: ['compute'],
    penalty: 0,
    threat: true,
  },
  inject: {
    label: 'SQL injection',
    description: 'Looks for a path to your data. Reaching a database means a breach.',
    route: ['compute', 'leak'],
    penalty: 0,
    threat: true,
  },
});

/** The background jobs that one accepted request turns into. */
export function jobsOf(kind: TrafficKind): readonly (readonly Op[])[] {
  const { readers, asyncRoute } = TRAFFIC[kind];
  return readers ?? (asyncRoute ? [asyncRoute] : []);
}

/** What a background job is waiting for, beyond the worker's own effort. */
export function queuedOp(route: readonly Op[]): Op {
  return route.find((op) => op !== 'work' && op !== 'fanout') ?? 'work';
}
