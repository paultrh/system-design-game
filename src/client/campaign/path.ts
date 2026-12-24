/**
 * The road through a world, without a browser. Across, a position is a share of the width, from 0 to 100. Down, it is
 * in pixels. So a world fits any screen without being measured.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A piece of road: a cubic Bézier curve. */
export type Curve = readonly [Point, Point, Point, Point];

export interface Layout {
  height: number;
  /** Where the player stops, in order. */
  stops: readonly Point[];
  /** The interview cases, on a side road. */
  cases?: Point;
  sideRoad?: Curve;
  /** `road[i]` leads to `stops[i]`. The one after the last stop leaves the world. */
  road: readonly Curve[];
  /** Free ground on which something can stand. */
  spots: readonly Point[];
}

export interface Plan {
  stops: number;
  cases: boolean;
  /** Three stops in a row, rather than a road that goes down. */
  wide: boolean;
  /** Where the road comes in. It goes out where the next world lets it in. */
  from: number;
  /** The road ends here. */
  last: boolean;
}

const COLUMNS = [20, 50, 80];
const ROW = 224;
const STEP = 150;
const TOP = 134;

export function layoutWorld(plan: Plan): Layout {
  const { places, cases, height, spots } = plan.wide ? inRows(plan) : downwards(plan);
  // Everything is laid out for a road that comes in on the left.
  const mirrored = plan.from > 50;
  const place = ({ x, y }: Point): Point => ({ x: mirrored ? 100 - x : x, y });
  const stops = places.map(place);
  const end = stops.at(-1)!;
  const road = smooth([
    { x: plan.from, y: 0 },
    ...stops,
    ...(plan.last ? [] : [{ x: end.x, y: height }]),
  ]);
  const side = cases && place(cases);
  return {
    height,
    stops,
    road,
    spots: spots.map(place),
    ...(side && { cases: side, sideRoad: sideRoad(road.at(-1)!, side, plan.last) }),
  };
}

interface Places {
  places: Point[];
  cases?: Point;
  height: number;
  spots: Point[];
}

/** To the right, then back to the left, like a plough. */
function inRows(plan: Plan): Places {
  if (plan.last) {
    return {
      places: [{ x: 50, y: 190 }],
      cases: { x: 26, y: 215 },
      height: 400,
      spots: [
        { x: 78, y: 180 },
        { x: 90, y: 320 },
        { x: 9, y: 130 },
      ],
    };
  }
  const column = (i: number) => (Math.floor(i / 3) % 2 ? 2 - (i % 3) : i % 3);
  const places = Array.from({ length: plan.stops }, (_, i) => ({
    x: COLUMNS[column(i)]!,
    y: TOP + Math.floor(i / 3) * ROW - (column(i) === 1 ? 26 : 0),
  }));
  const rows = Math.ceil(plan.stops / 3);
  const lowest = TOP + (rows - 1) * ROW;
  const beside = column(plan.stops - 1) === 1 ? 2 : 1;
  return {
    places,
    ...(plan.cases && { cases: { x: COLUMNS[beside]!, y: lowest + 156 } }),
    height: lowest + (plan.cases ? 258 : 156),
    spots: Array.from({ length: rows }, (_, row) => [
      { x: 35, y: TOP + row * ROW + 82 },
      { x: 65, y: TOP + row * ROW + 64 },
    ])
      .flat()
      .concat(plan.cases && plan.stops % 3 === 0 && rows % 2 ? [{ x: 18, y: lowest + 172 }] : []),
  };
}

/** From one side to the other, for a phone. */
function downwards(plan: Plan): Places {
  if (plan.last) {
    return {
      places: [{ x: 50, y: 170 }],
      cases: { x: 50, y: 330 },
      height: 430,
      spots: [
        { x: 84, y: 200 },
        { x: 15, y: 300 },
      ],
    };
  }
  const sides = [26, 74] as const;
  const places = Array.from({ length: plan.stops }, (_, i) => ({
    x: sides[i % 2 ? 1 : 0],
    y: TOP + i * STEP,
  }));
  const end = places.at(-1)!;
  const across = 100 - end.x;
  return {
    places,
    ...(plan.cases && { cases: { x: across, y: end.y + STEP - 26 } }),
    height: end.y + (plan.cases ? 240 : 146),
    spots: places.map(({ x, y }) => ({ x: x < 50 ? 82 : 18, y: y - 6 })),
  };
}

/** A line through all the points without a corner (Catmull-Rom). It goes in and out straight down. */
function smooth(points: readonly Point[]): Curve[] {
  const first = points[0]!;
  const last = points.at(-1)!;
  const all = [{ x: first.x, y: first.y - 120 }, ...points, { x: last.x, y: last.y + 120 }];
  return points.slice(1).map((to, i) => {
    const [before, from, after] = [all[i]!, all[i + 1]!, all[i + 3]!];
    return [
      from,
      { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 },
      { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 },
      to,
    ];
  });
}

function sideRoad(exit: Curve, to: Point, last: boolean): Curve {
  const from = last ? exit[3] : pointOn(exit, 0.5);
  const middle = (from.x + to.x) / 2;
  return [from, { x: middle, y: from.y }, { x: middle, y: to.y }, to];
}

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const s = 1 - t;
  const mix = (axis: 'x' | 'y') =>
    s * s * s * a[axis] + 3 * s * s * t * b[axis] + 3 * s * t * t * c[axis] + t * t * t * d[axis];
  return { x: mix('x'), y: mix('y') };
}

/** For the `d` of an SVG path. */
export function drawn(road: readonly Curve[]): string {
  const at = ({ x, y }: Point) => `${round(x)} ${round(y)}`;
  if (road.length === 0) return '';
  return `M${at(road[0]![0])}${road.map(([, b, c, d]) => `C${at(b)} ${at(c)} ${at(d)}`).join('')}`;
}

const round = (value: number) => Math.round(value * 100) / 100;
