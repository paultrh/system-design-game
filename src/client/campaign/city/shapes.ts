import type { Point } from '../path';

/** A convex shape, as its corners in order. */
export type Shape = readonly Point[];

export const box = (x: number, y: number, width: number, height: number): Shape => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];

/** A box of this size around a point. */
export const around = ({ x, y }: Point, width: number, height = width): Shape =>
  box(x - width / 2, y - height / 2, width, height);

export const moved = (shape: Shape, by: Point, scale = 1): Shape =>
  shape.map(({ x, y }) => ({ x: x * scale + by.x, y: y * scale + by.y }));

/** The smallest convex shape around some points. */
export function hull(points: readonly Point[]): Shape {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly Point[]) => {
    const kept: Point[] = [];
    for (const p of from) {
      while (kept.length > 1 && turn(kept.at(-2)!, kept.at(-1)!, p) <= 0) kept.pop();
      kept.push(p);
    }
    return kept.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const turn = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** A thick line, in convex pieces: each covers the road between two points, joints included. */
export function strip(points: readonly Point[], half: number): Shape[] {
  return points.slice(1).map((to, i) => {
    const from = points[i]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const [ux, uy] = [((to.x - from.x) / length) * half, ((to.y - from.y) / length) * half];
    return [
      { x: from.x - ux * 0.5 - uy, y: from.y - uy * 0.5 + ux },
      { x: to.x + ux * 0.5 - uy, y: to.y + uy * 0.5 + ux },
      { x: to.x + ux * 0.5 + uy, y: to.y + uy * 0.5 - ux },
      { x: from.x - ux * 0.5 + uy, y: from.y - uy * 0.5 - ux },
    ];
  });
}

/** Whether two convex shapes overlap: they do not if a line along one of their sides separates them. */
export const meet = (a: Shape, b: Shape): boolean => !separates(a, b) && !separates(b, a);

/** Runs a hundred thousand times for one map, so it creates nothing. */
function separates(a: Shape, b: Shape): boolean {
  for (let i = 0; i < a.length; i++) {
    const [from, to] = [a[i]!, a[(i + 1) % a.length]!];
    const nx = from.y - to.y;
    const ny = to.x - from.x;
    let [lowA, highA, lowB, highB] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { x, y } of a) {
      const at = x * nx + y * ny;
      if (at < lowA) lowA = at;
      if (at > highA) highA = at;
    }
    for (const { x, y } of b) {
      const at = x * nx + y * ny;
      if (at < lowB) lowB = at;
      if (at > highB) highB = at;
    }
    if (highA <= lowB || highB <= lowA) return true;
  }
  return false;
}

interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export function bounds(shape: Shape): Bounds {
  const found = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const { x, y } of shape) {
    if (x < found.left) found.left = x;
    if (x > found.right) found.right = x;
    if (y < found.top) found.top = y;
    if (y > found.bottom) found.bottom = y;
  }
  return found;
}

const BAND = 80;

/** Ground that is taken, and by what. Asks only the neighbours. */
export class Ground<Kind extends string> {
  readonly taken: { kind: Kind; shape: Shape; owner: number; bounds: Bounds }[] = [];
  private readonly bands = new Map<number, number[]>();

  /** `owner` tells whose it is, such as the number of a stop. */
  take(kind: Kind, shape: Shape, owner = -1): void {
    const extent = bounds(shape);
    const last = Math.floor(extent.bottom / BAND);
    for (let band = Math.floor(extent.top / BAND); band <= last; band++) {
      if (!this.bands.has(band)) this.bands.set(band, []);
      this.bands.get(band)!.push(this.taken.length);
    }
    this.taken.push({ kind, shape, owner, bounds: extent });
  }

  /** Gives back all that was taken since there were `count` pieces. */
  release(count: number): void {
    this.taken.length = Math.min(count, this.taken.length);
    for (const band of this.bands.values()) while (band.at(-1)! >= count) band.pop();
  }

  isFree(shape: Shape, ignore?: (kind: Kind, owner: number) => boolean): boolean {
    const { left, right, top, bottom } = bounds(shape);
    const last = Math.floor(bottom / BAND);
    for (let band = Math.floor(top / BAND); band <= last; band++)
      for (const i of this.bands.get(band) ?? []) {
        const other = this.taken[i]!;
        const near = other.bounds;
        if (near.left >= right || near.right <= left || near.top >= bottom || near.bottom <= top)
          continue;
        if (!ignore?.(other.kind, other.owner) && meet(shape, other.shape)) return false;
      }
    return true;
  }
}
