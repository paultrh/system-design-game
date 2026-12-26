import { html, svg } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import { FLOW_COLORS } from '../ui/theme';
import { places, route } from './atlas';
import type { Act, City } from './atlas';
import { C, faded, painted, place } from './city/brushes';
import type { Drawing } from './city/brushes';
import { actAt } from './city/borders';
import type { Border } from './city/borders';
import { DISTRICTS, runway } from './city/districts';
import type { District } from './city/districts';
import { barge, car, ferry, helicopter, plane, request, sailboat } from './city/vehicles';
import { drawn, line, round, walkAlong } from './path';
import type { Point } from './path';

/** The map shows a little more than the city on both sides, for windows that are between two sizes. */
const BLEED = 40;
const RIVER = '#4c97c4';

interface Picture {
  ground: TemplateResult;
  stands: TemplateResult;
  road: TemplateResult;
}

/** `isOpen` says which stops the player can go to. What they cannot reach yet is a pale plan. */
export function picture(
  city: City,
  acts: readonly Act[],
  isOpen: (stop: number) => boolean,
  here: number,
): Picture {
  const isReached = acts.map(({ firstStop, levels }) =>
    Array.from({ length: Math.max(1, levels.length) }, (_, i) => firstStop + i).some(isOpen),
  );
  return {
    ground: sheet(city, 'city__ground', ground(city, isReached)),
    stands: sheet(city, 'city__stands', stands(city, isReached, isOpen)),
    road: sheet(city, 'city__road', road(city, here)),
  };
}

function sheet({ width, top, bottom }: City, name: string, content: unknown): TemplateResult {
  const [w, h] = [width + 2 * BLEED, bottom - top];
  return html`<svg
    class=${name}
    viewBox="${-BLEED} ${top} ${w} ${h}"
    width=${w}
    height=${h}
    style="left: ${-BLEED}px; top: ${top}px"
    aria-hidden="true"
  >
    ${content}
  </svg>`;
}

/** Each district is painted over the one before it, from its border to the top of the map. */
function ground(city: City, isReached: readonly boolean[]): SVGTemplateResult[] {
  const { width, top, bottom, borders } = city;
  const [left, right] = [-BLEED, width + BLEED];
  return DISTRICTS.map(({ ground, street, border }, i) => {
    const tone = (color: string) => (isReached[i] ? color : faded(color, i > 4 ? 0.62 : 0.5));
    const edge = borders[i - 1];
    const from = edge ? line(edge.points) : `M${left} ${bottom}H${right}`;
    const area = `${from}L${right} ${top}H${left}z`;
    return svg`${edge ? bank(edge, border, tone) : ''}
      <path d=${area} fill=${tone(ground)} />
      ${
        border === 'coast'
          ? svg`<path d=${line(edge!.points)} fill="none" stroke="#fff" stroke-width="3" />`
          : svg`<clipPath id="district-${i}"><path d=${area} /></clipPath>
            <path d=${streets(city)} clip-path="url(#district-${i})" fill="none" stroke=${tone(street)} stroke-width="15" />`
      }
      ${edge && border === 'river' ? river(edge, tone) : ''}`;
  });
}

const bank = (
  { points, half }: Border,
  kind: District['border'],
  tone: (color: string) => string,
): SVGTemplateResult =>
  svg`<path d=${line(points)} fill="none" stroke=${tone(kind === 'coast' ? '#ecd39c' : '#8b9db5')} stroke-width=${half * 2 - 6} />`;

const river = ({ points, half }: Border, tone: (color: string) => string): SVGTemplateResult =>
  svg`<g fill="none">
    <path d=${line(points)} stroke=${tone('#e3d3a8')} stroke-width=${half * 2 - 8} />
    <path d=${line(points)} stroke=${tone(RIVER)} stroke-width=${half * 2 - 18} />
    <path d=${line(points)} stroke=${tone(C.sky)} stroke-width="2.4" stroke-dasharray="16 46" transform="translate(0 -13)" />
    <path d=${line(points)} stroke=${tone(C.sky)} stroke-width="2.4" stroke-dasharray="22 58" transform="translate(12 12)" />
  </g>`;

/** Side streets, in both directions of the tiles. */
function streets({ width, top, bottom }: City): string {
  const step = 5;
  const reach = Math.ceil((bottom - top) / 24 + width / 48);
  const middle = Math.round((top + bottom) / 48 / step) * step;
  const at = (x: number, y: number) => {
    const point = place(x, y);
    return `${point.x + width / 2} ${point.y}`;
  };
  let d = '';
  for (let i = middle - reach; i <= middle + reach; i += step) {
    const [from, to] = [middle - reach, middle + reach];
    d += `M${at(i, from)}L${at(i, to)}M${at(from, i)}L${at(to, i)}`;
  }
  return d;
}

/** What is further down stands in front. */
function stands(
  city: City,
  isReached: readonly boolean[],
  isOpen: (stop: number) => boolean,
): SVGTemplateResult {
  const { buildings, airport, stops } = city;
  const nearest = buildings.map(({ at, act, look }) => ({
    front: at.y + 48,
    art: svg`<use href="#look-${act}-${look}" x=${round(at.x)} y=${round(at.y)} />`,
  }));
  const companies = places(city).map(({ company }, i) => {
    const { at, size, drawing } = company!;
    return {
      front: at.y + 72 * size,
      art: svg`<g data-company=${i} class=${isOpen(i) ? '' : 'is-plan'} transform="translate(${round(at.x)} ${round(at.y)}) scale(${size})">${painted(drawing, !isOpen(i))}</g>`,
    };
  });
  const isLast = isReached.at(-1)!;
  return svg`<defs>${DISTRICTS.map(({ buildings: looks }, act) =>
    looks.map(
      (drawing, look) =>
        svg`<g id="look-${act}-${look}" class=${isReached[act] ? '' : 'is-plan'}>${painted(drawing, !isReached[act])}</g>`,
    ),
  )}</defs>
    <g class=${isLast ? '' : 'is-plan'} data-stops=${stops.length} transform="translate(${airport.at.x} ${airport.at.y}) scale(${airport.size})">${painted(airport.drawing, !isLast)}</g>
    ${[...nearest, ...companies].sort((a, b) => a.front - b.front).map(({ art }) => art)}`;
}

/** Above all that stands, and yellow behind the player. */
function road(city: City, here: number): SVGTemplateResult {
  const { stops } = city;
  const whole = drawn(stops.flatMap(({ way }) => way));
  const isPassed = stops.indexOf(places(city)[here]!);
  const done = drawn(stops.slice(0, isPassed + 1).flatMap(({ way }) => way));
  const sides = stops.map(({ cases }) => (cases ? drawn([cases.way]) : '')).join('');
  return svg`<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${bridges(city).map(
      (
        points,
      ) => svg`<path d=${line(points)} stroke=${C.ink} stroke-width="44" stroke-linecap="butt" />
        <path d=${line(points)} stroke=${C.stone} stroke-width="39" stroke-linecap="butt" />
        <path d=${line(points)} stroke=${C.steel} stroke-width="39" stroke-dasharray="3 13" stroke-linecap="butt" />`,
    )}
    <path d=${sides} stroke=${C.ink} stroke-width="14" />
    <path d=${sides} stroke=${C.cream} stroke-width="9" />
    <path d=${whole} stroke=${C.ink} stroke-width="28" />
    <path d=${whole} stroke="#fff" stroke-width="22" />
    <path d=${whole} stroke="#aebbc7" stroke-width="2.5" stroke-dasharray="9 11" />
    <path d=${done} stroke=${C.yellow} stroke-width="22" />
  </g>`;
}

/** Where the road is above water: over the rivers, and out at sea. */
function bridges({ stops, borders }: City): Point[][] {
  const rivers = borders.filter((_, i) => DISTRICTS[i + 1]!.border === 'river');
  const isWet = (at: Point) =>
    actAt(borders, at) === borders.length ||
    rivers.some(({ points, half }) =>
      points.some(({ x, y }) => Math.hypot(x - at.x, y - at.y) < half),
    );
  const runs: Point[][] = [];
  let run: Point[] = [];
  for (const point of walkAlong(stops.flatMap(({ way }) => way))) {
    if (isWet(point)) run.push(point);
    else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  }
  return [...runs, run].filter(({ length }) => length > 1);
}

/** What moves is an element of its own, so that moving it paints nothing. `life.ts` sets it in motion. */
interface Mover {
  drawing: Drawing;
  /** Where it stands while nothing moves. */
  rest: Point;
  /** What it may cover on its way. The browser is asked whether that is on the screen. */
  way: readonly Point[];
  kind: string;
  size?: number;
  extra?: unknown;
}

function mover({ drawing, rest, way, kind, size = 1, extra = '' }: Mover): TemplateResult {
  const ys = way.map(({ y }) => y);
  const [top, bottom] = [Math.min(...ys) - 60, Math.max(...ys) + 30];
  return html`<div
    class="zone"
    data-zone=${kind}
    style="top: ${round(top)}px; height: ${round(bottom - top)}px"
  >
    <div
      class="mover mover--${kind}"
      style="top: ${round(-top)}px; transform: translate(${round(rest.x)}px, ${round(rest.y)}px)"
    >
      <svg
        viewBox="-50 -50 100 70"
        width=${100 * size}
        height=${70 * size}
        style="left: ${-50 * size}px; top: ${-50 * size}px"
        aria-hidden="true"
      >
        ${painted(drawing)}
      </svg>
      ${extra}
    </div>
  </div>`;
}

const BOATS = [ferry, barge, sailboat];
const CAR_COLORS = [C.red, C.yellow, C.white, C.teal];
/** Of the way: the boats and cars of a still picture are somewhere on it. */
const REST = 0.3;

/** Boats and cars. They pass under the bridges, and behind the houses. */
export function crossing({ trips }: City): TemplateResult[] {
  return trips
    .filter(({ kind }) => kind !== 'helicopter')
    .map(({ kind, way, along }, i) =>
      mover({
        drawing:
          kind === 'car'
            ? car(along!, CAR_COLORS[i % CAR_COLORS.length]!)
            : BOATS[i % BOATS.length]!,
        rest: between(way, REST),
        way,
        kind,
      }),
    );
}

/** One request between each two levels that were reached. It waits under the discs. */
export function requests(city: City, here: number): TemplateResult[] {
  const colors = [FLOW_COLORS.reads, FLOW_COLORS.writes, FLOW_COLORS.files];
  return Array.from({ length: here }, (_, i) => {
    const way = wayOfRequest(city, i);
    return mover({ drawing: request(colors[i % 3]!), rest: way[0]!, way, kind: 'request' });
  });
}
export const wayOfRequest = (city: City, i: number): Point[] =>
  walkAlong(route(city, i, i + 1), 10);

/** What flies is above all the rest. */
export function sky({ trips, airport }: City): TemplateResult {
  const landing = flight(airport);
  return html`${trips
    .filter((trip) => trip.kind === 'helicopter')
    .map(({ way }) =>
      mover({
        drawing: helicopter,
        rest: between(way, 0.5),
        way,
        kind: 'helicopter',
        extra: html`<i class="rotor"></i>`,
      }),
    )}
  ${mover({ drawing: plane, rest: landing.stop, way: Object.values(landing), kind: 'plane', size: airport.size })}`;
}

/** The plane comes from the right, touches the ground, and rolls to the end of the runway. */
export function flight({ at, size, runway: length }: City['airport']): {
  sky: Point;
  touch: Point;
  stop: Point;
} {
  const [touch, stop] = runway(length).map(({ x, y }) => ({
    x: at.x + x * size,
    y: at.y + y * size,
  })) as [Point, Point];
  return { sky: { x: touch.x + 420, y: touch.y - 280 }, touch, stop };
}

const between = (way: readonly Point[], share: number): Point => {
  if (way.length > 2) return way[Math.round((way.length - 1) * share)]!;
  const [a, b] = [way[0]!, way.at(-1)!];
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
};
