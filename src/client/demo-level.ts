import type { Incident, Level } from '../core/ops/level';
import { LEVELS } from '../core/ops/levels';

/** Seconds between two failures. A part is back long before the next one dies. */
const CALM = 18;
/** The first one comes soon after the page opens. */
const FIRST = 14;
const VICTIMS = ['server', 'cache', 'server', 'db'] as const;

/** Things break, and the rest carries on: the game in one picture. Enough for an hour. */
const FAILURES: Incident[] = Array.from({ length: 200 }, (_, i) => ({
  at: FIRST + i * CALM,
  type: 'crash',
  target: VICTIMS[i % VICTIMS.length]!,
}));

/** Self-running board shown behind the title screen. */
export const DEMO_LEVEL: Level = {
  ...LEVELS[0]!,
  id: 'demo',
  zones: false,
  cash: 1e9,
  errorBudget: 1e9,
  prebuilt: {
    nodes: [
      { kind: 'cdn', x: 4, y: 4 },
      { kind: 'storage', x: 6, y: 1 },
      { kind: 'limiter', x: 6, y: 5 },
      { kind: 'lb', x: 8, y: 5 },
      { kind: 'server', x: 10, y: 3 },
      { kind: 'server', x: 10, y: 5 },
      { kind: 'server', x: 10, y: 7 },
      { kind: 'cache', x: 13, y: 3 },
      { kind: 'db', x: 16, y: 4 },
      { kind: 'queue', x: 12, y: 8 },
      { kind: 'worker', x: 14, y: 8 },
      { kind: 'replica', x: 16, y: 1 },
    ],
    links: [
      [-1, 0],
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 4],
      [3, 5],
      [3, 6],
      [4, 7],
      [5, 7],
      [6, 7],
      [7, 8],
      [4, 9],
      [5, 9],
      [6, 9],
      [9, 10],
      [10, 8],
      [8, 11],
    ],
    tapes: [{ x: 12, y: 5, from: [4, 5, 6], to: [7, 9] }],
  },
  waves: [
    {
      name: 'Demo',
      forecast: '',
      duration: 1e6,
      spawns: [
        { kind: 'page', rate: 6 },
        { kind: 'read', rate: 7 },
        { kind: 'write', rate: 2.5 },
        { kind: 'flood', rate: 3 },
      ],
      incidents: FAILURES,
      bonus: 0,
    },
  ],
};
