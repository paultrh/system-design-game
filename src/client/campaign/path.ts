/** Curves, without a browser. All positions of the map are in pixels, and y goes down. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A point that the road goes through, and the direction in which it does. */
export interface Bend extends Point {
  readonly dx: number;
  readonly dy: number;
}

/** A piece of road: a cubic Bézier curve. */
export type Curve = readonly [Point, Point, Point, Point];

/** Leaves one bend and enters the next without a corner. */
export function curve(from: Bend, to: Bend): Curve {
  const reach = Math.hypot(to.x - from.x, to.y - from.y) * 0.38;
  const ahead = ({ x, y, dx, dy }: Bend, by: number) => {
    const length = Math.hypot(dx, dy);
    return { x: x + (dx / length) * by, y: y + (dy / length) * by };
  };
  return [from, ahead(from, reach), ahead(to, -reach), to];
}

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const s = 1 - t;
  const mix = (axis: 'x' | 'y') =>
    s * s * s * a[axis] + 3 * s * s * t * b[axis] + 3 * s * t * t * c[axis] + t * t * t * d[axis];
  return { x: mix('x'), y: mix('y') };
}

/** Points along the curves, both ends included. */
export function walkAlong(road: readonly Curve[], steps = 14): Point[] {
  return road.flatMap((piece, i) =>
    Array.from({ length: steps + (i ? 0 : 1) }, (_, j) =>
      pointOn(piece, (j + (i ? 1 : 0)) / steps),
    ),
  );
}

/** For the `d` of an SVG path. */
export function drawn(road: readonly Curve[]): string {
  if (road.length === 0) return '';
  return `M${at(road[0]![0])}${road.map(([, b, c, d]) => `C${at(b)} ${at(c)} ${at(d)}`).join('')}`;
}

export const line = (points: readonly Point[]): string => `M${points.map(at).join('L')}`;

export const round = (value: number): number => Math.round(value * 10) / 10;
const at = ({ x, y }: Point) => `${round(x)} ${round(y)}`;
