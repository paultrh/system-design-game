import { describe, expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { expectedLoads } from '../../src/core/ops/capacity';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { nearMisses } from '../../src/core/ops/near-miss';
import type { OpsSim } from '../../src/core/ops/sim';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { play } from './playthrough';

/** For each wave: how full every server and store was going to be, and how full it became. */
function compared(id: string): { part: string; said: number; was: number }[] {
  const found: { part: string; said: number; was: number }[] = [];
  let said = new Map<number, number>();
  const compare = (sim: OpsSim) => {
    for (const [nodeId, load] of said) {
      const node = sim.topology.nodes.get(nodeId);
      if (!node || !['server', 'db', 'replica', 'keyval', 'document'].includes(node.kind)) continue;
      found.push({ part: node.name, said: load, was: sim.diary.peaks.get(nodeId) ?? 0 });
    }
  };
  const { sim } = play(levelById(id)!, SOLUTIONS[id]!, {
    beforeWave: (now) => {
      compare(now);
      said = expectedLoads(now);
    },
  });
  compare(sim);
  return found;
}

describe('the forecast of how full each part will be', () => {
  it.each(['hello-world', 'hug-of-death'])('is close to what happens in %s', (id) => {
    const parts = compared(id);
    expect(parts.length).toBeGreaterThan(3);
    // A crowd is never spread evenly, so a peak may be higher than the average says.
    for (const { part, said, was } of parts) expect(Math.abs(was - said), part).toBeLessThan(0.3);
  });

  it('leaves out attackers, because guards turn them away', () => {
    const level = levelById('script-kiddies')!;
    let highest = 0;
    play(level, SOLUTIONS[level.id]!, {
      beforeWave: (sim) => {
        highest = Math.max(highest, ...expectedLoads(sim).values());
      },
    });
    expect(highest).toBeLessThan(1.5);
  });

  it('warns before the wave that a server is too small, and is content with a bigger one', () => {
    const level = levelById('hello-world')!;
    const warnings: string[] = [];
    const few = { ...SOLUTIONS[level.id]!, waves: SOLUTIONS[level.id]!.waves.slice(0, 2) };
    const listen = (sim: OpsSim) =>
      warnings.push(
        ...advise(sim)
          .filter(({ id }) => id.startsWith('small-'))
          .map(({ title }) => title),
      );
    play(level, SOLUTIONS[level.id]!, { beforeWave: listen });
    expect(warnings).toEqual([]);
    play(level, few, { beforeWave: listen });
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0]).toMatch(/^app-1 will be \d{3}% full$/);
  });
});

describe('a star that was missed', () => {
  it('is never spoken of when all three were won', () => {
    const level = LEVELS[0]!;
    const { sim } = play(level, SOLUTIONS[level.id]!);
    expect(sim.stars().count).toBe(3);
    expect(nearMisses(sim)).toEqual([]);
  });

  it.each([
    [{ type: 'maxCost', value: 200 } as const, /^Your board cost \$\d+: \$\d+ too much/],
    [{ type: 'maxNodes', value: 1 } as const, /^Parts too many for a star: 1/],
    [{ type: 'availability', value: 1.1 } as const, /^You answered [\d.]+% of the requests/],
  ])('says how near it was: %j', (challenge, text) => {
    const { sim } = play({ ...LEVELS[0]!, challenge }, SOLUTIONS['hello-world']!);
    expect(nearMisses(sim)).toEqual([expect.stringMatching(text)]);
  });

  it.each([
    ['breaches', { breaches: 5 }, 'breaches (5)'],
    ['late files', { slow: 600 }, 'came late'],
    ['failures', { failed: 30 }, 'failed requests (30)'],
  ])('says that the budget went on %s', (_, totals, text) => {
    const { sim } = play(LEVELS[0]!, SOLUTIONS['hello-world']!);
    Object.assign(sim.totals, totals);
    sim.errorBudget = sim.level.errorBudget - 32;
    expect(nearMisses(sim)[0]).toContain(text);
  });
});
