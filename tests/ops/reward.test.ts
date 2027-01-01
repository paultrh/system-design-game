import { describe, expect, it } from 'vitest';
import { atDifficulty } from '../../src/core/ops/difficulty';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { LEAN, parOf } from '../../src/core/ops/par';
import {
  GRADES,
  STAGES,
  gradeOf,
  hasSpareServer,
  nextGrade,
  stageOf,
  targetsOf,
  valueOf,
} from '../../src/core/ops/reward';
import type { Results } from '../../src/core/ops/reward';
import { OpsSim } from '../../src/core/ops/sim';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';

const ids = LEVELS.map(({ id }) => id);
const nothing: Results = { stars: {}, ranks: {}, grades: {}, calls: {} };
const all = (value: number) => Object.fromEntries(ids.map((id) => [id, value]));

describe('grades', () => {
  const targets = { S: 300, A: 400, B: 500 };

  it('are better for a cheaper board', () => {
    expect([300, 301, 400, 401, 500, 501].map((cost) => gradeOf(cost, targets))).toEqual([
      'S',
      'A',
      'A',
      'B',
      'B',
      'C',
    ]);
  });

  it('say what the next one takes', () => {
    expect(nextGrade(900, targets)).toEqual({ grade: 'B', upTo: 500 });
    expect(nextGrade(350, targets)).toEqual({ grade: 'S', upTo: 300 });
    expect(nextGrade(300, targets)).toBeNull();
  });

  it.each(ids)('ask for less and less in %s', (id) => {
    const { S, A, B } = targetsOf(id, 'normal')!;
    expect(S).toBeLessThan(A);
    expect(A).toBeLessThan(B);
    // Our own solution is a good one, and the best where nothing is known to be cheaper.
    expect(gradeOf(parOf(id)!, { S, A, B })).toBe(LEAN[id] === undefined ? 'S' : 'A');
  });

  it('leave room for what a monkey breaks', () => {
    expect(targetsOf(ids[0]!, 'chaos')!.S).toBeGreaterThan(targetsOf(ids[0]!, 'hard')!.S);
  });

  it('are not given for a stage that somebody built', () => {
    expect(targetsOf('my-own-stage', 'normal')).toBeUndefined();
  });
});

describe('the value of the company', () => {
  it('is nothing before the first win, and enough for a first stage after it', () => {
    expect(valueOf(ids, nothing)).toBe(0);
    const value = valueOf(ids, { ...nothing, stars: { [ids[0]!]: 1 } });
    expect(stageOf(value).stage).toBe(STAGES[1]);
  });

  it('grows with a better grade and a harder mode', () => {
    const won = { ...nothing, stars: all(1) };
    const thrifty = valueOf(ids, { ...won, grades: all(3) });
    expect(thrifty).toBeGreaterThan(valueOf(ids, won));
    expect(valueOf(ids, { ...won, grades: all(3), ranks: all(1) })).toBeGreaterThan(thrifty);
  });

  it('grows with every wave that was foreseen', () => {
    const won = { ...nothing, stars: all(1) };
    expect(valueOf(ids, { ...won, calls: all(2) })).toBeCloseTo(valueOf(ids, won) * 1.2);
  });

  it('makes an early level worth another visit, in a harder mode', () => {
    const won = { ...nothing, stars: all(1) };
    const before = valueOf(ids, won);
    const gain = (rank: number) =>
      valueOf(ids, { ...won, ranks: { [ids[1]!]: rank } }) / before - 1;
    expect(gain(1)).toBeGreaterThan(0.02);
    expect(gain(2)).toBeGreaterThan(0.04);
  });

  it('counts a win from before there were grades as the lowest one', () => {
    const won = { ...nothing, stars: all(3) };
    expect(valueOf(ids, won)).toBe(valueOf(ids, { ...won, grades: all(0) }));
  });

  it('reaches the last stage with the best grades on a harder mode, and not without', () => {
    const last = STAGES.at(-1);
    const best = { ...nothing, stars: all(3), grades: all(GRADES.length - 1) };
    expect(stageOf(valueOf(ids, { ...best, ranks: all(0) })).stage).not.toBe(last);
    expect(stageOf(valueOf(ids, { ...best, ranks: all(1) }))).toMatchObject({
      stage: last,
      next: null,
      progress: 1,
    });
  });
});

it('keeps the S for boards that always have a second server', () => {
  const targets = { S: 300, A: 400, B: 500 };
  expect(gradeOf(250, targets, false)).toBe('A');
  expect(nextGrade(250, targets, false)).toEqual({ grade: 'S', upTo: 300 });
  const sim = new OpsSim(levelById('right-drawer')!);
  for (const { id, kind } of [...sim.nodes]) if (kind === 'server' || kind === 'asg') sim.sell(id);
  expect(hasSpareServer(sim)).toBe(true);
  const { id } = sim.place('asg', 9, 4);
  sim.setScaling(id!, 1, 0.7);
  expect(hasSpareServer(sim)).toBe(false);
  sim.setScaling(id!, 2, 0.7);
  expect(hasSpareServer(sim)).toBe(true);
});

it('does not ask for a spare before there is a way to share the work', () => {
  const sim = new OpsSim(levelById('hello-world')!);
  sim.place('server', 4, 4);
  expect(hasSpareServer(sim)).toBe(true);
});

it('gives its S to our own solutions, as far as their spare goes', () => {
  for (const { id } of LEVELS) {
    const { sim } = play(atDifficulty(levelById(id)!, 'normal'), SOLUTIONS[id]!);
    expect(hasSpareServer(sim), id).toBe(true);
  }
});
