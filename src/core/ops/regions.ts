import { fail, OK } from '../shared/result';
import type { Result } from '../shared/result';
import { t } from '../shared/i18n';
import { COMPONENTS } from './components';
import type { Region, Scenario } from './level';
import { BOARD_ROWS, TICKS_PER_SECOND } from './types';
import type { ComponentKind, OpsNode } from './types';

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
const AT_THE_EDGE: readonly ComponentKind[] = ['cdn', 'limiter', 'waf', 'lb', 'monitor'];

/** Zones are buildings of one region, so whatever runs in a building must stand in that region. */
export function canStand(
  { zones, regions = [] }: Pick<Scenario, 'zones' | 'regions'>,
  kind: ComponentKind,
  at: Cell,
): Result {
  const fits =
    !zones || at.x >= REGION_LEFT || AT_THE_EDGE.includes(kind) || !!regionAt(regions, at);
  return fits ? OK : fail(t('This runs in a data center: place it in zone A or zone B.'));
}

/** Does this go on when one zone goes dark? The provider runs it in both, or a group has servers in each. */
export function inBothZones({ kind, x, instances }: OpsNode): boolean {
  if (x < REGION_LEFT || kind === 'cdn' || kind === 'monitor') return false;
  return COMPONENTS[kind].instances ? instances > 1 : !COMPONENTS[kind].zonal;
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

/** Round trip between two cells, in milliseconds. Everything goes through home. */
export function pingBetween(regions: readonly Region[], a: Cell, b: Cell): number {
  const from = regionAt(regions, a);
  const to = regionAt(regions, b);
  return from === to ? 0 : (from?.ping ?? 0) + (to?.ping ?? 0);
}

/** Wires run along 45° lines, so length is octile distance. */
export function pathLength(a: Cell, b: Cell): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
}

export function wireLength(regions: readonly Region[], a: Cell, b: Cell): number {
  return pathLength(a, b) + pingBetween(regions, a, b) / MS_PER_CELL;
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
