import { describe, expect, it } from 'vitest';
import { atDifficulty } from '../../src/core/ops/difficulty';
import type { Level } from '../../src/core/ops/level';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { play } from './playthrough';
import { bruteForce } from './brute-force';
import { NAIVE, SOLUTIONS } from './solutions';
import { buySpares } from './spares';

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

describe.each(LEVELS.map((level) => [level.id, level] as const))('%s', (id, level) => {
  /** The stars of each game, played by somebody who keeps spares. */
  const starsAt = (difficulty: 'hard' | 'chaos') =>
    SEEDS.map((seed) => {
      const options = { seed, thrifty: true, beforeWave: buySpares };
      return play(atDifficulty(level, difficulty), SOLUTIONS[id]!, options).sim.stars().count;
    });

  it('can be won when it is hard', () => {
    expect(starsAt('hard').filter(Boolean).length).toBeGreaterThanOrEqual(8);
  });

  it('can be won against the monkey by those who keep spares, with every star', () => {
    const stars = starsAt('chaos');
    expect(stars.filter(Boolean).length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...stars)).toBe(3);
  });
});

it('lifts the limit on money at the normal difficulty, and nothing else', () => {
  for (const level of LEVELS)
    expect(atDifficulty(level, 'normal')).toEqual({ ...level, cash: Infinity });
});

it('makes money short on Hard, and changes nothing about the traffic', () => {
  const income = ({ cash, waves }: Level) => waves.reduce((sum, { bonus }) => sum + bonus, cash);
  const shares = LEVELS.map((level) => {
    const hard = atDifficulty(level, 'hard');
    expect(hard.waves.map(({ spawns }) => spawns)).toEqual(level.waves.map(({ spawns }) => spawns));
    return income(hard) / income(level);
  });
  expect(Math.max(...shares)).toBeLessThanOrEqual(1);
  expect(shares.filter((share) => share < 0.95).length).toBeGreaterThan(LEVELS.length * 0.7);
});

/** Being rich may save the day, but the stars still ask for the lesson. */
it.each(
  LEVELS.filter(
    ({ id, introduces, revisits = [] }) => NAIVE[id] && introduces.length + revisits.length > 0,
  ).map((l) => [l.id, l] as const),
)('%s cannot be bought', (id, level) => {
  const rich = atDifficulty(level, 'normal');
  expect(play(rich, NAIVE[id]!).sim.phase).toBe('lost');
  expect(Math.max(...bruteForce(rich))).toBeLessThan(3);
});

it('the monkey beats the plain solution in nearly half of all games', () => {
  const games = LEVELS.flatMap((level) =>
    SEEDS.map((seed) => {
      const options = { seed, thrifty: true };
      return play(atDifficulty(level, 'chaos'), SOLUTIONS[level.id]!, options).sim.phase;
    }),
  );
  const lost = games.filter((phase) => phase === 'lost').length;
  expect(lost / games.length).toBeGreaterThan(0.4);
});

it('the monkey sleeps first, then strikes once, then twice, and only what has a spare on sale', () => {
  const level = atDifficulty(
    LEVELS.find(({ id }) => id === 'hug-of-death')!,
    'chaos',
  );
  const sim = new OpsSim({ ...level, errorBudget: 1e6, cash: 1e5 }, 3);
  const lb = sim.place('lb', 3, 4).id!;
  const first = [...sim.nodes].find(({ kind }) => kind === 'server');
  sim.link(sim.internet.id, lb);
  sim.link(lb, first!.id);
  const [db] = sim.topology.targets(first!.id);
  for (const y of [1, 7]) {
    const { id } = sim.place('server', 5, y);
    sim.link(lb, id!);
    sim.link(id!, db!.id);
  }
  const struck: string[][] = [];
  while (!sim.finished) {
    sim.startWave();
    const names: string[] = [];
    while (sim.phase === 'wave') {
      sim.step();
      for (const event of sim.drainEvents()) {
        if (event.type === 'announce' && event.text.includes('monkey')) names.push(event.text);
      }
    }
    struck.push(names);
  }
  expect(struck.map((names) => names.length)).toEqual([0, 1, 2]);
  // No replica is on sale there, so the only database is left alone.
  expect(struck.flat().join()).not.toContain('sql');
});
