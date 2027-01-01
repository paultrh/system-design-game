import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Campaign from '../../src/client/campaign/atlas';
import type { Act, City } from '../../src/client/campaign/atlas';
import { actAt } from '../../src/client/campaign/city/borders';
import { outline } from '../../src/client/campaign/city/brushes';
import { DISTRICTS } from '../../src/client/campaign/city/districts';
import { NAME, STOP, linesOf, nameSize } from '../../src/client/campaign/city/road';
import { around, bounds, box, meet, moved, strip } from '../../src/client/campaign/city/shapes';
import type { Shape } from '../../src/client/campaign/city/shapes';
import { walkAlong } from '../../src/client/campaign/path';
import { countWon, currentStop, stateOf } from '../../src/client/campaign/progress';
import { LEVELS } from '../../src/core/ops/levels';
import { interviewsOf } from '../../src/core/interview';

const won = (count: number) => Object.fromEntries(LEVELS.slice(0, count).map(({ id }) => [id, 1]));
type Atlas = typeof Campaign;

interface Thing {
  what: string;
  shape: Shape;
}

/** What has to be seen: the road as it is painted, the stops, their names, and the signs. */
function sights({ stops, signs }: City): Thing[] {
  return [
    ...stops.flatMap(({ way, cases }) => [
      ...strip(walkAlong(way), 14).map((shape) => ({ what: 'the road', shape })),
      ...(cases ? strip(walkAlong([cases.way]), 7) : []).map((shape) => ({
        what: 'a side road',
        shape,
      })),
    ]),
    ...plates({ stops, signs }),
  ];
}

/** What is written, and what can be pressed. */
const plates = ({ stops, signs }: Pick<City, 'stops' | 'signs'>): Thing[] => [
  ...stops.flatMap(({ kind, at, name, room, cases }) => {
    const found: Thing[] = [];
    if (kind !== 'gate') {
      const { width, height } = nameSize(name, room);
      const left = at.dx > 0 ? at.x - NAME.inward : at.x + NAME.inward - width;
      found.push(
        { what: `the stop of ${name}`, shape: around({ x: at.x, y: at.y + 2 }, STOP, STOP + 4) },
        { what: `the name of ${name}`, shape: box(left, at.y + NAME.down, width, height - 2) },
      );
    }
    if (cases)
      found.push({
        what: 'some cases',
        shape: around({ x: cases.at.x, y: cases.at.y + 7 }, 50, 60),
      });
    return found;
  }),
  ...signs.map(({ x, y, width }, i) => ({ what: `sign ${i + 1}`, shape: box(x, y, width, 52) })),
];

/** All that is built. */
function scenery({ buildings, stops, airport }: City): Thing[] {
  const looks = DISTRICTS.map((district) => district.buildings.map(outline));
  return [
    ...buildings.map(({ act, look, at }) => ({
      what: `building ${look} of act ${act + 1}`,
      shape: moved(looks[act]![look]!, at),
    })),
    ...stops.flatMap(({ company, name }) =>
      company
        ? [
            {
              what: `the company of ${name}`,
              shape: moved(outline(company.drawing), company.at, company.size),
            },
          ]
        : [],
    ),
    { what: 'the airport', shape: moved(outline(airport.drawing), airport.at, airport.size) },
  ];
}

function collisions(some: readonly Thing[], others: readonly Thing[]): string[] {
  const all = others.map((other) => ({ ...other, near: bounds(other.shape) }));
  return some.flatMap(({ what, shape }) => {
    const { left, right, top, bottom } = bounds(shape);
    return all
      .filter(
        ({ near }) =>
          near.left < right && near.right > left && near.top < bottom && near.bottom > top,
      )
      .filter((other) => other.shape !== shape && meet(shape, other.shape))
      .map((other) => `${what} is on ${other.what}`);
  });
}

describe.each(['en', 'fr', 'es'] as const)('the city in %s', (language) => {
  let atlas: Atlas;
  let cities: City[];

  // A text is translated when its module is loaded.
  beforeAll(async () => {
    vi.resetModules();
    const { setLanguage } = await import('../../src/core/shared/i18n');
    const texts = (name: string) =>
      language === 'en'
        ? {}
        : (JSON.parse(readFileSync(`src/locales/${language}/${name}.json`, 'utf8')) as object);
    setLanguage(language, { ...texts('campaign'), ...texts('game'), ...texts('interviews') });
    atlas = await import('../../src/client/campaign/atlas');
    cities = atlas.WIDTHS.map((width) => atlas.atlas(width));
  }, 120_000);
  afterAll(() => vi.resetModules());

  it('goes by every level, in order, and by every interview case', () => {
    const acts = atlas.acts();
    expect(acts.flatMap(({ levels }) => levels.map(({ id }) => id))).toEqual(
      LEVELS.map(({ id }) => id),
    );
    for (const { act, firstStop, levels, cases } of acts) {
      if (levels[0]) expect(LEVELS[firstStop]!.id).toBe(levels[0].id);
      expect(cases.map(({ id }) => id)).toEqual(interviewsOf(act).map(({ id }) => id));
    }
    for (const city of cities) {
      const stops = atlas.places(city);
      expect(stops.map(({ id }) => id)).toEqual([...LEVELS.map(({ id }) => id), undefined]);
      expect(city.stops.filter((stop) => stop.cases)).toHaveLength(
        acts.filter(({ cases }) => cases.length > 0).length,
      );
      expect(city.signs).toHaveLength(acts.length);
    }
  });

  it('has a road without a gap, from the bottom up', () => {
    for (const { stops, width, bottom, top } of cities) {
      // It comes from outside the map.
      const start = stops[0]!.way[0]![0];
      expect(start.y > bottom || start.x > width).toBe(true);
      stops.forEach(({ way, at }, i) => {
        const before = stops[i - 1];
        if (before) {
          expect(way[0]![0]).toMatchObject({ x: before.at.x, y: before.at.y });
          expect(at.y).toBeLessThan(before.at.y);
        }
        way.forEach((curve, j) => j > 0 && expect(curve[0]).toEqual(way[j - 1]![3]));
        expect(way.at(-1)![3]).toMatchObject({ x: at.x, y: at.y });
      });
      expect(top).toBeLessThan(stops.at(-1)!.at.y);
    }
  });

  it('lets nothing cover the road, a stop, a name or a sign', () => {
    for (const city of cities) {
      expect([city.width, ...collisions(scenery(city), sights(city))]).toEqual([city.width]);
    }
  });

  it('keeps names, signs and stops apart, off the road, and on the map', () => {
    for (const city of cities) {
      const read = plates(city);
      const roads = sights(city).filter(({ what }) => what === 'the road');
      const inside = roads.filter(({ shape }) => bounds(shape).bottom < 30);
      const written = read.filter(({ what }) => /name|sign|cases/.test(what));
      expect([city.width, ...collisions(read, read)]).toEqual([city.width]);
      expect([city.width, ...collisions(written, roads)]).toEqual([city.width]);
      for (const { shape } of [...read, ...inside]) {
        const { left, right } = bounds(shape);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(city.width);
      }
    }
  });

  it('has each company and each sign in the district of its act', () => {
    for (const { stops, signs, borders } of cities) {
      expect(borders).toHaveLength(DISTRICTS.length - 1);
      for (const { act, at, kind, company } of stops) {
        if (kind !== 'gate') expect(actAt(borders, at)).toBe(act);
        if (company) expect(actAt(borders, company.at)).toBe(act);
      }
      signs.forEach(({ x, y }, act) => expect(actAt(borders, { x, y })).toBe(act));
    }
  });

  it('flies over no name and no stop, and sails under no company', () => {
    for (const city of cities) {
      const ways = (kind: string) => city.trips.filter((trip) => trip.kind === kind);
      const [helicopter] = ways('helicopter');
      const boats = ways('boat');
      expect(boats.length).toBeGreaterThan(2);
      expect(helicopter).toBeDefined();
      const shadow = (at: { x: number; y: number }, w: number, h: number) =>
        ({ what: 'it', shape: around({ x: at.x, y: at.y - h / 2 + 8 }, w, h) }) as Thing;
      const flown = helicopter!.way.map((at) => shadow(at, 80, 36));
      expect([city.width, ...collisions(flown, plates(city))]).toEqual([city.width]);
      const sailed = boats.flatMap(({ way }) => way.map((at) => shadow(at, 52, 34)));
      expect([city.width, ...collisions(sailed, scenery(city))]).toEqual([city.width]);
    }
  });

  it('leads from any stop to any later one', () => {
    const city = cities[0]!;
    const stops = atlas.places(city);
    for (const [from, to] of [
      [0, 1],
      [2, 3],
      [0, LEVELS.length],
    ] as const) {
      const way = atlas.route(city, from, to);
      expect(way[0]![0]).toMatchObject({ x: stops[from]!.at.x, y: stops[from]!.at.y });
      expect(way.at(-1)![3]).toMatchObject({ x: stops[to]!.at.x, y: stops[to]!.at.y });
    }
    expect(atlas.route(city, 3, 3)).toEqual([]);
  });
});

it('has room for more levels than any act has today', async () => {
  const { atlas, acts, places } = await import('../../src/client/campaign/atlas');
  const [first] = LEVELS;
  let firstStop = 0;
  const story = acts().map((act): Act => {
    const count = act.levels.length === 0 ? 0 : 10;
    const levels = Array.from({ length: count }, (_, i) => ({ ...first!, id: `new-${i}` }));
    firstStop += count;
    return { ...act, levels, firstStop: firstStop - count };
  });
  for (const width of [380, 700, 1160]) {
    const city = atlas(width, story);
    expect(places(city)).toHaveLength(1 + 10 * (story.length - 1));
    expect(collisions(scenery(city), sights(city))).toEqual([]);
  }
});

it('breaks a name between its words only', () => {
  expect(linesOf('Hug of Death', 156)).toEqual(['Hug of Death']);
  expect(linesOf('Works on My Machine', 156)).toEqual(['Works on My', 'Machine']);
  expect(linesOf('Extraordinarily', 60)).toEqual(['Extraordinarily']);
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
