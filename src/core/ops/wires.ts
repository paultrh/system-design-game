import type { Point } from './types';

/**
 * Transit-map routing: straight, 45°, straight. The total length equals
 * `pathLength` in core, so requests move at constant speed along the wire.
 */
export function wirePoints(a: Point, b: Point, early = 0.5): Point[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  // `early`: how much of the straight part comes before the diagonal.
  const straight = (Math.max(Math.abs(dx), Math.abs(dy)) - diagonal) * early;
  const p1 = horizontal ? { x: a.x + sx * straight, y: a.y } : { x: a.x, y: a.y + sy * straight };
  const p2 = { x: p1.x + sx * diagonal, y: p1.y + sy * diagonal };
  return [a, p1, p2, b];
}

/** A wire closer than this to the centre of a part seems to be linked to it, in cells. */
const TOO_CLOSE = 0.4;
/** How far a wire steps aside, between two rows of parts. */
const ASIDE = 0.5;
/** A diagonal needs more, as its rows are closer together. */
const ASIDE_DIAGONAL = 0.6;

/** The wire from `a` to `b` that passes behind the fewest `others`. Most wires are free, and keep their shape. */
export function wireAround(a: Point, b: Point, others: Iterable<Point>): Point[] {
  const isEnd = (p: Point) => [a, b].some(({ x, y }) => x === p.x && y === p.y);
  const parts = [...others].filter((p) => !isEnd(p));
  let best = wirePoints(a, b);
  let fewest = Infinity;
  for (const wire of routes(a, b)) {
    const hidden = parts.filter((p) => distanceToWire(p, wire) < TOO_CLOSE).length;
    if (hidden < fewest) [best, fewest] = [wire, hidden];
    if (hidden === 0) break;
  }
  return best;
}

/** The ways to go, from the prettiest. The first ones are as long as each other. */
function* routes(a: Point, b: Point): Generator<Point[]> {
  for (const early of [0.5, 0, 1, 0.25, 0.75]) yield wirePoints(a, b, early);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  if (dx === 0 || dy === 0) {
    for (const side of [-ASIDE, ASIDE]) {
      const aside = dy === 0 ? { x: 0, y: side } : { x: side, y: 0 };
      const step = { x: sx * ASIDE, y: sy * ASIDE };
      yield [
        a,
        { x: a.x + step.x + aside.x, y: a.y + step.y + aside.y },
        { x: b.x - step.x + aside.x, y: b.y - step.y + aside.y },
        b,
      ];
    }
  } else if (Math.abs(dx) === Math.abs(dy)) {
    const [x, y] = [sx * ASIDE_DIAGONAL, sy * ASIDE_DIAGONAL];
    yield [a, { x: a.x + x, y: a.y }, { x: b.x, y: b.y - y }, b];
    yield [a, { x: a.x, y: a.y + y }, { x: b.x - x, y: b.y }, b];
  }
}

/** How far from a corner the wire starts to turn, in cells. */
const TURN = 0.16;
const TURN_STEPS = 6;

/**
 * The wire with its corners rounded. It is both what is drawn and what requests
 * follow, so they stay exactly on the line.
 */
export function wireCurve(a: Point, b: Point, corners = wirePoints(a, b)): Point[] {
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
