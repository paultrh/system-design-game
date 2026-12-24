import type { Point } from '../../core/ops/types';

/**
 * Transit-map routing: straight, 45°, straight. The total length equals
 * `pathLength` in core, so requests move at constant speed along the wire.
 */
export function wirePoints(a: Point, b: Point): Point[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const straight = (Math.max(Math.abs(dx), Math.abs(dy)) - diagonal) / 2;
  const p1 = horizontal ? { x: a.x + sx * straight, y: a.y } : { x: a.x, y: a.y + sy * straight };
  const p2 = { x: p1.x + sx * diagonal, y: p1.y + sy * diagonal };
  return [a, p1, p2, b];
}

/** How far from a corner the wire starts to turn, in cells. */
const TURN = 0.16;
const TURN_STEPS = 6;

/**
 * The wire with its corners rounded. It is both what is drawn and what requests
 * follow, so they stay exactly on the line.
 */
export function wireCurve(a: Point, b: Point): Point[] {
  const corners = wirePoints(a, b);
  const curve = [a];
  for (let i = 1; i < corners.length - 1; i++) {
    const corner = corners[i]!;
    const enter = towards(corner, corners[i - 1]!, TURN);
    const leave = towards(corner, corners[i + 1]!, TURN);
    for (let step = 0; step <= TURN_STEPS; step++) {
      const t = step / TURN_STEPS;
      const bend = (from: number, over: number, to: number) =>
        (1 - t) * (1 - t) * from + 2 * t * (1 - t) * over + t * t * to;
      curve.push({ x: bend(enter.x, corner.x, leave.x), y: bend(enter.y, corner.y, leave.y) });
    }
  }
  curve.push(b);
  return curve;
}

/** The point `reach` away from `from`, or halfway if `to` is close. */
function towards(from: Point, to: Point, reach: number): Point {
  const length = distance(from, to);
  const k = length === 0 ? 0 : Math.min(0.5, reach / length);
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** Point at fraction `t` (0..1) of the wire. */
export function pointAlong(points: Point[], t: number): Point {
  const lengths = points.slice(1).map((p, i) => distance(points[i]!, p));
  let left = Math.max(0, Math.min(1, t)) * lengths.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i]!;
    if (left <= length && length > 0) {
      const from = points[i]!;
      const to = points[i + 1]!;
      const k = left / length;
      return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    }
    left -= length;
  }
  return points.at(-1)!;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Shortest distance from `p` to the wire. */
export function distanceToWire(p: Point, points: Point[]): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const k = length2 === 0 ? 0 : ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length2;
    const t = Math.max(0, Math.min(1, k));
    best = Math.min(best, distance(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
  }
  return best;
}

/** Where the line from `a` to `b` crosses the wire. */
export function crossing(a: Point, b: Point, points: Point[]): Point | null {
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1]!;
    const q = points[i]!;
    const across = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x);
    if (across === 0) continue;
    const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / across;
    const u = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / across;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  return null;
}
