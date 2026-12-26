import { describe, expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { pathOf } from '../../src/core/ops/flows';
import type { Level, Region, Spawn } from '../../src/core/ops/level';
import { LEVELS } from '../../src/core/ops/levels';
import {
  entryOf,
  pathLength,
  pingBetween,
  regionAt,
  shoresOf,
  wireLength,
} from '../../src/core/ops/regions';
import { OpsSim } from '../../src/core/ops/sim';
import { BOARD_COLS, BOARD_ROWS } from '../../src/core/ops/types';
import type { ComponentKind, NodeId, TrafficKind } from '../../src/core/ops/types';
import { play } from './playthrough';
import type { Step } from '../../src/core/ops/solution';
import { SOLUTIONS } from './solutions';

const ASIA = { x: 0, y: 7, width: 4, height: 3 };
const REGIONS: readonly Region[] = [
  { name: 'Americas', share: 0.5, ping: 0 },
  { name: 'Asia', share: 0.5, ping: 200, area: ASIA },
];

/** A server and storage at home, and a CDN at `edge` when there is one. */
function world(
  traffic: TrafficKind,
  edge?: { x: number; y: number },
  change: Partial<Level> = {},
): OpsSim {
  const spawns: Spawn[] = [{ kind: traffic, rate: 6 }];
  const sim = new OpsSim({
    ...LEVELS[0]!,
    unlocked: ['server', 'db', 'cdn', 'storage', 'replica'],
    cash: 100_000,
    errorBudget: 10_000,
    regions: REGIONS,
    waves: [{ name: 't', forecast: '', duration: 40, spawns, bonus: 0 }],
    ...change,
  });
  const place = (kind: ComponentKind, x: number, y: number): NodeId => {
    const { id } = sim.place(kind, x, y);
    sim.upgrade(id!);
    return id!;
  };
  const server = place('server', 5, 4);
  sim.link(server, place('db', 8, 4));
  const [home, asia] = sim.sources;
  sim.link(home!.id, server);
  if (edge) {
    const cdn = place('cdn', edge.x, edge.y);
    sim.link(asia!.id, cdn);
    sim.link(cdn, place('storage', 5, 2));
    sim.link(cdn, server);
  } else if (asia) sim.link(asia.id, server);
  return sim;
}

function run(sim: OpsSim): OpsSim {
  expect(sim.startWave()).toEqual({ ok: true });
  while (sim.phase === 'wave') sim.step();
  return sim;
}

describe('geography', () => {
  it('adds the ocean once to a wire that leaves a region, and nothing inside it', () => {
    const inside = { x: 1, y: 8 };
    const alsoInside = { x: 3, y: 8 };
    const home = { x: 5, y: 4 };
    expect(wireLength(REGIONS, inside, alsoInside)).toBe(2);
    expect(wireLength(REGIONS, inside, home)).toBe(pathLength(inside, home) + 20);
    expect(wireLength(REGIONS, home, inside)).toBe(wireLength(REGIONS, inside, home));
    expect(wireLength([], inside, home)).toBe(pathLength(inside, home));
  });

  it('keeps the users near home in a place of their own, a few milliseconds away', () => {
    expect(shoresOf(REGIONS).map(({ name, ping }) => [name, ping])).toEqual([
      ['Americas', 5],
      ['Asia', 200],
    ]);
    const [home] = shoresOf(REGIONS);
    expect(regionAt([home!], entryOf(REGIONS[0]!))).toBe(home);
    expect(pingBetween(REGIONS, entryOf(REGIONS[0]!), { x: 5, y: 4 })).toBe(5);
    // Alone, they need no box. And they give way to a region that stands there.
    expect(shoresOf(REGIONS.slice(0, 1))).toEqual([]);
    const middle = {
      name: 'Oceania',
      share: 0,
      ping: 90,
      area: { x: 0, y: 4, width: 4, height: 3 },
    };
    expect(shoresOf([REGIONS[0]!, middle]).map(({ name }) => name)).toEqual(['Oceania']);
  });

  it('counts both trips between two faraway regions', () => {
    const area = { x: 0, y: 0, width: 4, height: 3 };
    const three = [...REGIONS, { name: 'Europe', share: 0, ping: 90, area }];
    expect(pingBetween(three, { x: 1, y: 1 }, { x: 1, y: 8 })).toBe(290);
  });

  it('gives every level regions that fit on the board and add up', () => {
    const worlds = LEVELS.filter((level) => level.regions);
    expect(worlds.map((level) => level.id)).toEqual([
      'pretty-pictures',
      'side-door',
      'upload-complete',
      'second-opinion',
      'prime-time',
    ]);
    for (const { regions = [], prebuilt } of worlds) {
      expect(regions.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1);
      const [home, ...abroad] = regions;
      expect(home).toMatchObject({ ping: 0 });
      expect(home!.area).toBeUndefined();
      for (const region of abroad) {
        const { x, y, width, height } = region.area!;
        expect(x + width).toBeLessThanOrEqual(BOARD_COLS);
        expect(y + height).toBeLessThanOrEqual(BOARD_ROWS);
        expect(regionAt(regions, entryOf(region))).toBe(region);
      }
      for (const node of prebuilt?.nodes ?? []) expect(regionAt(regions, node)).toBeUndefined();
    }
  });
});

describe('several internet entries', () => {
  it('splits the traffic by share', () => {
    const sim = world('page', undefined, {
      regions: [
        { ...REGIONS[0]!, share: 0.8 },
        { ...REGIONS[1]!, share: 0.2 },
      ],
    });
    const seen = new Map<NodeId, number>();
    sim.startWave();
    while (sim.phase === 'wave') {
      sim.step();
      for (const event of sim.drainEvents()) {
        if (event.type !== 'success') continue;
        seen.set(event.nodeId, (seen.get(event.nodeId) ?? 0) + 1);
      }
    }
    const [home, asia] = sim.sources.map(({ id }) => seen.get(id) ?? 0);
    expect(asia! / (home! + asia!)).toBeGreaterThan(0.13);
    expect(asia! / (home! + asia!)).toBeLessThan(0.27);
  });

  it('will not go live while a region is cut off', () => {
    const sim = world('page');
    const wire = [...sim.topology.links.values()].find((l) => l.from === sim.sources[1]!.id)!;
    sim.unlinkAll([wire.id]);
    expect(sim.startWave()).toMatchObject({
      ok: false,
      reason: 'Connect Asia to something first.',
    });
    expect(advise(sim)[0]).toMatchObject({
      title: 'Asia is not connected yet',
      nodeId: sim.sources[1]!.id,
    });
  });

  it('traces a kind of traffic from every entry', () => {
    const sim = world('page', { x: 3, y: 8 });
    const starts = [...pathOf(sim.topology, sim.sources, 'page')]
      .map((id) => sim.topology.links.get(id)!.from)
      .filter((from) => sim.sources.some(({ id }) => id === from));
    expect(new Set(starts).size).toBe(2);
  });

  it('keeps faraway parts out of a power cut at home', () => {
    const sim = world('page', undefined, { zones: true });
    const abroad = sim.topology.nodes.get(sim.place('server', 2, 7).id!)!;
    const below = sim.topology.nodes.get(sim.place('server', 6, 7).id!)!;
    expect([sim.zoneOf(abroad), sim.zoneOf(below)]).toEqual([null, 'B']);
  });

  it('returns to the same entries after a rewind', () => {
    const sim = world('page', undefined, { errorBudget: 2 });
    run(sim);
    expect(sim.phase).toBe('lost');
    expect(sim.rewind()).toEqual({ ok: true });
    for (const source of sim.sources) {
      expect(sim.topology.nodes.get(source.id)).toBe(source);
      expect(source.slow).toBe(0);
    }
  });
});

describe('distance and the CDN', () => {
  it('makes files late in the faraway region only', () => {
    const sim = world('page');
    sim.startWave();
    while (sim.waveTick < 700) sim.step();
    const [home, asia] = sim.sources;
    expect(home!.slow).toBe(0);
    expect(asia!.slow).toBeGreaterThan(0.9);
    expect(sim.totals.failed).toBe(0);
    expect(sim.errorBudget).toBeLessThan(sim.level.errorBudget);
    expect(advise(sim).map((i) => i.id)).toContain(`far-${asia!.id}`);
  });

  it('is solved by a CDN inside the region, not by one at home', () => {
    const none = run(world('page')).totals.slow;
    const atHome = run(world('page', { x: 3, y: 4 })).totals.slow;
    const inAsia = run(world('page', { x: 3, y: 8 })).totals.slow;
    expect(atHome).toBeGreaterThan(none * 0.8);
    expect(inAsia).toBeLessThan(none * 0.4);
  });

  it('cannot shorten the trip of a request that needs the servers', () => {
    const slowest = (edge?: { x: number; y: number }) => {
      const sim = world('read', edge);
      let age = 0;
      sim.startWave();
      while (sim.phase === 'wave') {
        for (const request of sim.requests.values()) {
          if (request.source === sim.sources[1]!.id) age = Math.max(age, request.age);
        }
        sim.step();
      }
      expect(sim.totals).toMatchObject({ slow: 0, failed: 0 });
      return age;
    };
    expect(slowest({ x: 3, y: 8 })).toBeGreaterThanOrEqual(slowest());
  });

  it('is predicted before the wave, and the warning goes away once the CDN stands there', () => {
    const warned = (sim: OpsSim) => advise(sim).some((i) => i.id.startsWith('far-'));
    expect(warned(world('page'))).toBe(true);
    expect(warned(world('page', { x: 3, y: 4 }))).toBe(true);
    expect(warned(world('page', { x: 3, y: 8 }))).toBe(false);
    expect(warned(world('read'))).toBe(false);
  });

  it.each([
    ['pretty-pictures', 'www2'],
    ['prime-time', 'www3'],
  ])('%s is lost when %s borrows the CDN at home', (id, name) => {
    const level = LEVELS.find((l) => l.id === id)!;
    const own = 'asia';
    const waves = SOLUTIONS[id]!.waves.map((steps, i): Step[] => [
      ...steps.filter((step) => !(step as readonly unknown[]).includes(own)),
      ...(i === 0 ? ([['link', name, 'cdn']] as Step[]) : []),
    ]);
    expect(play(level, { ...SOLUTIONS[id]!, waves }).sim.phase).toBe('lost');
  });
});

it('never rates speed on a board with a single entry', () => {
  const sim = world('page', undefined, { regions: undefined });
  expect(sim.sources).toHaveLength(1);
  expect(sim.internet.name).toBe('Internet');
  sim.move([...sim.nodes].find((n) => n.kind === 'server')!.id, 17, 9);
  expect(run(sim).totals.slow).toBe(0);
});
