import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { buildsOf, namesOn, takeStep } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { play } from './playthrough';

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const NOTHING = /^Nothing to add\. /;

it('there is a solution for every level, and for nothing else', () => {
  expect(Object.keys(SOLUTIONS)).toEqual(LEVELS.map(({ id }) => id));
});

/** Players are shown this design. It must never let them down. */
describe.each(LEVELS.map((level) => [level.id, level] as const))(
  'the solution of %s',
  (id, level) => {
    const solution = SOLUTIONS[id]!;

    it('wins every time, with the money of the level, and mostly with three stars', () => {
      const stars = SEEDS.map((seed) => {
        const { sim } = play(level, solution, { seed });
        expect(sim.phase).toBe('won');
        return sim.stars().count;
      });
      // The finale may cost a star, and so may a level about bad luck.
      expect(stars.filter((count) => count === 3).length).toBeGreaterThanOrEqual(12);
    });

    it('answers the question of the level, and explains every wave', () => {
      expect(level.clue).toMatch(/\?$/);
      expect(solution.answer.split(/\s+/).length).toBeGreaterThan(20);
      expect(solution.why).toHaveLength(level.waves.length);
      expect(solution.waves).toHaveLength(level.waves.length);
      solution.waves.forEach((steps, i) => {
        expect(NOTHING.test(solution.why[i]!)).toBe(steps.length === 0);
      });
    });

    it('uses the parts that the level teaches', () => {
      const { parts } = buildsOf(level, solution).at(-1)!;
      const kinds = parts.map(({ kind }) => kind);
      for (const kind of [...level.introduces, ...(level.revisits ?? [])])
        expect(kinds).toContain(kind);
    });

    it('is drawn as it is played', () => {
      const builds = buildsOf(level, solution);
      expect(builds).toHaveLength(level.waves.length + 1);
      builds.slice(1).forEach(({ changes }, i) => {
        expect(changes.length > 0).toBe(solution.waves[i]!.length > 0);
      });
      const sim = new OpsSim({ ...level, cash: Infinity });
      const names = namesOn(sim, solution);
      for (const step of solution.waves.flat()) expect(takeStep(sim, names, step).ok).toBe(true);
      expect(builds.at(-1)!.parts.map(({ name, level }) => [name, level])).toEqual(
        [...sim.nodes].map(({ name, level }) => [name, level]),
      );
      expect(builds.at(-1)!.cost).toBe(sim.cost);
    });
  },
);

it('tells the changes in the words of the board', () => {
  const level = LEVELS.find(({ id }) => id === 'shard-happens')!;
  const [, first, , last] = buildsOf(level, SOLUTIONS[level.id]!);
  const told = first!.changes.map((change) =>
    change.type === 'place' ? [change.part.name, ...change.from, ...change.to] : change,
  );
  expect(told).toEqual([
    ['shrd-1', 'asg-1', 'sql-1'],
    ['sql-2', 'shrd-1'],
    { type: 'unlink', from: ['asg-1'], to: 'sql-1' },
  ]);
  expect(last!.changes.filter(({ type }) => type === 'scale')).toHaveLength(1);
});
