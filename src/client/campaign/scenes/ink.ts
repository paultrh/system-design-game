import { svg } from 'lit';
import type { SVGTemplateResult } from 'lit';
import { THEME } from '../../ui/theme';

/** The brushes of the founder and of the small pictures. Outlines come from the stylesheet: see `.scene`. */
export type Art = SVGTemplateResult;
export type Point = readonly [x: number, y: number];

/** The colours of the game, and those of the few things it has none for. */
export const C = {
  ink: THEME.ink,
  shade: '#c3d0da',
  steel: '#8495a6',
  slate: '#3a4d6b',
  white: THEME.panel,
  yellow: THEME.accent,
  orange: '#e8740c',
  red: '#d42a3c',
  green: '#1a9c74',
  leaf: '#4bb58f',
  blue: '#2466d1',
  glass: '#cfe6f0',
  fur: '#8b5a3a',
  muzzle: '#eec79a',
} as const;

export const box = (x: number, y: number, w: number, h: number, fill: string = C.white, r = 2) =>
  svg`<rect x=${x} y=${y} width=${w} height=${h} rx=${r} fill=${fill} />`;

export const dot = (x: number, y: number, r: number, fill: string = C.ink) =>
  svg`<circle cx=${x} cy=${y} r=${r} fill=${fill} />`;

export const shape = (d: string, fill: string = C.white) => svg`<path d=${d} fill=${fill} />`;

/** A shape without an outline, for light, shade and distance. */
export const tint = (d: string, fill: string = C.ink, opacity = 1) =>
  svg`<path d=${d} fill=${fill} fill-opacity=${opacity} stroke="none" />`;

export const line = (d: string, color: string = C.ink, width = 2.5) =>
  svg`<path d=${d} fill="none" stroke=${color} stroke-width=${width} />`;

/** A thick line with an outline: arms, legs, cables, pipes. */
export const limb = (d: string, color: string, width = 8) =>
  svg`${line(d, C.ink, width + 5)}${line(d, color, width)}`;

export const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;

interface Placing {
  scale?: number;
  flip?: boolean;
  /** In degrees. */
  tilt?: number;
}

export function at(x: number, y: number, art: unknown, placing: Placing = {}): Art {
  const { scale = 1, flip = false, tilt = 0 } = placing;
  return svg`<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${flip ? -scale : scale} ${scale})">${art}</g>`;
}

export const times = (count: number, draw: (i: number) => Art): Art[] =>
  Array.from({ length: count }, (_, i) => draw(i));
