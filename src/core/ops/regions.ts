import { fail, OK } from '../shared/result';
import type { Result } from '../shared/result';
import { t } from '../shared/i18n';
import { COMPONENTS, isZonal } from './components';
import type { Region, Scenario } from './level';
import { BOARD_COLS, BOARD_ROWS, rowsOf, TICKS_PER_SECOND, zoneOf, zonesOf } from './types';
import type { ComponentKind, OpsNode, Zone, Zones } from './types';

/**
 * Geography. A board may hold areas that stand for other parts of the world,
 * each with its own internet entry. One rule covers everything: a wire that
 * leaves an area is as long as the ocean it crosses, whatever it carries.
 */

interface Cell {
  x: number;
  y: number;
}

/** How far a request travels in one tick. */
export const CELLS_PER_TICK = 0.9;
/** Turns real round trips into wire: 200 ms is 20 cells. */
const MS_PER_CELL = 10;
/** The same scale, for a round trip. */
export const MS_PER_TICK = (MS_PER_CELL * CELLS_PER_TICK) / 2;
/** A screen loads dozens of files, so people notice when each one takes this long. */
const SLOW_FILE_TICKS = 2.2 * TICKS_PER_SECOND;
/** Error-budget points lost when a file arrives late. */
export const SLOW_PENALTY = 0.06;

export const HOME_ENTRY: Cell = { x: 1, y: Math.floor(BOARD_ROWS / 2) - 1 };

/** With zones, your region starts at this column. Users, and other regions, are on its left. */
export const REGION_LEFT = 4;
/** What may stand between the users and your region. */
const AT_THE_EDGE: readonly ComponentKind[] = ['cdn', 'limiter', 'waf'];

/** The rows in the middle, above the last zone. What runs in all of them stands here. */
export const LANE = { top: 4, bottom: 5 } as const;

/** Where to draw each zone: next to the lane, which takes its rows from one or two of them. */
export const zonesBesideLane = (zones?: Zones): { zone: Zone; from: number; to: number }[] =>
  zonesOf(zones).map((zone) => {
    const { from, to } = rowsOf(zone, zones);
    return from >= LANE.top
      ? { zone, from: Math.max(from, LANE.bottom + 1), to }
      : { zone, from, to: Math.min(to, LANE.top) };
  });

const inLane = ({ y }: Cell): boolean => y >= LANE.top && y <= LANE.bottom;

/** Is it spread over the zones of a region? A CDN is in every city, and monitoring looks from outside. */
export function spansZones(kind: ComponentKind, { own = [] }: Pick<Scenario, 'own'> = {}): boolean {
  return (
    !isZonal({ kind, own: own.includes(kind) }) && !['internet', 'cdn', 'monitor'].includes(kind)
  );
}

/**
 * Zones are buildings of one region, so whatever runs in a building must stand in that region. The
 * place tells the rest: a machine is in one zone, and what runs in both has the lane between them.
 */
export function canStand(
  { zones, regions = [], own }: Pick<Scenario, 'zones' | 'regions' | 'own'>,
  kind: ComponentKind,
  at: Cell,
): Result {
  if (!zones || kind === 'monitor' || regionAt(regions, at)) return OK;
  if (at.x < REGION_LEFT)
    return AT_THE_EDGE.includes(kind)
      ? OK
      : fail(t('This runs in a data center: place it inside your region.'));
  if (kind === 'cdn' || spansZones(kind, { own }) === inLane(at)) return OK;
  if (zones === 3)
    return fail(
      inLane(at)
        ? t('This runs on one machine: place it in zone A, B or C.')
        : t('This runs in all three zones: place it in the green lane.'),
    );
  return fail(
    inLane(at)
      ? t('This runs on one machine: place it in zone A or zone B.')
      : t('This runs in both zones: place it in the lane between them.'),
  );
}

/** The nearest free square where it may stand. A machine stays in its zone. */
export function nearestSpot(
  scenario: Pick<Scenario, 'zones' | 'regions' | 'own'>,
  kind: ComponentKind,
  from: Cell,
  isFree: (at: Cell) => boolean,
): Cell | undefined {
  const cells = Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
    x: i % BOARD_COLS,
    y: Math.floor(i / BOARD_COLS),
  }));
  return cells
    .filter((at) => at.x >= REGION_LEFT && canStand(scenario, kind, at).ok && isFree(at))
    .filter(
      (at) =>
        spansZones(kind, scenario) ||
        zoneOf(at.y, scenario.zones) === zoneOf(from.y, scenario.zones),
    )
    .sort((a, b) => pathLength(from, a) - pathLength(from, b))[0];
}

/** Does this go on when one zone goes dark? A group with a single server has it in one of them. */
export function inEveryZone({ kind, x, instances, own }: OpsNode): boolean {
  if (x < REGION_LEFT || own || !spansZones(kind)) return false;
  return !COMPONENTS[kind].instances || instances > 1;
}

/** The servers of a group are dealt out like cards, and the zone that it is drawn in gets the first. */
export function serversIn(
  { y, instances }: OpsNode,
  zone: Zone,
  open: readonly Zone[],
  zones?: Zones,
): number {
  const home = Math.max(0, open.indexOf(zoneOf(y, zones)));
  const turn = (open.indexOf(zone) - home + open.length) % open.length;
  return Math.ceil((instances - turn) / open.length);
}

/** Where the users of a region come in. */
export function entryOf(region: Region): Cell {
  return region.area ? { x: region.area.x + 1, y: region.area.y + 1 } : HOME_ENTRY;
}

/** The faraway region that this cell belongs to, if any. */
export function regionAt(regions: readonly Region[], { x, y }: Cell): Region | undefined {
  return regions.find(({ area }) => {
    if (!area) return false;
    return x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
  });
}

/** Around the users who live near your servers. */
const HOME_USERS = { x: 0, y: 3, width: 4, height: 4 };
/** Even they are not next door. */
export const NEAR_PING = 5;

/**
 * The places where users live, as soon as there are two. The one near home has no area of its own in a
 * level, so it gets one here, unless another region takes that room.
 */
export function shoresOf(regions: readonly Region[]): readonly Required<Region>[] {
  let shores = known.get(regions);
  if (!shores) known.set(regions, (shores = findShores(regions)));
  return shores;
}

/** Every request asks for them, and the regions of a board never change. */
const known = new WeakMap<readonly Region[], readonly Required<Region>[]>();

function findShores(regions: readonly Region[]): Required<Region>[] {
  if (regions.length < 2) return [];
  const { x, y, width, height } = HOME_USERS;
  const isTaken = regions.some(
    ({ area: a }) =>
      a && a.x < x + width && a.x + a.width > x && a.y < y + height && a.y + a.height > y,
  );
  return regions.flatMap((region) => {
    if (region.area) return [{ ...region, area: region.area }];
    return isTaken ? [] : [{ ...region, area: HOME_USERS, ping: region.ping || NEAR_PING }];
  });
}

/** Does a wire of this many milliseconds cross an ocean? */
export const isFar = (ping: number): boolean => ping > NEAR_PING;

/** Round trip between two cells, in milliseconds. Everything goes through home. */
export function pingBetween(regions: readonly Region[], a: Cell, b: Cell): number {
  const shores = shoresOf(regions);
  const from = regionAt(shores, a);
  const to = regionAt(shores, b);
  return from === to ? 0 : (from?.ping ?? 0) + (to?.ping ?? 0);
}

/** Wires run along 45° lines, so length is octile distance. */
export function pathLength(a: Cell, b: Cell): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
}

/** Parts that touch gain nothing over parts with a square between them, or the best board would be a heap. */
const SHORTEST = 2;

export function wireLength(regions: readonly Region[], a: Cell, b: Cell): number {
  return Math.max(SHORTEST, pathLength(a, b)) + pingBetween(regions, a, b) / MS_PER_CELL;
}

/** Ticks that a message takes to go to the other end of a wire and back. */
export function roundTrip(regions: readonly Region[], a: Cell, b: Cell): number {
  return (2 * wireLength(regions, a, b)) / CELLS_PER_TICK;
}

/**
 * Did a file take too long? Only files are judged: people wait for their own
 * data, which cannot be copied next door, but not for pictures.
 */
export function isTooSlow(age: number): boolean {
  return age > SLOW_FILE_TICKS;
}
