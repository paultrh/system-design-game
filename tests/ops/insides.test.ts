import { describe, expect, it } from 'vitest';
import { linesOf } from '../../src/client/ops/inside-view';
import { COMPONENTS } from '../../src/core/ops/components';
import { copiesBetween, hasHood, isFolded, unfold, wiresBetween } from '../../src/core/ops/flat';
import { INSIDES, machinesOf } from '../../src/core/ops/insides';
import type { Inside } from '../../src/core/ops/insides';
import type { Scenario } from '../../src/core/ops/level';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { LIBRARY } from '../../src/core/ops/library';
import { asLevel, linksIn } from '../../src/core/ops/library/system';
import { regionAt } from '../../src/core/ops/regions';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeSteps } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { PARTS } from '../../src/core/ops/stage';
import { BOARD_COLS, BOARD_ROWS } from '../../src/core/ops/types';
import type { ComponentKind } from '../../src/core/ops/types';
import { readFileSync } from 'node:fs';

/** Not sold as they are: a database that you run, your own way of splitting it, a use of a cache. */
const YOUR_OWN: ComponentKind[] = ['db', 'shard', 'feeds'];

it('shows the inside of all that a provider sells', () => {
  const sold = PARTS.filter((kind) => !YOUR_OWN.includes(kind));
  expect(Object.keys(INSIDES).sort()).toEqual([...sold].sort());
});

describe.each(Object.entries(INSIDES) as [ComponentKind, Inside][])(
  'the inside of %s',
  (kind, { columns, wires, copies = [], ...texts }) => {
    const boxes = columns.flat();
    const columnOf = (id: string) => columns.findIndex((c) => c.some((box) => box.id === id));
    const rowOf = (id: string) => columns[columnOf(id)]!.findIndex((box) => box.id === id);

    it('is small enough to read on a phone', () => {
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      expect(boxes.length).toBeLessThanOrEqual(7);
      expect(columns.length).toBeLessThanOrEqual(3);
      for (const column of columns) expect(column.length).toBeLessThanOrEqual(4);
      for (const text of Object.values(texts)) expect(text.length).toBeLessThanOrEqual(210);
    });

    it('has names that fit, in every language', () => {
      const languages = ['fr', 'es'].map(
        (l) =>
          JSON.parse(readFileSync(`src/locales/${l}/game.json`, 'utf8')) as Record<string, string>,
      );
      for (const { label } of boxes)
        for (const name of [label, ...languages.map((texts) => texts[label] ?? label)])
          for (const line of linesOf(name)) expect(line.length, name).toBeLessThanOrEqual(17);
    });

    it('is drawn from the left to the right, with every box on the way', () => {
      expect(new Set(boxes.map(({ id }) => id)).size).toBe(boxes.length);
      const linked = [...linksIn(wires), ...linksIn(copies)];
      expect(new Set(linked.flat())).toEqual(new Set(boxes.map(({ id }) => id)));
      for (const [from, to] of linksIn(wires)) expect(columnOf(to)).toBe(columnOf(from) + 1);
      for (const [from, to] of linksIn(copies)) {
        expect(columnOf(to)).toBe(columnOf(from));
        expect(rowOf(to)).toBe(rowOf(from) + 1);
      }
    });

    it('has machines for the board if the provider runs it, and only then', () => {
      const machines = machinesOf(kind);
      expect(machines.length > 0).toBe(COMPONENTS[kind].managed !== undefined);
      if (machines.length === 0) return;
      expect(machines.length).toBeGreaterThan(1);
      // The simulation knows who waits, and the drawing says the same.
      expect(machines.map(({ live }) => live)).toEqual(
        COMPONENTS[kind].failover ? ['serves', 'waits'] : machines.map(() => 'serves'),
      );
    });
  },
);

/** Every board that we drew, with its solution in place. */
const BOARDS: [string, () => OpsSim][] = [
  ...LEVELS.map((level): [string, () => OpsSim] => [
    level.id,
    () => {
      const sim = new OpsSim({ ...level, cash: Infinity, arrives: undefined }, 1);
      const names = namesOn(sim, SOLUTIONS[level.id]!);
      level.waves.forEach((_, wave) => takeSteps(sim, names, SOLUTIONS[level.id]!, wave));
      return sim;
    },
  ]),
  ...LIBRARY.flatMap(({ systems }) => systems).map((system): [string, () => OpsSim] => [
    system.id,
    () => new OpsSim(asLevel(system), 1),
  ]),
];

describe.each(BOARDS)('under the hood of %s', (_, boardOf) => {
  const sim = boardOf();
  const tiles = unfold(sim);

  it('is offered if the provider runs something', () => {
    const rented = [...sim.nodes].some(({ kind }) => COMPONENTS[kind].managed);
    if (!sim.level.cloudless) expect(hasHood(sim)).toBe(rented || sim.level.zones === true);
    else expect(hasHood(sim)).toBe(false);
  });

  it('gives every machine a square of its own, on the board and in its region', () => {
    expect(new Set(tiles.map(({ x, y }) => `${x},${y}`)).size).toBe(tiles.length);
    for (const { x, y, node, grouped } of tiles) {
      expect(x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS).toBe(true);
      if (grouped) expect(regionAt(sim.regions, { x, y })).toBe(regionAt(sim.regions, node));
    }
  });

  it('shows all the machines of the drawing, and leaves the other parts where they are', () => {
    const alone = tiles.filter(({ node, grouped }) => !grouped && !isFolded(sim, node));
    for (const { node, x, y } of alone) expect({ x, y }).toEqual({ x: node.x, y: node.y });
    for (const group of Map.groupBy(
      tiles.filter(({ grouped }) => grouped),
      ({ node }) => node,
    ).entries()) {
      const [node, machines] = group;
      const drawn = machines.reduce((sum, { count }) => sum + count, 0);
      expect(drawn).toBe(machinesOf(node.kind).length);
      // One frame goes around them, so nothing else may stand between.
      const [first, last] = [machines[0]!, machines.at(-1)!];
      expect(Math.abs(last.x - first.x) + Math.abs(last.y - first.y)).toBe(machines.length - 1);
    }
  });
});

describe('a board without zones', () => {
  const build = (level: Partial<Scenario> = {}) =>
    new OpsSim({ ...levelById('script-kiddies')!, cash: Infinity, ...level }, 1);
  const of = (sim: OpsSim, kind: ComponentKind) =>
    unfold(sim).filter(({ node }) => node.kind === kind);

  it('shows the machines of the provider, and your servers as they are', () => {
    const sim = build();
    expect(of(sim, 'waf').map(({ grouped, look }) => [grouped, look])).toEqual([
      [true, 'waf'],
      [true, 'waf'],
    ]);
    expect(of(sim, 'server').every(({ grouped, count }) => !grouped && count === 1)).toBe(true);
  });

  it('offers the hood while there is something in it', () => {
    const nodes = [{ kind: 'server' as const, x: 10, y: 3 }];
    const sim = build({ prebuilt: { nodes, links: [] } });
    expect(hasHood(sim)).toBe(false);
    expect(sim.place('waf', 5, 4).ok).toBe(true);
    expect(hasHood(sim)).toBe(true);
    const waf = [...sim.nodes].find(({ kind }) => kind === 'waf')!;
    expect(sim.sell(waf.id).ok).toBe(true);
    expect(hasHood(sim)).toBe(false);
    expect(hasHood(build({ cloudless: true }))).toBe(false);
  });

  it('draws one standby, which gets the changes and no calls', () => {
    const sim = build({
      unlocked: ['server', 'manageddb', 'storage'],
      prebuilt: {
        nodes: [
          { kind: 'server', x: 8, y: 4 },
          { kind: 'manageddb', x: 12, y: 2 },
          { kind: 'storage', x: 12, y: 7 },
        ],
        links: [
          [0, 1],
          [0, 2],
        ],
      },
    });
    const tiles = unfold(sim);
    expect(of(sim, 'manageddb').map(({ half }) => half)).toEqual(['active', 'standby']);
    const wires = wiresBetween(tiles, sim.topology.links.values());
    expect(wires.filter(({ to }) => to.half === 'standby')).toEqual([]);
    expect(wires.filter(({ to }) => to.node.kind === 'storage')).toHaveLength(3);
    // One pair of databases, and three groups of disks.
    expect(copiesBetween(tiles)).toHaveLength(3);
  });

  it('squeezes the machines when the board is full', () => {
    const around = [4, 5, 6].flatMap((x) =>
      [3, 4, 5].map((y) => ({ kind: 'server' as const, x, y })),
    );
    const nodes = around.map((at) =>
      at.x === 5 && at.y === 4 ? { ...at, kind: 'waf' as const } : at,
    );
    expect(of(build({ prebuilt: { nodes, links: [] } }), 'waf')).toMatchObject([
      { x: 5, y: 4, count: 2 },
    ]);
  });

  it('changes nothing in the simulation', () => {
    const play = (look: boolean) => {
      const sim = build();
      sim.startWave();
      for (let i = 0; i < 400; i++) {
        if (look && i % 5 === 0) unfold(sim);
        sim.step();
      }
      return JSON.stringify([sim.cash, sim.totals, [...sim.nodes]]);
    };
    expect(play(true)).toBe(play(false));
  });
});
