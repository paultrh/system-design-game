import { describe, expect, it } from 'vitest';
import type { Scenario } from '../../src/core/ops/level';
import { INTERVIEWS } from '../../src/core/interview';
import { LEVELS } from '../../src/core/ops/levels';
import { LIBRARY } from '../../src/core/ops/library';
import { asLevel } from '../../src/core/ops/library/system';
import { canStand, entryOf, inBothZones, LANE, REGION_LEFT } from '../../src/core/ops/regions';
import { OpsSim } from '../../src/core/ops/sim';
import { BOARD_COLS } from '../../src/core/ops/types';
import { buildsOf } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { exportStage, importStage, newStage } from '../../src/core/ops/stage';

const ZONED: Scenario = { ...LEVELS[0]!, unlocked: ['server', 'cdn', 'lb', 'asg'], zones: true };
ZONED.cash = 5000;
delete ZONED.prebuilt;

const partsOf = (level: Scenario, script = { waves: [] } as Parameters<typeof buildsOf>[1]) =>
  buildsOf(level, script).flatMap(({ parts }) => parts);

/** Every board with zones that we drew. */
const BOARDS: [string, Scenario, ReturnType<typeof partsOf>][] = [
  ...LEVELS.filter(({ zones }) => zones).map((level): (typeof BOARDS)[number] => [
    level.id,
    level,
    partsOf(level, SOLUTIONS[level.id]!),
  ]),
  ...LIBRARY.flatMap(({ systems }) => systems).map((system): (typeof BOARDS)[number] => {
    const level = asLevel(system);
    return [system.id, level, partsOf(level)];
  }),
  ...INTERVIEWS.flatMap(({ id, loadTest }) =>
    [loadTest, ...(loadTest.effects ?? [])].flatMap(({ prebuilt }): typeof BOARDS => {
      const level = { ...ZONED, prebuilt };
      return prebuilt ? [[`interview ${id}`, level, partsOf(level)]] : [];
    }),
  ),
];

describe.each(BOARDS)('the zones of %s', (_, level, parts) => {
  it('hold every machine, and neither the users nor another region', () => {
    const lost = parts.filter(({ kind, x, y }) => !canStand(level, kind, { x, y }).ok);
    expect(lost.filter(({ kind }) => kind !== 'internet')).toEqual([]);
    for (const { kind, x } of parts) if (kind === 'internet') expect(x).toBeLessThan(REGION_LEFT);
    for (const region of level.regions ?? []) {
      expect(entryOf(region).x).toBeLessThan(REGION_LEFT);
      if (region.area) expect(region.area.x + region.area.width).toBeLessThanOrEqual(REGION_LEFT);
    }
  });

  it('do not hold a CDN: it stands near the users', () => {
    for (const part of parts) if (part.kind === 'cdn') expect(part.x).toBeLessThan(REGION_LEFT);
  });
});

describe('a region with two zones', () => {
  it('takes machines inside only, and lets the edge stand outside', () => {
    const sim = new OpsSim(ZONED);
    expect(sim.place('server', REGION_LEFT - 1, 2).ok).toBe(false);
    expect(sim.place('cdn', REGION_LEFT - 1, 2).ok).toBe(true);
    expect(sim.place('lb', REGION_LEFT - 1, 4).ok).toBe(false);
    const server = sim.place('server', REGION_LEFT, 2);
    expect(server.ok).toBe(true);
    expect(sim.move(server.id!, REGION_LEFT - 2, 2).ok).toBe(false);
  });

  it('keeps the lane between the zones for what runs in both', () => {
    const sim = new OpsSim(ZONED);
    for (const y of [LANE.top, LANE.bottom]) {
      expect(sim.place('server', 6, y)).toMatchObject({
        reason: 'This runs on one machine: place it in zone A or zone B.',
      });
      expect(sim.place('lb', 6, y).ok).toBe(true);
    }
    for (const y of [LANE.top - 1, LANE.bottom + 1]) {
      expect(sim.place('server', 6, y).ok).toBe(true);
      expect(sim.place('asg', 7, y)).toMatchObject({
        reason: 'This runs in both zones: place it in the lane between them.',
      });
    }
  });

  it('moves a server into the lane when it becomes a group', () => {
    const sim = new OpsSim(ZONED);
    const id = sim.place('server', 8, 2).id!;
    sim.link(sim.internet.id, id);
    expect(sim.evolve(id).ok).toBe(true);
    expect(sim.topology.nodes.get(id)).toMatchObject({ kind: 'asg', x: 8, y: LANE.top });
    expect(sim.topology.targets(sim.internet.id).map((node) => node.id)).toEqual([id]);
  });

  it('refuses a group when the lane is full, and keeps the money', () => {
    const sim = new OpsSim({ ...ZONED, cash: 1e6 });
    const id = sim.place('server', 8, 2).id!;
    for (let x = REGION_LEFT; x < BOARD_COLS; x++)
      for (const y of [LANE.top, LANE.bottom]) expect(sim.place('lb', x, y).ok).toBe(true);
    const { cash } = sim;
    expect(sim.evolve(id)).toMatchObject({ reason: 'There is no room left between the zones.' });
    expect(sim.cash).toBe(cash);
  });

  it('does not limit boards without zones', () => {
    const sim = new OpsSim({ ...ZONED, zones: false });
    expect(sim.place('server', 2, 2).ok).toBe(true);
    expect(sim.place('server', 6, LANE.top).ok).toBe(true);
    expect(sim.place('lb', 7, 0).ok).toBe(true);
  });

  it('knows what runs in both zones', () => {
    const sim = new OpsSim(ZONED);
    const at = (kind: 'lb' | 'server' | 'asg' | 'cdn', x: number, y: number = LANE.top) => {
      const { id } = sim.place(kind, x, y);
      return sim.topology.nodes.get(id!)!;
    };
    expect(inBothZones(at('lb', 5))).toBe(true);
    expect(inBothZones(at('server', 6, 2))).toBe(false);
    expect(inBothZones(at('cdn', 3))).toBe(false);
    const group = at('asg', 8);
    group.instances = 1;
    expect(inBothZones(group)).toBe(false);
    group.instances = 2;
    expect(inBothZones(group)).toBe(true);
  });

  it('moves the parts of an older stage to where they belong', () => {
    const nodes = [
      { kind: 'server' as const, x: 2, y: 3 },
      { kind: 'db' as const, x: REGION_LEFT, y: 3 },
      { kind: 'storage' as const, x: 9, y: 7 },
      { kind: 'worker' as const, x: 12, y: 5 },
    ];
    const stage = {
      ...newStage(),
      zones: true,
      prebuilt: { nodes, links: [[-1, 0] as [number, number]] },
    };
    const read = importStage(exportStage(stage));
    expect(read).toMatchObject({
      stage: {
        prebuilt: {
          nodes: [
            { kind: 'server', x: REGION_LEFT, y: 2 },
            nodes[1],
            { kind: 'storage', x: 9, y: LANE.bottom },
            { kind: 'worker', x: 12, y: LANE.bottom + 1 },
          ],
        },
      },
    });
  });
});
