import type { Level } from '../../src/core/ops/level';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeSteps } from '../../src/core/ops/solution';
import { onCall } from './on-call';
import { NAIVE } from './solutions';
import { BOARD_COLS, BOARD_ROWS } from '../../src/core/ops/types';
import type { ComponentKind } from '../../src/core/ops/types';

/** From the front to the back, so that wires are drawn in a sensible direction. */
const PARTS: readonly ComponentKind[] = [
  'server',
  'asg',
  'cache',
  'cdn',
  'storage',
  'db',
  'replica',
  'queue',
  'worker',
  'transcoder',
];
const PLANS: readonly (readonly ComponentKind[])[] = [
  ['server', 'asg'],
  ['server', 'asg', 'replica'],
  ['server', 'asg', 'cache'],
  ['server', 'asg', 'cache', 'replica'],
  PARTS,
];

/**
 * Players with more money than ideas: a pile of everything but the lesson, at the biggest size,
 * with every wire that is allowed. Gives the stars of each attempt.
 */
export function bruteForce(level: Level): number[] {
  const attempts: number[] = [];
  for (const copies of [0, 1, 3, 5]) {
    for (const plan of PLANS) {
      for (const minimum of [1, 10]) {
        // One lucky run is enough for a player to believe in it.
        for (const seed of [1, 2, 3]) {
          attempts.push(attempt(level, seed, plan, copies, minimum));
        }
      }
    }
  }
  return attempts;
}

function attempt(
  level: Level,
  seed: number,
  plan: readonly ComponentKind[],
  copies: number,
  minimum: number,
): number {
  const sim = new OpsSim(level, seed);
  const plain = NAIVE[level.id];
  if (plain) takeSteps(sim, namesOn(sim, plain), plain, 0);
  const lesson = [...level.introduces, ...(level.revisits ?? [])];
  const cells = Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
    x: i % BOARD_COLS,
    y: Math.floor(i / BOARD_COLS),
  })).filter(({ x, y }) => !sim.nodeAt(x, y));
  for (const kind of plan) {
    if (!level.unlocked.includes(kind) || lesson.includes(kind)) continue;
    for (let i = 0; i < copies; i++) {
      const cell = cells.shift()!;
      sim.place(kind, cell.x, cell.y);
    }
  }
  const nodes = [...sim.nodes];
  // The internet has one way in, and keeps it.
  for (const a of nodes) {
    for (const b of nodes) if (a.kind !== 'internet') sim.link(a.id, b.id);
  }
  for (const { id } of nodes) {
    while (sim.upgrade(id).ok);
    sim.setScaling(id, minimum, 0.5);
  }
  while (!sim.finished && sim.startWave().ok) {
    while (sim.phase === 'wave') {
      sim.step();
      onCall(sim);
    }
  }
  return sim.stars().count;
}
