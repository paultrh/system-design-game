import { expect, it } from 'vitest';
import {
  BANDS,
  helpersOf,
  isRight,
  limitsOf,
  partToCall,
  peakOf,
  wasOvertaken,
} from '../../src/core/ops/call';
import { expectedLoads } from '../../src/core/ops/capacity';
import { COMPONENTS } from '../../src/core/ops/components';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import type { OpsNode } from '../../src/core/ops/types';
import { play } from './playthrough';

const right = (load: number, onPaper?: number) =>
  BANDS.flatMap((_, band) => (isRight({ nodeId: 1, band, onPaper }, load) ? [band] : []));

it('has one right answer, or two at the border between them', () => {
  expect(right(0.2)).toEqual([0]);
  expect(right(0.6)).toEqual([1]);
  expect(right(0.76)).toEqual([1, 2]);
  expect(right(0.9)).toEqual([2]);
  expect(right(1.6)).toEqual([3]);
});

it('accepts a sum that was done well, although the crowd came unevenly', () => {
  expect(right(0.83, 0.67)).toEqual([1, 2]);
  // Three times the sum is no uneven crowd. The sum was still right, and the player hears that more came on top.
  expect(right(1.69, 0.6)).toEqual([1, 3]);
  expect(wasOvertaken({ nodeId: 1, band: 1, onPaper: 0.53 }, 1.69)).toBe(true);
  expect(wasOvertaken({ nodeId: 1, band: 1, onPaper: 0.67 }, 0.83)).toBe(false);
  expect(wasOvertaken({ nodeId: 1, band: 3, onPaper: 0.53 }, 1.69)).toBe(false);
});

it('asks about a part whose load can be worked out, and gives the numbers for it', () => {
  let asked = 0;
  for (const level of LEVELS.filter(({ unwarned }) => unwarned)) {
    play(level, SOLUTIONS[level.id]!, {
      beforeWave: (sim) => {
        const part = partToCall(sim);
        if (!part) return;
        asked++;
        expect(['proxy', 'queue']).not.toContain(COMPONENTS[part.kind].role);
        expect(limitsOf(sim, part), `${level.id}: ${part.name}`).not.toEqual([]);
      },
    });
  }
  expect(asked).toBeGreaterThan(50);
});

it('has nothing to ask about an empty board', () => {
  expect(partToCall(new OpsSim(levelById('prime-time')!))).toBeNull();
});

it('says who else shares the work, and what keeps some of it away', () => {
  const level = levelById('hot-key')!;
  play(level, SOLUTIONS[level.id]!, {
    beforeWave: (sim) => {
      const shard = [...sim.nodes].find(({ kind }) => kind === 'db')!;
      expect(helpersOf(sim, shard).twins).toBe(2);
    },
  });
});

/** The sum that the table asks for. */
const onTable = (sim: OpsSim, node: OpsNode) =>
  limitsOf(sim, node).reduce((sum, { sent, most }) => sum + sent / most, 0);

it('shows a table that gives the same answer as the game, for work that one request brings twice', () => {
  // A sale writes a row and adds to a total, in the same database.
  const level = levelById('dashboard')!;
  const sim = new OpsSim(level);
  const part = partToCall(sim)!;
  expect(part.kind).toBe('db');
  expect(onTable(sim, part)).toBeCloseTo(expectedLoads(sim).get(part.id)!, 1);
});

it('counts the bots that get past the limiter, and says how many that is', () => {
  const level = levelById('script-kiddies')!;
  let asked = 0;
  play(level, SOLUTIONS[level.id]!, {
    beforeWave: (sim) => {
      const part = partToCall(sim);
      if (!part || !sim.wave!.spawns.some(({ kind }) => kind === 'flood')) return;
      const { guard } = helpersOf(sim, part);
      if (!guard) return;
      asked++;
      expect(guard.kind).toBe('limiter');
      expect(limitsOf(sim, part).map(({ kind }) => kind)).toContain('flood');
      const people = expectedLoads(sim, 'page').get(part.id) ?? 0;
      expect(expectedLoads(sim).get(part.id)).toBeGreaterThan(people);
    },
  });
  expect(asked).toBeGreaterThan(0);
});

it('mentions a cache that stands behind a shard router, or a CDN in front of the files', () => {
  const named = (id: string) => {
    const found = new Set<string>();
    play(levelById(id)!, SOLUTIONS[id]!, {
      beforeWave: (sim) => {
        for (const part of sim.nodes) {
          const { cache } = helpersOf(sim, part);
          if (cache) found.add(`${cache.kind} > ${part.kind}`);
        }
      },
    });
    return [...found];
  };
  expect(named('hot-key')).toContain('cache > db');
  expect(named('second-opinion').some((pair) => pair.startsWith('cdn > '))).toBe(true);
});

it('asks how full a group gets with every server that it may start', () => {
  const level = levelById('right-drawer')!;
  let asked = 0;
  play(level, SOLUTIONS[level.id]!, {
    beforeWave: (sim) => {
      const part = partToCall(sim);
      if (part?.kind !== 'asg') return;
      asked++;
      // Before the wave only a few of them run, and the table already counts them all.
      expect(onTable(sim, part)).toBeCloseTo(expectedLoads(sim).get(part.id)!, 1);
    },
  });
  expect(asked).toBeGreaterThan(0);
});

it('measures a group at its full size, and not the line in front of the first server', () => {
  const sim = new OpsSim(levelById('right-drawer')!);
  const { id } = sim.place('asg', 9, 1);
  const group = sim.topology.nodes.get(id!)!;
  const { diary } = sim;
  Object.assign(group, { instances: 1, load: 1.8 });
  diary.watch();
  const alone = peakOf(sim, { nodeId: id!, band: 0 });
  expect(alone).toBeLessThan(0.5);
  Object.assign(group, { instances: COMPONENTS.asg.instances![0], load: 1.2 });
  diary.watch();
  expect(peakOf(sim, { nodeId: id!, band: 0 })).toBe(1.2);
});

it('counts for the part that it asks about, when its double has a shorter way to go', () => {
  let compared = 0;
  for (const level of LEVELS.filter(({ unwarned }) => unwarned)) {
    play(level, SOLUTIONS[level.id]!, {
      beforeWave: (sim) => {
        const part = partToCall(sim);
        if (!part) return;
        const { cache, guard } = helpersOf(sim, part);
        // Several kinds may peak at different moments, and something in front may keep a part away.
        const [limit, ...others] = limitsOf(sim, part);
        if (cache || guard || !limit || others.length > 0) return;
        const { sent, most } = limit;
        expect(sent / most, level.id).toBeCloseTo(expectedLoads(sim).get(part.id)!, 1);
        compared++;
      },
    });
  }
  expect(compared).toBeGreaterThan(0);
});
