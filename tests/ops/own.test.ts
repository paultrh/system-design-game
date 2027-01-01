import { describe, expect, it } from 'vitest';
import { COMPONENTS } from '../../src/core/ops/components';
import { isRented } from '../../src/core/ops/flat';
import { earnedIn, LEVELS, levelById } from '../../src/core/ops/levels';
import { offeredParts } from '../../src/core/ops/offer';
import { postMortem } from '../../src/core/ops/post-mortem';
import type { OpsSim } from '../../src/core/ops/sim';
import { buildsOf } from '../../src/core/ops/solution';
import type { ComponentKind, OpsNode } from '../../src/core/ops/types';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';
import { chain, sandbox } from './sandbox';

const KINDS = Object.keys(COMPONENTS) as ComponentKind[];
const node = (sim: OpsSim, id: number): OpsNode => sim.topology.nodes.get(id)!;
const run = (sim: OpsSim, seconds: number) => {
  for (let i = 0; i < seconds * 20 && sim.phase === 'wave'; i++) sim.step();
};

describe('what a provider sells', () => {
  it('is earned once, by a level that builds it by hand', () => {
    for (const kind of KINDS.filter((k) => COMPONENTS[k].managed)) {
      const level = earnedIn(kind);
      expect(level, `No level \`earns\` ${kind}`).toBeDefined();
      expect(LEVELS.filter(({ earns }) => earns === kind)).toHaveLength(1);
      const base = KINDS.find((other) => COMPONENTS[other].evolvesInto === kind);
      const { parts } = buildsOf(level!, SOLUTIONS[level!.id]!).at(-1)!;
      const built = parts.map((part) => part.kind);
      expect(built.includes(kind) || (base !== undefined && built.includes(base))).toBe(true);
    }
  });

  it('is never rented, nor on sale, before it was earned', () => {
    LEVELS.forEach((level, i) => {
      const { sim } = play(level, SOLUTIONS[level.id]!);
      const earned = LEVELS.slice(0, i).map(({ earns }) => earns);
      const used = [...sim.nodes].filter(isRented).map(({ kind }) => kind);
      for (const kind of used) expect([...earned, level.earns], level.id).toContain(kind);
      // A new way to rent may be shown by the level that earns it.
      for (const kind of offeredParts(sim)) {
        const replaces = KINDS.some((other) => COMPONENTS[other].evolvesInto === kind);
        if (replaces && COMPONENTS[kind].managed) expect([...earned, level.earns]).toContain(kind);
      }
    });
  });

  it('stays on sale wherever its simple version is, once it was earned', () => {
    expect(levelById('lights-out')!.unlocked).not.toContain('manageddb');
    expect(levelById('second-opinion')!.unlocked).toEqual(
      expect.arrayContaining(['manageddb', 'managedcache', 'functions']),
    );
  });
});

describe('a level about a pair', () => {
  it.each([
    ['count-together', 'rl2'],
    ['right-drawer', 'kv2'],
    ['typing', 'q2'],
    ['dashboard', 'log2'],
    ['upload-complete', 'st2'],
  ])('%s is lost with a single machine, and says why', (id, second) => {
    const solution = SOLUTIONS[id]!;
    const waves = solution.waves.map((wave) =>
      wave.filter((step) => !step.some((word) => word === second)),
    );
    for (const seed of [1, 2, 3]) {
      const { sim } = play(levelById(id)!, { ...solution, waves }, { seed });
      expect(sim.phase).toBe('lost');
      expect(postMortem(sim).cause?.id).toBe('alone');
    }
  });
});

describe('a machine of your own', () => {
  const sandboxed = (own: ComponentKind[], wave = {}) =>
    sandbox({ duration: 20, ...wave }, { own });

  it('is alone until it has a twin, and one twin is enough', () => {
    const sim = sandboxed(['lb', 'cdn']);
    const [a, b, c] = [2, 4, 6].map((y) => sim.place('lb', 4, y).id!) as [number, number, number];
    expect(sim.topology.twinOf(node(sim, a))).toBeUndefined();
    expect(sim.link(a, b).ok).toBe(true);
    expect(sim.topology.twinOf(node(sim, b))?.id).toBe(a);
    expect(sim.link(b, a).ok).toBe(false);
    expect(sim.link(b, c).ok).toBe(false);
    // Two cities do not take over from each other.
    expect(sim.link(sim.place('cdn', 2, 1).id!, sim.place('cdn', 2, 3).id!).ok).toBe(false);
  });

  it('needs no twin once the provider runs it', () => {
    const sim = sandboxed([]);
    const { ok } = sim.link(sim.place('lb', 4, 2).id!, sim.place('lb', 4, 6).id!);
    expect(ok).toBe(false);
  });

  const failuresOfBalancer = (paired: boolean) => {
    const sim = sandboxed(['lb'], {
      spawns: [{ kind: 'page', rate: 5 }],
      incidents: [{ at: 4, type: 'crash', target: 'lb' }],
    });
    const [lb, server] = chain(sim, 'lb', 'server') as [number, number];
    if (paired) {
      const twin = sim.place('lb', 4, 8).id!;
      sim.link(lb, twin);
      sim.link(twin, server);
    }
    sim.startWave();
    run(sim, 20);
    return sim.totals.failed;
  };

  it('hands its address to its twin', () => {
    expect(failuresOfBalancer(false)).toBeGreaterThan(15);
    expect(failuresOfBalancer(true)).toBeLessThan(5);
  });

  const lostJobs = (paired: boolean) => {
    const sim = sandboxed(['queue'], {
      spawns: [{ kind: 'write', rate: 12 }],
      incidents: [{ at: 6, type: 'crash', target: 'queue' }],
    });
    const [server, queue, worker, db] = chain(sim, 'server', 'queue', 'worker', 'db') as number[];
    if (paired) {
      const twin = sim.place('queue', 8, 8).id!;
      sim.link(queue!, twin);
      sim.link(server!, twin);
      sim.link(twin, worker!);
    }
    expect(db).toBeDefined();
    sim.startWave();
    run(sim, 20);
    return sim.totals.failures.lost;
  };

  it('takes its jobs with it, unless a twin has a copy', () => {
    expect(lostJobs(false)).toBeGreaterThan(0);
    expect(lostJobs(true)).toBe(0);
  });
});
