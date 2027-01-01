import { expect } from 'vitest';
import { COMPONENTS } from '../../src/core/ops/components';
import type { Level, Wave } from '../../src/core/ops/level';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, NodeId } from '../../src/core/ops/types';

export const ALL = Object.keys(COMPONENTS) as ComponentKind[];

/** An empty board with every part, and money for all of them. */
export function sandbox(wave: Partial<Wave>, overrides: Partial<Level> = {}, seed = 1): OpsSim {
  const level = {
    ...LEVELS[0]!,
    own: [],
    unlocked: ALL,
    cash: 100_000,
    errorBudget: 10_000,
    prebuilt: undefined,
    waves: [{ name: 't', forecast: '', duration: 20, spawns: [], bonus: 0, ...wave }],
    ...overrides,
  };
  return new OpsSim(level, seed);
}

/** Builds a chain www → a → b → … and returns the node ids. */
export function chain(sim: OpsSim, ...kinds: ComponentKind[]): NodeId[] {
  let previous = sim.internet.id;
  return kinds.map((kind, i) => {
    const { id } = sim.place(kind, 3 + i * 2, 4) as { id: NodeId };
    expect(sim.link(previous, id)).toEqual({ ok: true });
    previous = id;
    return id;
  });
}

/** Plays one wave to its end. */
export function run(sim: OpsSim, onTick?: () => void): void {
  expect(sim.startWave().ok).toBe(true);
  while (sim.phase === 'wave') {
    sim.step();
    onTick?.();
  }
}

export const node = (sim: OpsSim, id: NodeId | undefined) => sim.topology.nodes.get(id!)!;
