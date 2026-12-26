import { nothing, svg } from 'lit';
import type { SVGTemplateResult } from 'lit';
import type { Point } from '../path';
import { round } from '../path';
import { hull } from './shapes';
import type { Shape } from './shapes';

/**
 * The brushes of the city. The ground is made of tiles, seen from above and from the side: x runs down to the right, y
 * down to the left, and z goes up, in pixels. A drawing is plain data. It knows how far it reaches, so that the map can
 * tell what a building would hide.
 */
export const TILE = { x: 24, y: 12 } as const;

/** One stroke of paint. */
interface Paint {
  d: string;
  fill: string;
  stroke?: string;
  width?: number;
  transform?: string;
}
export interface Drawing {
  paint: readonly Paint[];
  reach: readonly Point[];
}

export const INK = '#16243b';
export const C = {
  white: '#ffffff',
  stone: '#e3e8ec',
  cream: '#ffe9a6',
  yellow: '#f5b700',
  orange: '#e8740c',
  red: '#d42a3c',
  brick: '#c9634a',
  pink: '#f2a0a8',
  green: '#1a9c74',
  leaf: '#4bb58f',
  teal: '#0a8a96',
  blue: '#2466d1',
  sky: '#8fc1e8',
  purple: '#7b3fc4',
  glass: '#cfe6f0',
  wood: '#d3a067',
  bark: '#94633c',
  card: '#dcb988',
  steel: '#8495a6',
  slate: '#3a4d6b',
  ink: INK,
} as const;

export function mix(a: string, b: string, share: number): string {
  const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const other = parts(b);
  const mixed = parts(a).map((value, i) => Math.round(value + (other[i]! - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
const light = (color: string) => mix(color, C.white, 0.35);
const shaded = (color: string) => mix(color, INK, 0.2);

export const place = (x: number, y: number, z = 0): Point => ({
  x: (x - y) * TILE.x,
  y: (x + y) * TILE.y - z,
});
const text = ({ x, y }: Point) => `${round(x)} ${round(y)}`;

export const all = (...drawings: readonly Drawing[]): Drawing => ({
  paint: drawings.flatMap(({ paint }) => paint),
  reach: drawings.flatMap(({ reach }) => reach),
});
export const each = <T>(items: readonly T[], draw: (item: T, i: number) => Drawing): Drawing =>
  all(...items.map(draw));

const face = (corners: readonly Point[], fill: string): Drawing => ({
  paint: [{ d: `M${corners.map(text).join('L')}z`, fill }],
  reach: corners,
});

/** Flat on the ground, such as a pond or a lawn. */
export const field = (x: number, y: number, w: number, d: number, fill: string): Drawing =>
  face([place(x, y), place(x + w, y), place(x + w, y + d), place(x, y + d)], fill);

/** A block that narrows by `inset` on each side: its two walls and its roof. */
export function block(
  [x, y]: readonly [number, number],
  [w, d]: readonly [number, number],
  [z, h]: readonly [number, number],
  color: string,
  inset = 0,
): Drawing {
  const [X, Y, top] = [x + w, y + d, z + h];
  const [a, b, A, B] = [x + inset, y + inset, X - inset, Y - inset];
  return all(
    face([place(x, Y, z), place(X, Y, z), place(A, B, top), place(a, B, top)], color),
    face([place(X, Y, z), place(X, y, z), place(A, b, top), place(A, B, top)], shaded(color)),
    face([place(a, b, top), place(A, b, top), place(A, B, top), place(a, B, top)], light(color)),
  );
}

/** A roof with two slopes. Its gable is above the left wall. */
export function gable(
  [x, y]: readonly [number, number],
  [w, d]: readonly [number, number],
  [z, h]: readonly [number, number],
  color: string,
  wall: string = C.white,
): Drawing {
  const [X, Y, middle] = [x + w, y + d, x + w / 2];
  const ridge = [place(middle, y, z + h), place(middle, Y, z + h)] as const;
  return all(
    face([place(x, y, z), ridge[0], ridge[1], place(x, Y, z)], mix(color, C.white, 0.25)),
    face([place(x, Y, z), place(X, Y, z), ridge[1]], wall),
    face([place(X, Y, z), place(X, y, z), ridge[0], ridge[1]], color),
  );
}

/** A roof with one slope, for a tower that ends like a blade. */
export function wedge(
  [x, y]: readonly [number, number],
  [w, d]: readonly [number, number],
  [z, h]: readonly [number, number],
  color: string,
): Drawing {
  const [X, Y] = [x + w, y + d];
  return all(
    face([place(x, Y, z), place(X, Y, z), place(x, Y, z + h)], color),
    face([place(X, Y, z), place(X, y, z), place(x, y, z + h), place(x, Y, z + h)], light(color)),
  );
}

/** A round tower. `rings` are its rows of windows. */
export function tube(
  [x, y]: readonly [number, number],
  radius: number,
  [z, h]: readonly [number, number],
  color: string,
  { rings = 0, glass = C.glass as string, top = light(color) } = {},
): Drawing {
  const c = place(x, y, z);
  const rx = round(radius * TILE.x * Math.SQRT2);
  const ry = round(rx / 2);
  const [left, right] = [round(c.x - rx), round(c.x + rx)];
  const arc = (from: number) => `M${left} ${round(from)}A${rx} ${ry} 0 0 0 ${right} ${round(from)}`;
  const step = h / (rings + 1);
  return {
    paint: [
      { d: `${arc(c.y)}V${round(c.y - h)}H${left}z`, fill: color },
      ...Array.from({ length: rings }, (_, i) => ({
        d: arc(c.y - step * (i + 0.8)),
        fill: 'none',
        stroke: glass,
        width: round(Math.min(5, step * 0.45)),
      })),
      { d: ellipse(c.x, c.y - h, rx, ry), fill: top },
    ],
    reach: [
      ...[-1, 1].flatMap((side) => [
        { x: c.x + side * rx, y: c.y },
        { x: c.x + side * rx, y: c.y - h },
        { x: c.x + side * rx * 0.72, y: c.y + ry * 0.72 },
        { x: c.x + side * rx * 0.72, y: c.y - h - ry * 0.72 },
      ]),
      { x: c.x, y: c.y + ry },
      { x: c.x, y: c.y - h - ry },
    ],
  };
}

export function dome(
  [x, y]: readonly [number, number],
  radius: number,
  z: number,
  color: string,
  height = 0.85,
): Drawing {
  const c = place(x, y, z);
  const rx = round(radius * TILE.x * Math.SQRT2);
  const h = round(rx * height);
  const [left, top] = [round(c.x - rx), c.y - h];
  const base = `M${left} ${round(c.y)}`;
  return {
    paint: [
      {
        d: `${base}A${rx} ${h} 0 0 1 ${left + 2 * rx} ${round(c.y)}A${rx} ${round(rx / 2)} 0 0 1 ${left} ${round(c.y)}z`,
        fill: color,
      },
      {
        d: `M${round(c.x)} ${round(top)}V${round(c.y + rx / 2)}M${round(c.x)} ${round(top)}Q${round(c.x - rx * 0.75)} ${round(top + h * 0.3)} ${round(c.x - rx * 0.6)} ${round(c.y + rx * 0.4)}M${round(c.x)} ${round(top)}Q${round(c.x + rx * 0.75)} ${round(top + h * 0.3)} ${round(c.x + rx * 0.6)} ${round(c.y + rx * 0.4)}`,
        fill: 'none',
        stroke: mix(color, INK, 0.3),
        width: 1.2,
      },
    ],
    reach: [
      ...[-1, 1].flatMap((side) => [
        { x: c.x + side * rx, y: c.y },
        { x: c.x + side * rx, y: c.y - h * 0.4 },
        { x: c.x + side * rx * 0.6, y: c.y - h },
        { x: c.x + side * rx * 0.6, y: c.y + rx * 0.45 },
      ]),
      { x: c.x, y: c.y + rx / 2 },
    ],
  };
}

/** What is painted on a wall, or on a sign. u goes right and v goes down, in pixels. */
export type Mark = Paint;

const ellipse = (x: number, y: number, rx: number, ry: number) =>
  `M${round(x - rx)} ${round(y)}a${rx} ${ry} 0 1 0 ${round(2 * rx)} 0a${rx} ${ry} 0 1 0 ${round(-2 * rx)} 0z`;
export const rect = (u: number, v: number, w: number, h: number, fill: string): Mark => ({
  d: `M${u} ${v}h${w}v${h}h${-w}z`,
  fill,
});
export const disc = (u: number, v: number, r: number, fill: string, ry = r): Mark => ({
  d: ellipse(u, v, r, ry),
  fill,
});
export const shape = (d: string, fill: string = C.white): Mark => ({ d, fill });
export const stroke = (d: string, color: string = INK, width = 1.8): Mark => ({
  d,
  fill: 'none',
  stroke: color,
  width,
});
export const door = (fill: string = C.slate, w = 10, h = 16): Mark => rect(-w / 2, -h, w, h, fill);
export function windows(
  [w, h]: readonly [number, number],
  [across, down]: readonly [number, number],
  fill: string = C.glass,
  gap = 5,
): Mark {
  const [a, b] = [(w - gap * (across + 1)) / across, (h - gap * (down + 1)) / down].map(round);
  const pane = (_: unknown, i: number) => {
    const u = round(gap + (i % across) * (a! + gap));
    const v = round(gap + Math.floor(i / across) * (b! + gap));
    return `M${u} ${v}h${a}v${b}h${-a!}z`;
  };
  return { d: Array.from({ length: across * down }, pane).join(''), fill, width: 1 };
}

const against = (slope: number, at: Point, marks: readonly Mark[]): Drawing => ({
  paint: marks.map((mark) => ({ ...mark, transform: `matrix(1 ${slope} 0 1 ${text(at)})` })),
  reach: [],
});
/** On the left wall, which is at `y`. The marks start at (x, z). */
export const onLeft = (x: number, y: number, z: number, ...marks: readonly Mark[]): Drawing =>
  against(0.5, place(x, y, z), marks);
/** On the right wall, which is at `x`. The marks start at (y, z), and go away from us. */
export const onRight = (x: number, y: number, z: number, ...marks: readonly Mark[]): Drawing =>
  against(-0.5, place(x, y, z), marks);

/** Something that faces us, on (x, y, z). It says its size, so that nothing sticks out unnoticed. */
export function upright(
  [x, y, z]: readonly [number, number, number],
  [w, h]: readonly [number, number],
  ...marks: readonly Mark[]
): Drawing {
  const at = place(x, y, z);
  return {
    paint: marks.map((mark) => ({ ...mark, transform: `translate(${text(at)})` })),
    reach: [
      { x: at.x - w / 2, y: at.y - h },
      { x: at.x + w / 2, y: at.y - h },
      { x: at.x + w / 2, y: at.y },
      { x: at.x - w / 2, y: at.y },
    ],
  };
}

/** A block with windows in both walls. */
export function tower(
  at: readonly [number, number],
  [w, d]: readonly [number, number],
  [z, h]: readonly [number, number],
  color: string,
  floors: number,
  glass: string = C.glass,
): Drawing {
  const across = (tiles: number) => Math.max(1, Math.round(tiles * 2));
  return all(
    block(at, [w, d], [z, h], color),
    onLeft(at[0], at[1] + d, z + h, windows([w * TILE.x, h], [across(w), floors], glass)),
    onRight(
      at[0] + w,
      at[1] + d,
      z + h,
      windows([d * TILE.x, h], [across(d), floors], mix(glass, INK, 0.12)),
    ),
  );
}

export const outline = ({ reach }: Drawing): Shape => hull(reach);

/** What the player has not reached yet is a pale plan of itself. */
const PLAN = '#dfe7ed';
export const faded = (color: string, share = 0.72): string => mix(color, PLAN, share);

export function painted({ paint }: Drawing, isFaded = false): SVGTemplateResult[] {
  const tone = (color: string) => (isFaded && color !== 'none' ? faded(color) : color);
  return paint.map(
    ({ d, fill, stroke, width, transform }) =>
      svg`<path d=${d} fill=${tone(fill)} stroke=${stroke ? tone(stroke) : nothing} stroke-width=${width ?? nothing} transform=${transform ?? nothing} />`,
  );
}
