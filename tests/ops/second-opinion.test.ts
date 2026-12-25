import { expect, it } from 'vitest';
import type { Step } from '../../src/core/ops/solution';
import { levelById } from '../../src/core/ops/levels';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';

/** A design review: each weakness of the drawing must hurt, or finding it would be pointless. */
const LEVEL = levelById('second-opinion')!;
const REVIEW = SOLUTIONS[LEVEL.id]!;

const without = (...names: string[]) => ({
  ...REVIEW,
  waves: REVIEW.waves.map((wave) =>
    wave.filter((step: Step) => !names.some((name) => (step.slice(1) as unknown[]).includes(name))),
  ),
});

it.each([
  ['the replica', ['r']],
  ['the queue', ['q', 'w', 'w2']],
  ['the second worker', ['w2']],
])('is lost without %s', (_, names) => {
  for (const seed of [1, 2, 3, 4, 5]) {
    expect(play(LEVEL, without(...names), { seed }).sim.phase).toBe('lost');
  }
});

it('is lost when Asia is sent to the CDN at home', () => {
  const [first = [], ...rest] = without('asia').waves;
  const faraway = { ...REVIEW, waves: [[['link', 'www2', 'cdn'] as const, ...first], ...rest] };
  for (const seed of [1, 2, 3, 4, 5]) {
    expect(play(LEVEL, faraway, { seed }).sim.phase).toBe('lost');
  }
});

it('is not mastered without a second cache', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    expect(play(LEVEL, without('c2'), { seed }).sim.stars().count).toBeLessThan(3);
  }
});
