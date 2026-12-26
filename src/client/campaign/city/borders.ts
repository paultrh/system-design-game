import { curve, walkAlong } from '../path';
import type { Curve, Point } from '../path';
import { DISTRICTS } from './districts';
import type { Stop, Taken } from './road';
import { strip } from './shapes';
import type { Ground } from './shapes';

/** The line between two districts, from the left of the map to its right. */
export interface Border {
  line: readonly Curve[];
  points: readonly Point[];
  /** Half of its width. */
  half: number;
}

/** From the middle of a border to its edge, with some air. */
export const REACH = { street: 10, river: 36, coast: 30 } as const;
const COLUMN = 20;
const ROW = 10;

/**
 * Finds the calmest line across the map that touches nothing, column by column. `from` and `to` are the heights between which it
 * may go.
 */
export function thread(
  width: number,
  [from, to]: readonly [number, number],
  isOpen: (at: Point) => boolean,
  /** The height that it would like best, at each place. */
  wish: (x: number) => number,
): Point[] | undefined {
  const columns = Math.ceil(width / COLUMN) + 5;
  const rows = Math.floor((to - from) / ROW) + 1;
  const at = (column: number, row: number) => ({ x: (column - 2) * COLUMN, y: from + row * ROW });
  const back: number[][] = [];
  let costs = Array.from({ length: rows }, (_, row) => (isOpen(at(0, row)) ? 0 : Infinity));
  for (let column = 1; column < columns; column++) {
    const next = Array.from({ length: rows }, () => Infinity);
    const came = Array.from({ length: rows }, () => 0);
    for (let row = 0; row < rows; row++) {
      if (!isOpen(at(column, row))) continue;
      const { x, y } = at(column, row);
      const far = Math.abs(y - wish(x)) / 12;
      for (let step = -3; step <= 3; step++) {
        const cost = (costs[row + step] ?? Infinity) + step * step + far;
        if (cost < next[row]!) [next[row], came[row]] = [cost, row + step];
      }
    }
    back.push(came);
    costs = next;
  }
  let row = costs.indexOf(Math.min(...costs));
  if (costs[row] === Infinity) return undefined;
  const points = [at(columns - 1, row)];
  for (let column = columns - 1; column > 0; column--) {
    row = back[column - 1]![row]!;
    points.unshift(at(column - 1, row));
  }
  return points;
}

/** The same line, without corners. */
export function smooth(points: readonly Point[]): Curve[] {
  const some = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
  const bends = some.map((point, i) => {
    const [a, b] = [some[Math.max(0, i - 1)]!, some[Math.min(some.length - 1, i + 1)]!];
    return { ...point, dx: b.x - a.x, dy: b.y - a.y };
  });
  return bends.slice(1).map((to, i) => curve(bends[i]!, to));
}

/** The border at a gate: all that belongs to the acts before it stays below, and what comes next above. */
export function layBorder(
  gate: Stop,
  next: Stop,
  i: number,
  ground: Ground<Taken>,
  width: number,
): Border | undefined {
  const { at, act } = gate;
  const half = REACH[DISTRICTS[act + 1]!.border];
  const turns = Math.sign(next.at.dx) !== Math.sign(at.dx);
  // Here the border crosses the road.
  const crosses = (x: number) => {
    const beyond = (x - at.x) * Math.sign(at.dx);
    return turns ? beyond > -60 : Math.abs(beyond) < 60;
  };
  const near = ground.taken.filter(
    ({ bounds }) => bounds.bottom > at.y - 420 && bounds.top < at.y + 420,
  );
  /** At each place, the border passes between what is above it and what is below. */
  const limits = new Map<number, readonly [number, number]>();
  const limitsAt = (x: number): readonly [number, number] => {
    let [above, below] = [-Infinity, Infinity];
    for (const { kind, owner, bounds } of near) {
      if (bounds.right < x - 24 || bounds.left > x + 24) continue;
      if (kind === 'road' && crosses(x)) continue;
      if (owner <= i) below = Math.min(below, bounds.top - half);
      else above = Math.max(above, bounds.bottom + half);
    }
    limits.set(x, [above, below]);
    return [above, below];
  };
  const isOpen = ({ x, y }: Point) => {
    const [above, below] = limits.get(x) ?? limitsAt(x);
    return y >= above && y <= below;
  };
  const found = thread(
    width,
    [at.y - 240, at.y + 200],
    isOpen,
    (x) => at.y + Math.sin((x - at.x) / 95 + i) * 46,
  );
  if (!found) return undefined;
  const line = smooth(found);
  const points = walkAlong(line, 4);
  const isClear = strip(points, half - 6).every((piece) =>
    ground.isFree(piece, (what) => what === 'road' || what === 'founder'),
  );
  return isClear ? { line, points, half } : undefined;
}

const heightAt = (points: readonly Point[], x: number): number => {
  const i = points.findIndex((point) => point.x >= x);
  if (i <= 0) return (i < 0 ? points.at(-1)! : points[0]!).y;
  const [a, b] = [points[i - 1]!, points[i]!];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
};

/** The act that a place belongs to, from 0. */
export const actAt = (borders: readonly Border[], { x, y }: Point): number =>
  borders.filter(({ points }) => y < heightAt(points, x)).length;
