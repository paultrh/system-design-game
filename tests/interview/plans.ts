import type { ComponentKind } from '../../src/core/ops/types';
import type { Plan, Purchase } from './architect';

/**
 * Either zone may fail, so what is left in the other one must carry everybody:
 * that is why each plan ends with a second server above and below.
 */
const FRONT: Purchase[] = [
  ['lb', 5, 4],
  ['server', 9, 3],
  ['server', 9, 6],
];

/**
 * For each case: a sound design with strong answers, and what it cannot do
 * without. Removing that component must cost the player the load test.
 */
export const PLANS: Record<string, { plan: Plan; essential: ComponentKind }> = {
  'url-shortener': {
    essential: 'cache',
    plan: [
      [...FRONT, ['cache', 11, 3], ['replica', 15, 6]],
      [
        ['cache', 11, 6],
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
      [
        ['server', 9, 8],
        ['up', 'server', 2],
        ['queue', 10, 5],
        ['worker', 12, 7],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'rate-limiter': {
    essential: 'limiter',
    plan: [
      [['limiter', 2, 4], ...FRONT, ['replica', 15, 6]],
      [
        ['up', 'limiter', 0],
        ['cache', 11, 6],
      ],
      [
        ['server', 9, 8],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  notifications: {
    essential: 'queue',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
      ],
      [
        ['up', 'queue', 0],
        ['cache', 11, 7],
        ['server', 9, 8],
        ['up', 'replica', 0],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'ticket-booking': {
    essential: 'limiter',
    plan: [
      [...FRONT, ['limiter', 2, 4], ['cache', 11, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 1],
        ['queue', 10, 5],
        ['worker', 12, 7],
      ],
      [
        ['up', 'server', 0],
        ['worker', 12, 2],
        ['server', 9, 8],
        ['server', 9, 1],
        ['up', 'server', 3],
        ['cache', 11, 1],
      ],
    ],
  },
  'news-feed': {
    essential: 'feeds',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['feeds', 12, 7], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
      ],
      [
        ['up', 'feeds', 0],
        ['server', 9, 8],
        ['feeds', 12, 2],
        ['up', 'server', 2],
        ['up', 'replica', 0],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  chat: {
    essential: 'gateway',
    plan: [
      [
        ...FRONT,
        ['shard', 11, 5],
        ['gateway', 9, 2],
        ['queue', 10, 5],
        ['worker', 12, 6],
        ['replica', 15, 6],
      ],
      [
        ['gateway', 9, 7],
        ['worker', 12, 3],
        ['shard', 11, 4],
      ],
      [
        ['up', 'gateway', 1],
        ['up', 'gateway', 0],
        ['worker', 13, 7],
        ['up', 'worker', 0],
        ['up', 'replica', 0],
        ['up', 'queue', 0],
        ['server', 9, 1],
        ['up', 'server', 2],
        ['up', 'server', 1],
      ],
    ],
  },
  leaderboard: {
    essential: 'cache',
    plan: [
      [...FRONT, ['cache', 11, 3], ['replica', 15, 6]],
      [
        ['cache', 11, 6],
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
      [
        ['server', 9, 8],
        ['up', 'server', 2],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'server', 3],
        ['up', 'server', 3],
      ],
    ],
  },
  'nearby-places': {
    essential: 'index',
    plan: [
      [...FRONT, ['index', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
      [
        ['cache', 11, 7],
        ['index', 12, 2],
        ['server', 9, 8],
        ['up', 'index', 0],
        ['up', 'server', 2],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'job-scheduler': {
    essential: 'queue',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
        ['up', 'db', 0],
      ],
      [
        ['up', 'queue', 0],
        ['up', 'replica', 0],
        ['up', 'db', 0],
        ['server', 9, 8],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  email: {
    essential: 'index',
    plan: [
      [
        ...FRONT,
        ['shard', 11, 4],
        ['storage', 12, 4],
        ['index', 13, 6],
        ['queue', 10, 5],
        ['worker', 12, 8],
        ['replica', 15, 6],
      ],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['cache', 11, 6],
      ],
      [
        ['index', 13, 2],
        ['server', 9, 8],
        ['worker', 12, 3],
        ['shard', 11, 5],
        ['server', 9, 1],
        ['up', 'server', 3],
        ['up', 'server', 3],
      ],
    ],
  },
  'ai-assistant': {
    essential: 'limiter',
    plan: [
      [
        ['limiter', 2, 4],
        ...FRONT,
        ['gateway', 9, 2],
        ['queue', 10, 5],
        ['worker', 12, 6],
        ['replica', 15, 6],
      ],
      [
        ['up', 'limiter', 0],
        ['gateway', 9, 7],
        ['worker', 12, 3],
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
      [
        ['up', 'gateway', 1],
        ['up', 'queue', 0],
        ['up', 'replica', 0],
        ['cache', 11, 7],
        ['up', 'worker', 0],
        ['worker', 13, 7],
        ['server', 9, 1],
        ['up', 'server', 2],
      ],
    ],
  },
  metrics: {
    essential: 'queue',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
        ['up', 'queue', 0],
        ['replica', 15, 1],
      ],
      [
        ['server', 9, 8],
        ['server', 9, 1],
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['up', 'db', 0],
        ['up', 'replica', 0],
        ['up', 'replica', 1],
      ],
    ],
  },
  'message-queue': {
    essential: 'replica',
    plan: [
      [...FRONT, ['replica', 15, 6], ['replica', 15, 1], ['server', 9, 8]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'db', 0],
        ['up', 'db', 1],
      ],
      [
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['replica', 16, 3],
        ['replica', 16, 8],
      ],
    ],
  },
  autocomplete: {
    essential: 'index',
    plan: [
      [...FRONT, ['cdn', 3, 2], ['index', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
      [
        ['index', 12, 2],
        ['server', 9, 8],
        ['up', 'index', 0],
        ['up', 'server', 2],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'ride-hailing': {
    essential: 'queue',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['cache', 11, 7], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
      ],
      [
        ['up', 'queue', 0],
        ['server', 9, 8],
        ['up', 'replica', 0],
        ['cache', 11, 2],
        ['up', 'server', 2],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'video-streaming': {
    essential: 'cdn',
    plan: [
      [['cdn', 3, 4], ...FRONT, ['queue', 10, 5], ['transcoder', 12, 6], ['replica', 15, 6]],
      [
        ['transcoder', 12, 7],
        ['up', 'storage', 0],
        ['cache', 11, 7],
      ],
      [
        ['up', 'server', 1],
        ['up', 'cdn', 0],
        ['up', 'storage', 0],
        ['server', 8, 0],
        ['up', 'server', 2],
      ],
    ],
  },
  'file-sync': {
    essential: 'cdn',
    plan: [
      [['cdn', 3, 4], ...FRONT, ['cache', 11, 7], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['queue', 10, 5],
        ['worker', 12, 6],
      ],
      [
        ['server', 9, 8],
        ['worker', 12, 3],
        ['up', 'replica', 0],
        ['storage', 7, 4],
        ['gateway', 8, 8],
        ['server', 8, 0],
        ['up', 'server', 3],
      ],
    ],
  },
  'web-crawler': {
    essential: 'queue',
    plan: [
      [...FRONT, ['queue', 10, 5], ['worker', 12, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
        ['up', 'db', 0],
      ],
      [
        ['up', 'queue', 0],
        ['up', 'replica', 0],
        ['up', 'db', 0],
        ['server', 9, 8],
        ['storage', 14, 5],
        ['server', 9, 1],
        ['up', 'server', 3],
      ],
    ],
  },
  'distributed-cache': {
    essential: 'cache',
    plan: [
      [...FRONT, ['cache', 11, 3], ['cache', 11, 6], ['replica', 15, 6]],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['server', 9, 8],
      ],
      [
        ['server', 9, 1],
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['up', 'replica', 0],
        ['up', 'db', 0],
      ],
    ],
  },
  'key-value-store': {
    essential: 'replica',
    plan: [
      [
        ...FRONT,
        ['replica', 15, 6],
        ['replica', 15, 1],
        ['replica', 16, 3],
        ['replica', 16, 8],
        ['server', 9, 8],
      ],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['server', 9, 1],
        ['up', 'db', 0],
        ['up', 'db', 1],
      ],
      [
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'server', 0],
        ['up', 'server', 1],
      ],
    ],
  },
  payments: {
    essential: 'waf',
    plan: [
      [
        ['waf', 3, 4],
        ...FRONT,
        ['safe', 0],
        ['replica', 15, 6],
        ['replica', 15, 1],
        ['queue', 10, 5],
        ['worker', 12, 6],
      ],
      [
        ['limiter', 2, 4],
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
        ['up', 'queue', 0],
      ],
      [
        ['server', 9, 8],
        ['server', 9, 1],
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'waf', 0],
        ['up', 'db', 0],
        ['up', 'worker', 0],
        ['up', 'worker', 1],
      ],
    ],
  },
  'ad-clicks': {
    essential: 'queue',
    plan: [
      [
        ...FRONT,
        ['queue', 10, 5],
        ['worker', 12, 6],
        ['limiter', 2, 4],
        ['replica', 15, 6],
        ['replica', 15, 1],
      ],
      [
        ['up', 'server', 0],
        ['up', 'server', 1],
        ['worker', 12, 3],
        ['up', 'queue', 0],
      ],
      [
        ['server', 9, 8],
        ['server', 9, 1],
        ['up', 'server', 2],
        ['up', 'server', 3],
        ['up', 'db', 0],
        ['up', 'db', 0],
        ['worker', 12, 8],
        ['worker', 12, 1],
        ['up', 'worker', 0],
        ['up', 'worker', 1],
      ],
    ],
  },
  'shared-docs': {
    essential: 'gateway',
    plan: [
      [...FRONT, ['gateway', 9, 2], ['queue', 10, 5], ['worker', 12, 6], ['replica', 15, 6]],
      [
        ['gateway', 9, 7],
        ['worker', 12, 3],
        ['cache', 11, 7],
        ['up', 'queue', 0],
      ],
      [
        ['up', 'gateway', 1],
        ['up', 'replica', 0],
        ['up', 'server', 1],
        ['worker', 12, 8],
        ['server', 9, 1],
        ['up', 'server', 2],
      ],
    ],
  },
};
