import { describe, expect, it } from 'vitest';
import { atDifficulty } from '../../src/core/ops/difficulty';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { LEAN, parOf } from '../../src/core/ops/par';
import { buildsOf } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { LEAN_DESIGNS } from './lean-designs';
import { NEEDS_CREDIT } from '../../src/core/ops/reward';
import { keepsTheLesson } from './lesson';
import { play } from './playthrough';
import { buildFromShop } from './shop';

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

// Run `npm run lean <level>` when one of these fails: a level, a price or our solution has changed.
it.each(LEVELS.map(({ id }) => [id]))('the par of %s is the price of our own solution', (id) => {
  const costs = buildsOf(levelById(id)!, SOLUTIONS[id]!).map(({ cost }) => cost);
  expect(parOf(id)).toBe(Math.max(...costs));
});

it('knows no par for a level that nobody has measured', () => {
  expect(parOf('nowhere')).toBeUndefined();
});

it('has a design for each target, and a target for each design', () => {
  expect(Object.keys(LEAN_DESIGNS)).toEqual(Object.keys(LEAN));
});

// The board takes any part that is unlocked, but a player only has what the shop shows at that moment.
it.each([
  ...Object.entries(SOLUTIONS).map(([id, script]) => ['our solution', id, script] as const),
  ...Object.entries(LEAN_DESIGNS).map(([id, script]) => ['the lean design', id, script] as const),
])('%s of %s only takes what the shop sells', (_, id, script) => {
  expect(buildFromShop(levelById(id)!, script).refused).toBeNull();
});

describe.each(Object.entries(LEAN))('the lean target of %s', (id, target) => {
  const level = atDifficulty(levelById(id)!, 'normal');
  const design = LEAN_DESIGNS[id]!;

  it('is clearly below par', () => {
    expect(target).toBeLessThanOrEqual(parOf(id)! * 0.97);
  });

  it('can be reached, as safely as par, with the parts that the level teaches', () => {
    const healthy = { lean: 0, par: 0 };
    for (const seed of SEEDS) {
      const { sim } = play(level, design, { seed });
      expect(sim.phase).toBe('won');
      expect(sim.totals.peakCost).toBeLessThanOrEqual(target);
      expect(keepsTheLesson(level, sim)).toBe(true);
      healthy.lean += Number(sim.stars().healthy);
      healthy.par += Number(play(level, SOLUTIONS[id]!, { seed }).sim.stars().healthy);
    }
    expect(healthy.lean).toBeGreaterThanOrEqual(healthy.par - 1);
  });

  // The same price earns the S on Hard, where money comes wave by wave.
  it.skipIf(NEEDS_CREDIT.has(id))('can be reached on Hard too', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const { sim } = play(atDifficulty(levelById(id)!, 'hard'), design, { seed, thrifty: true });
      expect(sim.phase).toBe('won');
      expect(sim.totals.peakCost).toBeLessThanOrEqual(target);
    }
  });
});
