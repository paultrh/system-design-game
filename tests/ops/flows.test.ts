import { describe, expect, it } from 'vitest';
import { pathOf } from '../../src/core/ops/flows';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, TrafficKind } from '../../src/core/ops/types';

/** A board with these parts, and the kinds at both ends of each wire that a traffic uses. */
function trace(
  parts: ComponentKind[],
  links: [number, number][],
  kind: TrafficKind,
): (readonly [ComponentKind, ComponentKind])[] {
  const level = {
    ...LEVELS[0]!,
    prebuilt: { nodes: parts.map((part, x) => ({ kind: part, x: x + 1, y: 4 })), links },
  };
  const sim = new OpsSim(level, 1);
  const { nodes, links: wires } = sim.topology;
  return [...pathOf(sim.topology, sim.sources, kind)].map((id) => {
    const { from, to } = wires.get(id)!;
    return [nodes.get(from)!.kind, nodes.get(to)!.kind] as const;
  });
}

describe('tracing a kind of traffic', () => {
  const parts: ComponentKind[] = ['lb', 'server', 'cache', 'db', 'queue', 'worker'];
  const links: [number, number][] = [
    [-1, 0],
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 3],
    [1, 4],
    [4, 5],
    [5, 3],
  ];

  it('sends reads through the cache, and misses on to the database', () => {
    expect(trace(parts, links, 'read')).toEqual([
      ['internet', 'lb'],
      ['lb', 'server'],
      ['server', 'cache'],
      ['cache', 'db'],
    ]);
  });

  it('sends writes through the queue and its worker', () => {
    expect(trace(parts, links, 'write')).toEqual([
      ['internet', 'lb'],
      ['lb', 'server'],
      ['server', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
    ]);
  });

  it('shows nothing past the point where the way ends', () => {
    expect(trace(['server'], [[-1, 0]], 'read')).toEqual([['internet', 'server']]);
  });
});
