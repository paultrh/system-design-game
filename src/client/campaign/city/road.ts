import { curve, walkAlong } from '../path';
import type { Bend, Curve, Point } from '../path';
import { outline } from './brushes';
import type { Drawing } from './brushes';
import { actAt, layBorder } from './borders';
import type { Border } from './borders';
import { company } from './companies';
import { Ground, around, box, moved, strip } from './shapes';
import type { Shape } from './shapes';

/** What the road goes by, in order. A gate is where one act ends and the next begins. */
export interface Halt {
  kind: 'level' | 'gate' | 'end';
  /** From 0. */
  act: number;
  /** The level, by its id. */
  id?: string;
  /** What is written under the stop. */
  name: string;
  /** The interview cases of the act stand here, on a side road. */
  hasCases: boolean;
  /** The width of the sign with the name of the act, at its first stop. 0 for the other stops. */
  sign: number;
}

/** The sign of an act. */
export interface Sign extends Point {
  width: number;
}

export interface Stop extends Halt {
  /** The road goes up. `at.dx` says whether it arrives from the left (1) or from the right (-1). */
  at: Bend;
  /** The road from the stop before. */
  way: readonly Curve[];
  /** How wide a name may be. It starts on the side that the road comes from, and goes on outwards. */
  room: number;
  company?: { at: Point; size: number; drawing: Drawing };
  cases?: { at: Point; way: Curve };
}

export type Taken = 'road' | 'stop' | 'name' | 'cases' | 'founder' | 'company' | 'sign' | 'border';

/** Half the width of the road, with its kerb and some air. */
export const ROAD = 19;
export const STOP = 56;
/** The height of a sign. */
export const SIGN = 52;
/** From the middle of a stop to the edge of its name, to the side and down. */
export const NAME = { inward: 34, down: 40 } as const;
/** From here on, there is room for several stops on the way across. */
export const WIDE = 880;

export type Random = () => number;

const LETTER = 8.7;
/** The border and the padding of a name. */
const FRAME = 24;
const LINE = 18;
const widest = (name: string) => Math.max(...name.split(' ').map((word) => word.length * LETTER));

/** Breaks a name into lines, with letters of an average width: nothing has to be measured. */
export function linesOf(name: string, room: number): string[] {
  const lines: string[] = [];
  for (const word of name.split(' ')) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length === 0 || longer.length * LETTER > room - FRAME) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** The room that a name needs, with a row of stars below it. */
export function nameSize(name: string, room: number): { width: number; height: number } {
  const lines = linesOf(name, room);
  const longest = Math.max(6, ...lines.map(({ length }) => length));
  return { width: longest * LETTER + FRAME, height: lines.length * LINE + 28 };
}

const nameBox = ({ at, name, room }: Stop): Shape => {
  const { width, height } = nameSize(name, room);
  const left = at.dx > 0 ? at.x - NAME.inward : at.x + NAME.inward - width;
  return box(left, at.y + NAME.down - 1, width, height);
};

interface Road {
  stops: Stop[];
  /** One after each gate. */
  borders: Border[];
  /** One for each act. */
  signs: Sign[];
  ground: Ground<Taken>;
  width: number;
}

/** How often one stop is tried, and how many times the road may turn back in all. */
const TRIES = 24;
const RETREATS = 40;

/**
 * Lays the road stop by stop, from the bottom up. Each stop takes its ground, and that of its company, before the road
 * goes on: so nothing can stand on the road, and the road runs into nothing. When it gets stuck, it goes back a little and
 * tries another way. Undefined when that does not help either.
 */
export function layRoad(halts: readonly Halt[], width: number, random: Random): Road | undefined {
  const ground = new Ground<Taken>();
  const stops: Stop[] = [];
  const borders: Border[] = [];
  const signs: Sign[] = [];
  const road = { stops, borders, signs, ground, width };
  /** How much ground was taken before each stop. */
  const marks: number[] = [];
  let retreats = 0;
  while (stops.length <= halts.length) {
    const i = stops.length;
    marks[i] = ground.taken.length;
    if (i === halts.length) {
      // The company of the last one has no road above it.
      if (settle(road, undefined)) return road;
    } else if (extend(halts[i]!, road, random)) continue;
    if (++retreats > RETREATS) return undefined;
    const back = Math.max(0, i - 1 - Math.floor(random() * Math.min(5, 1 + retreats / 12)));
    stops.length = back;
    // The border of a gate is laid with the stop after it.
    borders.length = stops.slice(0, -1).filter(({ kind }) => kind === 'gate').length;
    signs.length = stops.filter(({ sign }) => sign > 0).length;
    ground.release(marks[back]!);
  }
  return undefined;
}

function extend(halt: Halt, road: Road, random: Random): boolean {
  const { stops, borders, signs, ground, width } = road;
  const i = stops.length;
  const before = stops.at(-1);
  const [taken, laid] = [ground.taken.length, borders.length];
  const between = (from: number, to: number) => from + (to - from) * random();
  for (let attempt = 0; attempt < TRIES; attempt++) {
    ground.release(taken);
    borders.length = laid;
    const stop = before ? after(before, halt, width, between, attempt * 4) : first(halt, width);
    if (!stop || !fits(stop, i, stops, ground)) continue;
    if (before && !settle(road, stop)) continue;
    take(stop, i, ground);
    if (before?.kind === 'gate') {
      const border = layBorder(before, stop, i - 1, ground, width);
      if (!border) continue;
      borders.push(border);
      for (const piece of strip(border.points, border.half)) ground.take('border', piece, i);
    }
    if (halt.sign > 0) {
      const sign = raiseSign(stop, road, between(20, 130));
      if (!sign) continue;
      signs.push(sign);
      ground.take('sign', box(sign.x - 5, sign.y - 5, sign.width + 10, SIGN + 10), i);
    }
    stops.push(stop);
    return true;
  }
  return false;
}

/** The name of an act stands in its district, near its first stop. Rather below it: the road goes on above. */
function raiseSign(
  { at, act, sign }: Stop,
  { borders, ground, width }: Road,
  lower: number,
): Sign | undefined {
  let best: (Sign & { cost: number }) | undefined;
  for (let x = 7; x + sign <= width - 7; x += 7)
    for (let y = at.y - 170; y <= at.y + 180; y += 7) {
      const cost =
        Math.abs(y + SIGN / 2 - at.y - lower) * 1.4 + Math.abs(x + sign / 2 - at.x) * 0.4;
      if (best && cost >= best.cost) continue;
      const shape = box(x - 5, y - 5, sign + 10, SIGN + 10);
      if (shape.every((corner) => actAt(borders, corner) === act) && ground.isFree(shape))
        best = { x, y, width: sign, cost };
    }
  return best;
}

/** Gives the last stop its company and its interview cases, once it is known where the road goes next. */
function settle({ stops, borders, ground, width }: Road, next: Stop | undefined): boolean {
  const i = stops.length - 1;
  const stop = stops[i]!;
  const isHome = (shape: Shape) => shape.every((point) => actAt(borders, point) === stop.act);
  const found = surroundings(stop, i, next, width, ground, isHome);
  if (!found) return false;
  stops[i] = { ...stops[i]!, ...found.placed };
  for (const [kind, shape] of found.shapes) ground.take(kind, shape, i);
  return true;
}

/** From the side to the middle of a stop. A long word pushes it inwards. */
const edge = (name: string, width: number, least: number) =>
  Math.min(width * 0.42, Math.max(least, widest(name) + FRAME + 6 - NAME.inward));

function first(halt: Halt, width: number): Stop {
  const at = {
    x: Math.round(edge(halt.name, width, width < WIDE ? width * 0.26 : 150)),
    y: 0,
    dx: -1,
    dy: -0.35,
  };
  // On a phone, the sign of the act needs all the width below it.
  const start =
    width < WIDE
      ? { x: width + 12, y: 130, dx: -1, dy: 0.1 }
      : { x: at.x + 210, y: 300, dx: -0.2, dy: -1 };
  return { ...halt, at, way: [curve(start, at)], room: roomFor(at, width) };
}

const roomFor = ({ x, dx }: Bend, width: number) =>
  Math.min(156, (dx > 0 ? width - x : x) + NAME.inward - 6);

/** The next stop: further on, or back to the other side after a bend. */
function after(
  { at: from, kind }: Stop,
  halt: Halt,
  width: number,
  between: (from: number, to: number) => number,
  /** It climbs more when it does not find its place. */
  extra: number,
): Stop | undefined {
  const isWide = width >= WIDE;
  const calm = extra + (halt.kind === 'gate' || kind === 'gate' ? 22 : 0);
  const least = isWide ? between(130, 175) : between(width * 0.22, width * 0.29);
  const margin = edge(halt.name, width, least);
  const [far, rise] = isWide
    ? [between(190, 330), between(108, 172) + calm]
    : [Infinity, between(146, 188) + calm];
  const side = Math.sign(from.dx);
  const straightOn = from.x + side * far;
  const isInside = straightOn > margin && straightOn < width - margin;
  const turns = !isInside || (isWide && between(0, 1) < 0.22);
  const dx = turns ? -side : side;
  const x = Math.min(
    width - margin,
    Math.max(margin, isInside || turns ? from.x + dx * far : straightOn),
  );
  if (Math.abs(x - from.x) < 80) return undefined;

  const at: Bend = {
    x: Math.round(x),
    y: Math.round(from.y - rise),
    dx,
    dy: -between(0.16, isWide ? 0.5 : 0.4),
  };
  const way = turns ? roundABend(from, at, width, between) : winding(from, at, between);
  return { ...halt, at, way, room: roomFor(at, width) };
}

/** Out to the side, and back over its own head. */
function roundABend(
  from: Bend,
  to: Bend,
  width: number,
  between: (from: number, to: number) => number,
): Curve[] {
  const side = Math.sign(from.dx);
  const space = (side > 0 ? width - from.x : from.x) - 27;
  const out = Math.min(space, width < WIDE ? between(48, 80) : between(60, 128));
  const rise = from.y - to.y;
  const bend = { x: from.x + side * out, y: from.y - rise * between(0.3, 0.4), dx: 0, dy: -1 };
  return [curve(from, bend), curve(bend, to)];
}

/** On to the same side, but not in a straight line. */
function winding(from: Bend, to: Bend, between: (from: number, to: number) => number): Curve[] {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  const sway = between(10, 34) * (between(0, 1) < 0.5 ? -1 : 1);
  const middle = {
    x: (from.x + to.x) / 2 - (dy / length) * sway,
    y: (from.y + to.y) / 2 + (dx / length) * sway,
    dx,
    dy: dy * between(0.5, 1.7),
  };
  return [curve(from, middle), curve(middle, to)];
}

const stopBox = ({ x, y }: Point) => around({ x, y: y + 2 }, STOP + 6, STOP + 10);
/** The founder stands here when it is their turn, and hides no company. */
const founderBox = ({ x, y }: Point) => box(x - 24, y - 86, 48, 60);
const pieces = (way: readonly Curve[]) => strip(walkAlong(way), ROAD);

function fits(stop: Stop, i: number, stops: readonly Stop[], ground: Ground<Taken>): boolean {
  const { at, way, kind } = stop;
  const road = pieces(way);
  const joins = (other: Taken, owner: number) =>
    other === 'border' ||
    (owner === i - 1 && (other === 'road' || other === 'stop' || other === 'founder'));
  // The end of the way before touches its beginning.
  const passes = (other: Taken, owner: number) =>
    other === 'border' || (other === 'founder' && owner === i - 1);
  if (!road.every((piece, j) => ground.isFree(piece, j < 9 ? joins : passes))) return false;
  // Over the head of the stop that it left, and not through it.
  const from = stops.at(-1)?.at;
  const later = walkAlong(way).slice(16);
  if (from && later.some(({ x, y }) => Math.hypot(x - from.x, y - from.y) < STOP / 2 + ROAD + 4))
    return false;
  if (kind === 'gate') return true;
  const name = nameBox(stop);
  const own = new Ground<Taken>();
  for (const piece of road) own.take('road', piece);
  return own.isFree(name) && ground.isFree(name) && ground.isFree(stopBox(at));
}

function take(stop: Stop, i: number, ground: Ground<Taken>): void {
  for (const piece of pieces(stop.way)) ground.take('road', piece, i);
  if (stop.kind === 'gate') return;
  ground.take('stop', stopBox(stop.at), i);
  ground.take('name', nameBox(stop), i);
  ground.take('founder', founderBox(stop.at), i);
}

/** What stands near a stop, once it is known where the road goes next: the interview cases, and the company. */
function surroundings(
  stop: Stop,
  i: number,
  next: Stop | undefined,
  width: number,
  ground: Ground<Taken>,
  isHome: (shape: Shape) => boolean,
): { placed: Partial<Stop>; shapes: [Taken, Shape][] } | undefined {
  const coming = new Ground<Taken>();
  if (next) take(next, i + 1, coming);
  const placed: Partial<Stop> = {};
  const shapes: [Taken, Shape][] = [];
  const isFree = (shape: Shape) =>
    ground.isFree(shape) && coming.isFree(shape) && shape.every(({ x }) => x > 3 && x < width - 3);

  if (stop.hasCases) {
    const cases = sideRoad(stop, isFree);
    if (!cases) return undefined;
    placed.cases = cases;
    for (const piece of strip(walkAlong([cases.way]).slice(5), 10)) shapes.push(['road', piece]);
    shapes.push(['cases', casesBox(cases.at)]);
  }
  if (stop.kind !== 'gate') {
    const drawing = company(stop.id);
    const own = new Ground<Taken>();
    for (const [kind, shape] of shapes) own.take(kind, shape);
    const found = nearest(
      stop.at,
      outline(drawing),
      width,
      (shape) => isFree(shape) && own.isFree(shape) && isHome(shape),
    );
    if (!found) return undefined;
    const { shape, ...where } = found;
    placed.company = { ...where, drawing };
    shapes.push(['company', shape]);
  }
  return { placed, shapes };
}

const casesBox = ({ x, y }: Point) => box(x - 27, y - 25, 54, 66);

function sideRoad(
  { at }: Stop,
  isFree: (shape: Shape) => boolean,
): { at: Point; way: Curve } | undefined {
  const side = Math.sign(at.dx);
  // Below the road, on the ground of the act that it belongs to.
  for (const distance of [62, 74, 88, 104, 122])
    for (const angle of [1.4, 1.1, 1.7, 0.8, 2, 0.5, 2.3, 0.2, -0.3, -0.8, -1.3, -1.8]) {
      const to = {
        x: Math.round(at.x + side * Math.cos(angle) * distance),
        y: Math.round(at.y + Math.sin(angle) * distance),
      };
      const [dx, dy] = [to.x - at.x, to.y - at.y];
      const way = curve({ ...at, dx, dy: dy * 0.6 }, { ...to, dx, dy: dy * 1.4 });
      if (isFree(casesBox(to)) && strip(walkAlong([way]).slice(9), 10).every(isFree))
        return { at: to, way };
    }
  return undefined;
}

/** All the places around a stop, the nearest first. Behind and above is best. */
const PLACES = Array.from({ length: 41 * 32 }, (_, i) => ({
  x: ((i % 41) - 20) * 9,
  y: 60 - Math.floor(i / 41) * 9,
}))
  .map((at) => ({ ...at, cost: Math.hypot(at.x, (at.y + 112) * 1.1) }))
  .filter(({ cost }) => cost < 190)
  .sort((a, b) => a.cost - b.cost);

/** As large as possible, then as near as possible. */
function nearest(
  { x, y }: Point,
  shape: Shape,
  width: number,
  isFree: (shape: Shape) => boolean,
): { at: Point; size: number; shape: Shape } | undefined {
  let places = PLACES;
  let best: { at: Point; size: number; shape: Shape } | undefined;
  for (const size of width < 560 ? [0.52, 0.62, 0.72, 0.84] : [0.74, 0.9, 1.08, 1.25]) {
    // Where a small one does not fit, a larger one does not either, or hardly.
    places = places.filter((offset) =>
      isFree(moved(shape, { x: x + offset.x, y: y + offset.y }, size)),
    );
    const offset = places[0];
    if (!offset) break;
    const at = { x: x + offset.x, y: y + offset.y };
    best = { at, size, shape: moved(shape, at, size) };
  }
  return best;
}
