import { expect, it } from 'vitest';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { play } from './playthrough';

it.each(LEVELS.map((level) => [level.id, level] as const))(
  '%s can be left and taken up again before every wave',
  (id, level) => {
    let loaded = 0;
    const { sim } = play(level, SOLUTIONS[id]!, {
      beforeWave: (left) => {
        const text = left.save();
        const other = new OpsSim(level, 99);
        other.load(text);
        expect(other.save()).toBe(text);
        expect(other.phase).toBe('build');
        // The same game goes on with what came out of the text.
        left.load(text);
        loaded++;
      },
    });
    expect(loaded).toBe(level.waves.length);
    expect(sim.phase).toBe('won');
  },
);

it('new parts do not take the place of saved ones, and endless money stays endless', () => {
  const level = { ...levelById('hello-world')!, cash: Infinity };
  const left = new OpsSim(level, 1);
  expect(left.place('server', 5, 4).ok).toBe(true);
  const later = new OpsSim(level, 2);
  later.load(left.save());
  expect(later.cash).toBe(Infinity);
  expect(later.place('db', 9, 4).ok).toBe(true);
  expect([...later.nodes].map(({ kind }) => kind)).toEqual(['internet', 'server', 'db']);
});
