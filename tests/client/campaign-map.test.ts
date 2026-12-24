import { describe, expect, it } from 'vitest';
import { atlas, route } from '../../src/client/campaign/atlas';
import { layoutWorld, pointOn } from '../../src/client/campaign/path';
import type { Point } from '../../src/client/campaign/path';
import { countWon, currentStop, stateOf } from '../../src/client/campaign/progress';
import { LEVELS } from '../../src/core/ops/levels';
import { interviewsOf } from '../../src/core/interview';

const won = (count: number) => Object.fromEntries(LEVELS.slice(0, count).map(({ id }) => [id, 1]));

/** How wide the map is at least, in pixels, for each of the two layouts. */
describe.each([
  ['on a phone', false, 320],
  ['on a wide screen', true, 640],
])('the road %s', (_, wide, width) => {
  const worlds = atlas(wide);
  const pixels = ({ x, y }: Point) => ({ x: (x * width) / 100, y });

  it('goes by every level, in order, and by every interview case', () => {
    expect(worlds.flatMap(({ levels }) => levels)).toEqual(LEVELS);
    for (const { act, firstStop, levels, layout, cases } of worlds) {
      if (levels[0]) expect(LEVELS[firstStop]).toBe(levels[0]);
      expect(layout.stops).toHaveLength(levels.length || 1);
      expect(cases).toEqual(interviewsOf(act));
      expect(Boolean(layout.cases)).toBe(cases.length > 0);
    }
  });

  it('has no gap, and leaves each world where it enters the next', () => {
    worlds.forEach(({ layout }, i) => {
      const { road, stops, height } = layout;
      road.forEach((curve, j) => {
        if (j > 0) expect(curve[0]).toEqual(road[j - 1]![3]);
        if (stops[j]) expect(curve[3]).toEqual(stops[j]);
      });
      const next = worlds[i + 1];
      if (next) expect(road.at(-1)![3]).toEqual({ x: next.layout.road[0]![0].x, y: height });
      else expect(road).toHaveLength(stops.length);
    });
  });

  it('stays on the map, and leaves room for the name of each stop', () => {
    // Half the width of a name.
    const half = wide ? 73 : 69;
    for (const { layout } of worlds) {
      const stops = [...layout.stops, ...(layout.cases ? [layout.cases] : [])].map(pixels);
      stops.forEach((a, i) => {
        expect(a.x - half).toBeGreaterThanOrEqual(0);
        expect(a.x + half).toBeLessThanOrEqual(width);
        expect(a.y + 80).toBeLessThan(layout.height);
        for (const b of stops.slice(i + 1)) {
          const apart = Math.abs(a.x - b.x) >= 2 * half || Math.abs(a.y - b.y) >= 105;
          expect(apart).toBe(true);
        }
      });
      for (const curve of layout.road) {
        for (const t of [0.25, 0.5, 0.75]) {
          const { x } = pixels(pointOn(curve, t));
          expect(x).toBeGreaterThan(20);
          expect(x).toBeLessThan(width - 20);
        }
      }
    }
  });

  it('leads from any stop to any later one', () => {
    for (const [from, to] of [
      [0, 1],
      [2, 3],
      [0, LEVELS.length],
    ] as const) {
      const legs = route(worlds, from, to);
      const stopAt = (index: number) => worlds.flatMap(({ layout }) => layout.stops)[index];
      expect(legs[0]!.curve[0]).toEqual(stopAt(from));
      expect(legs.at(-1)!.curve[3]).toEqual(stopAt(to));
    }
    // Out of one world, and into the next.
    expect(route(worlds, 2, 3).map(({ world }) => world)).toEqual([0, 1]);
    expect(route(worlds, 3, 3)).toEqual([]);
  });
});

it('has room for more levels than any act has today', () => {
  for (const wide of [true, false])
    for (let stops = 1; stops <= 12; stops++) {
      const plan = { stops, cases: true, wide, from: 20, last: false };
      const { stops: placed, height } = layoutWorld(plan);
      expect(new Set(placed.map(({ x, y }) => `${x} ${y}`)).size).toBe(stops);
      expect(Math.max(...placed.map(({ y }) => y))).toBeLessThan(height - 100);
    }
});

describe('the state of a level', () => {
  it('opens one after the other', () => {
    expect([0, 1, 2].map((i) => stateOf(i, {}))).toEqual(['next', 'locked', 'locked']);
    expect([0, 1, 2].map((i) => stateOf(i, won(1)))).toEqual(['done', 'next', 'locked']);
    expect([0, 1, 2].map((i) => stateOf(i, {}, true))).toEqual(['next', 'open', 'open']);
    expect(currentStop(won(LEVELS.length))).toBe(LEVELS.length);
  });

  it('stays open where the player has been, when a level is added before', () => {
    const stars = { [LEVELS[1]!.id]: 3, [LEVELS[4]!.id]: 2 };
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => stateOf(i, stars))).toEqual([
      'next',
      'done',
      'open',
      'open',
      'done',
      'open',
      'locked',
    ]);
    expect(countWon({ ...stars, unknown: 3 })).toBe(2);
  });
});
