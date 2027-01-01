import { t } from '../../core/shared/i18n';
import { interviewsOf } from '../../core/interview';
import type { Interview } from '../../core/interview/types';
import { ACTS, LEVELS } from '../../core/ops/levels';
import type { Level } from '../../core/ops/level';
import { walkAlong } from './path';
import type { Curve, Point } from './path';
import { TILE, outline, place } from './city/brushes';
import type { Drawing } from './city/brushes';
import { actAt, smooth, thread } from './city/borders';
import type { Border } from './city/borders';
import { DISTRICTS, airport } from './city/districts';
import { WIDE, layRoad } from './city/road';
import type { Halt, Random, Sign, Stop, Taken } from './city/road';
import { around, meet, moved } from './city/shapes';
import type { Ground, Shape } from './city/shapes';

/** One act of the campaign. */
export interface Act {
  /** From 1. */
  act: number;
  title: string;
  /** None in the last act, where the road ends. */
  levels: readonly Level[];
  cases: readonly Interview[];
  /** Counted over the whole campaign: its first level, or the end of the road. */
  firstStop: number;
}

export const acts = (): Act[] =>
  [...ACTS, t('Act VIII: Expert cases')].map((title, i) => {
    const levels = LEVELS.filter((level) => level.act === title);
    const firstStop = levels[0] ? LEVELS.indexOf(levels[0]) : LEVELS.length;
    return { act: i + 1, title, levels, cases: interviewsOf(i + 1), firstStop };
  });

/** Something that is always on its way, and what it is. */
export interface Trip {
  kind: 'boat' | 'car' | 'helicopter';
  way: readonly Point[];
  /** Streets go in two directions. */
  along?: 'x' | 'y';
  act: number;
}

export interface Building {
  at: Point;
  act: number;
  /** One of the buildings of its district. */
  look: number;
}

/** The whole campaign, as a city. All positions are in pixels. The first level is at y = 0, and the road goes up. */
export interface City {
  width: number;
  /** The highest place of the map, which is negative. */
  top: number;
  bottom: number;
  /** The levels and the end of the road, and the gates between the acts. */
  stops: readonly Stop[];
  borders: readonly Border[];
  /** The name of each act. */
  signs: readonly Sign[];
  buildings: readonly Building[];
  airport: { at: Point; size: number; runway: number; drawing: Drawing };
  trips: readonly Trip[];
  taken: Ground<Taken>['taken'];
}

const BOTTOM = 260;
/** Side streets, in tiles. The buildings stand between them. */
const BLOCK = 5;

export const signText = (title: string) => {
  const [number = '', name = ''] = title.split(/\s*:\s*/);
  return { number, name: name.charAt(0).toUpperCase() + name.slice(1) };
};

/**
 * The widths that cities are made for, so that all of them can be tested. The map shows the largest that fits, and a very
 * narrow screen shows the first one smaller.
 */
export const WIDTHS: readonly number[] = [
  ...Array.from({ length: 17 }, (_, i) => 380 + i * 20),
  ...Array.from({ length: 12 }, (_, i) => 720 + i * 40),
];
export const cityWidth = (space: number): number =>
  WIDTHS.findLast((width) => width <= space) ?? WIDTHS[0]!;

/** The same width always gives the same city. When a road gets stuck, the next one is tried. */
export function atlas(width: number, story: readonly Act[] = acts()): City {
  const halts = story.flatMap(({ act, title, levels, cases }): Halt[] => {
    const isLast = act === story.length;
    const { number, name } = signText(title);
    const sign = Math.ceil(Math.max(name.length * 9.4, (number.length + 8) * 7.6) + 28);
    const halts: Omit<Halt, 'sign'>[] = [
      ...levels.map(({ id, title }) => ({
        kind: 'level' as const,
        act: act - 1,
        id,
        name: title,
        hasCases: false,
      })),
      {
        kind: isLast ? 'end' : 'gate',
        act: act - 1,
        name: isLast ? t('The end of the road') : '',
        hasCases: cases.length > 0,
      },
    ];
    return halts.map((halt, i) => ({ ...halt, sign: i === 0 ? sign : 0 }));
  });
  for (let seed = 1; seed < 60; seed++) {
    const city = build(halts, width, dice(seed));
    if (city) return city;
  }
  throw new Error(`No road fits on a map of ${width} pixels.`);
}

/** Random numbers that are always the same. */
function dice(seed: number): Random {
  let state = seed * 7919;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 2 ** 32;
  };
}

function build(halts: readonly Halt[], width: number, random: Random): City | undefined {
  const road = layRoad(halts, width, random);
  if (!road) return undefined;
  const { stops, borders, signs, ground } = road;

  const highest = Math.min(...ground.taken.flatMap(({ shape }) => shape.map(({ y }) => y)));
  const field = layAirport(width, highest);
  for (const { shape, kind, owner } of ground.taken.filter(({ kind }) => kind === 'company'))
    ground.take(kind, grown(shape, 1.14), owner);
  const { top, ...port } = field;
  const base = { width, top, bottom: BOTTOM, stops, borders, signs, airport: port };
  const sailing = boats(base);
  // The rivers are taken already. This one is out at sea.
  const [from, to] = sailing.at(-1)!.way;
  ground.take('border', [
    { x: from!.x, y: from!.y - 36 },
    { x: to!.x, y: to!.y - 36 },
    { x: to!.x, y: to!.y + 14 },
    { x: from!.x, y: from!.y + 14 },
  ]);
  return {
    ...base,
    buildings: fill(base, ground, field.island, random),
    trips: [...sailing, ...cars(base, random), ...helicopter(base, ground)],
    taken: ground.taken,
  };
}

function grown(shape: Shape, by: number): Shape {
  const middle = (axis: 'x' | 'y') =>
    shape.reduce((sum, point) => sum + point[axis], 0) / shape.length;
  const [x, y] = [middle('x'), middle('y')];
  return shape.map((p) => ({ x: x + (p.x - x) * by, y: y + (p.y - y) * by }));
}

function layAirport(width: number, highest: number) {
  const isWide = width >= WIDE;
  const [runway, size] = isWide ? [15, 1.15] : [9, Math.min(0.86, width / 440)];
  const drawing = airport(runway);
  const shape = outline(drawing);
  const reach = (axis: 'x' | 'y') => shape.map((point) => point[axis] * size);
  const middle = (Math.min(...reach('x')) + Math.max(...reach('x'))) / 2;
  const at = {
    x: Math.round(width / 2 - middle),
    y: Math.round(highest - 26 - Math.max(...reach('y'))),
  };
  const island = moved(shape, at, size);
  const top = Math.round(Math.min(...island.map(({ y }) => y)) - 70);
  return { at, size, runway, drawing, island, top };
}

type Base = Omit<City, 'buildings' | 'trips' | 'taken'>;

/** Tiles start in the middle of the map. */
const onScreen = (width: number, x: number, y: number): Point => {
  const at = place(x, y);
  return { x: at.x + width / 2, y: at.y };
};
function* blocks({ width, top, bottom }: Base): Generator<[number, number]> {
  const [across, low, high] = [
    width / 2 / TILE.x / BLOCK + 1,
    top / TILE.y / BLOCK - 1,
    bottom / TILE.y / BLOCK + 1,
  ];
  // x - y says how far to the right, x + y how far down.
  for (let down = Math.floor(low); down <= high; down++)
    for (let right = -Math.ceil(across) - 1; right <= across; right++)
      if ((down + right) % 2 === 0)
        yield [((down + right) / 2) * BLOCK, ((down - right) / 2) * BLOCK];
}

/** Everything else fills the blocks, and gives way. */
function fill(base: Base, ground: Ground<Taken>, island: Shape, random: Random): Building[] {
  const shapes = DISTRICTS.map(({ buildings }) => buildings.map(outline));
  const { width, top, bottom, borders } = base;
  const found: (Building & { shape: Shape })[] = [];
  const plots = [0.55, 2.5];
  for (const [bx, by] of blocks(base))
    for (const x of plots)
      for (const y of plots) {
        const at = onScreen(width, bx + x, by + y);
        const [isBuilt, luck] = [random(), random()];
        if (at.x < -50 || at.x > width + 50 || at.y < top - 40 || at.y > bottom + 60) continue;
        const act = actAt(borders, { x: at.x, y: at.y + 24 });
        if (isBuilt > DISTRICTS[act]!.density) continue;
        const looks = shapes[act]!;
        for (let i = 0; i < 4; i++) {
          const look = (Math.floor(luck * looks.length) + i) % looks.length;
          const shape = moved(looks[look]!, at);
          if (!ground.isFree(shape) || meet(shape, island)) continue;
          found.push({ at, act, look, shape });
          break;
        }
      }
  // What is further down stands in front.
  return found.sort((a, b) => a.at.y - b.at.y).map(({ at, act, look }) => ({ at, act, look }));
}

/** On each river, and out at sea. */
function boats({ borders, width, airport: { at } }: Base): Trip[] {
  const rivers = borders.flatMap(({ points }, i): Trip[] =>
    DISTRICTS[i + 1]!.border === 'river' ? [{ kind: 'boat', way: points, act: i + 1 }] : [],
  );
  const y = at.y - 34;
  const sea = [
    { x: -60, y: y + 20 },
    { x: width + 60, y: y + 50 },
  ];
  return [...rivers, { kind: 'boat', way: sea, act: borders.length }];
}

/** On the side streets, between the houses. */
function cars({ borders, width, stops }: Base, random: Random): Trip[] {
  return borders.flatMap((_, act): Trip[] => {
    const heights = stops.filter((stop) => stop.act === act).map(({ at }) => at.y);
    const [low, high] = [Math.max(...heights), Math.min(...heights)];
    return (['x', 'y'] as const).flatMap((along) => {
      const runs = Array.from({ length: 6 }, () => {
        const start = { x: random() * width, y: high + random() * (low - high) };
        return run(start, along, width, (at) => actAt(borders, at) === act && isDry(borders, at));
      });
      const longest = runs.sort((a, b) => b.length - a.length)[0]!;
      if (longest.length < 8) return [];
      return [{ kind: 'car', way: [longest[0]!, longest.at(-1)!], along, act }];
    });
  });
}

const isDry = (borders: readonly Border[], at: Point) =>
  borders.every(({ points }) =>
    points.every(({ x, y }) => Math.abs(x - at.x) > 40 || Math.abs(y - at.y) > 60),
  );

/** The whole tiles of a street, one after the other, for as long as it is open. */
function run(
  near: Point,
  along: 'x' | 'y',
  width: number,
  isOpen: (at: Point) => boolean,
): Point[] {
  const [right, down] = [(near.x - width / 2) / TILE.x, near.y / TILE.y];
  const tile = { x: (down + right) / 2, y: (down - right) / 2 };
  const across = along === 'x' ? 'y' : 'x';
  tile[across] = Math.round(tile[across] / BLOCK) * BLOCK;
  const at = (step: number) =>
    along === 'x' ? onScreen(width, tile.x + step, tile.y) : onScreen(width, tile.x, tile.y + step);
  const isRoad = (step: number) => {
    const point = at(step);
    return point.x > -30 && point.x < width + 30 && isOpen(point);
  };
  let [first, last] = [0, 0];
  if (!isRoad(0)) return [];
  while (isRoad(first - 1)) first--;
  while (isRoad(last + 1)) last++;
  return Array.from({ length: last - first + 1 }, (_, i) => at(first + i));
}

/** What a helicopter may not fly over. It crosses the road, which takes it a moment. */
const LOW: readonly Taken[] = ['stop', 'name', 'cases', 'sign'];

function helicopter({ stops, width }: Base, ground: Ground<Taken>): Trip[] {
  const act = DISTRICTS.length - 2;
  const heights = stops.filter((stop) => stop.act === act).map(({ at }) => at.y);
  const [low, high] = [Math.max(...heights), Math.min(...heights)];
  const isOpen = (at: Point) =>
    ground.isFree(around({ x: at.x, y: at.y - 10 }, 104, 72), (kind) => !LOW.includes(kind));
  const found = thread(
    width,
    [high, low],
    isOpen,
    (x) => (low + high) / 2 + Math.sin(x / 110) * 90,
  );
  return found ? [{ kind: 'helicopter', way: walkAlong(smooth(found), 2), act }] : [];
}

/** The levels and the end of the road: what the save counts. */
export const places = ({ stops }: City): Stop[] => stops.filter(({ kind }) => kind !== 'gate');

/** The pieces of road between two of those places. */
export function route({ stops }: City, from: number, to: number): Curve[] {
  const at = stops.flatMap(({ kind }, i) => (kind === 'gate' ? [] : [i]));
  return stops.slice(at[from]! + 1, at[to]! + 1).flatMap(({ way }) => way);
}
