import { COMPONENTS } from './components';
import type { Scenario } from './level';
import { INSIDES, machinesOf } from './insides';
import { REGION_LEFT, regionAt, serversIn, spansZones } from './regions';
import type { OpsSim } from './sim';
import { BOARD_COLS, BOARD_ROWS, zoneOf, zonesOf } from './types';
import type { ComponentKind, Link, NodeId, OpsNode, Point, Zone, Zones } from './types';
import { distanceToWire, wirePoints } from './wires';

/**
 * The board under the hood. A part that the provider runs, or that stands between the zones, is a
 * short way of drawing several machines. In a lane, each of them goes to its own zone. Anywhere else,
 * they stand together, where the part was. The simulation knows nothing of it.
 */
export interface Tile extends Point {
  /** The part that it belongs to. */
  node: OpsNode;
  name: string;
  /** What this machine is on its own: a group is made of servers. */
  look: ComponentKind;
  zone: Zone;
  /** More than one, if they do not all fit on the board. */
  count: number;
  downTicks: number;
  /** Half of a pair: does it do the work, or wait? */
  half?: 'active' | 'standby';
  /** One of the machines that stand together for a part that the provider runs. */
  grouped?: true;
}

/** Servers of one group that are drawn in each zone. The last one stands for those that follow. */
const mostIn = (zones?: Zones): number => (zones === 3 ? 2 : 3);
/** Where they go first. Between two zones, that leaves the middle to the wires. */
const rowFor = (zone: Zone, zones?: Zones): number =>
  (zones === 3 ? { A: 1, B: 4, C: 7 } : { A: 3, B: 6, C: 6 })[zone];

type Board = Pick<OpsSim, 'nodes' | 'level' | 'regions' | 'outage' | 'topology'>;

/** Is it drawn once, and runs in every zone? */
export function isFolded({ level, regions }: Board, node: OpsNode): boolean {
  return (
    Boolean(level.zones) &&
    node.x >= REGION_LEFT &&
    spansZones(node.kind, level) &&
    !regionAt(regions, node)
  );
}

/** Does the provider run it? */
export const isRented = ({ kind, own }: Pick<OpsNode, 'kind' | 'own'>): boolean =>
  !own && COMPONENTS[kind].managed !== undefined;

/** Would the provider run it, if it were placed on this board? */
export const isRentedIn = ({ own = [] }: Pick<Scenario, 'own'>, kind: ComponentKind): boolean =>
  isRented({ kind, own: own.includes(kind) });

/** Is there more to see under the hood? */
export const hasHood = (board: Board): boolean =>
  [...board.nodes].some((node) => isFolded(board, node) || isRented(node));

export function unfold(board: Board): Tile[] {
  const { zones } = board.level;
  const nodes = [...board.nodes];
  const folded = nodes.filter((node) => isFolded(board, node)).sort((a, b) => a.x - b.x);
  const tiles = nodes
    .filter((node) => !folded.includes(node) && !isRented(node))
    .map((node): Tile => {
      const { name, kind, x, y, downTicks } = node;
      return { node, name, look: kind, x, y, zone: zoneOf(y, zones), count: 1, downTicks };
    });
  const rented = nodes.filter((node) => !folded.includes(node) && isRented(node));
  const taken = new Set([...tiles, ...rented].map(cellOf));
  for (let row = 0; row < mostIn(zones); row++) {
    for (const node of folded) {
      // A square is kept for each server that may still come, so that nothing jumps when one does.
      if (row >= mostPerZone(node, zones)) continue;
      for (const zone of homesOf(node, zones)) {
        const spot = freeSpot(node.x, zone, taken, zones);
        if (!spot) continue;
        taken.add(cellOf(spot));
        const count = countAt(board, node, zone, row);
        if (count > 0) tiles.push({ ...machine(board, node, zone, row), ...spot, count });
      }
    }
  }
  for (const node of rented) {
    const group = together(board, node, taken);
    for (const tile of group) taken.add(cellOf(tile));
    tiles.push(...group);
  }
  return tiles;
}

/** The machines of a part side by side, around the square of the part. */
function together(board: Board, node: OpsNode, taken: ReadonlySet<string>): Tile[] {
  const machines = machinesOf(node.kind);
  const cells = roomAround(board, node, machines.length, taken);
  // The active half keeps its place on the board when the other one takes over.
  const isTurned = node.activeZone === 'B';
  return cells.map((at, i) => {
    const { look, live } = machines[i]!;
    const waits = (live === 'waits') !== isTurned;
    const half = COMPONENTS[node.kind].failover ? (waits ? 'standby' : 'active') : undefined;
    return {
      node,
      name: `${node.name}.${i + 1}`,
      look,
      ...at,
      zone: zoneOf(at.y, board.level.zones),
      // Without room for all of them, the last one stands for those that are missing.
      count: i === cells.length - 1 ? machines.length - i : 1,
      downTicks: half === 'standby' ? 0 : node.downTicks,
      grouped: true,
      ...(half && { half }),
    };
  });
}

/** A row or a column of free squares, one of which is the square of the part. */
function roomAround(
  { level, regions, topology }: Board,
  node: OpsNode,
  wanted: number,
  taken: ReadonlySet<string>,
): Point[] {
  const { x, y, id } = node;
  const isFree = (at: Point) =>
    (at.x === x && at.y === y) ||
    (at.x >= 0 &&
      at.x < BOARD_COLS &&
      at.y >= 0 &&
      at.y < BOARD_ROWS &&
      !taken.has(cellOf(at)) &&
      regionAt(regions, at) === regionAt(regions, node) &&
      (!level.zones || at.x >= REGION_LEFT === x >= REGION_LEFT));
  // The wires of others should not pass behind a machine that is only drawn here.
  const others = [...topology.links.values()]
    .filter(({ from, to }) => from !== id && to !== id)
    .map(({ from, to }) => wirePoints(topology.nodes.get(from)!, topology.nodes.get(to)!));
  const hidden = (at: Point) =>
    at.x === x && at.y === y ? 0 : others.filter((wire) => distanceToWire(at, wire) < 0.45).length;

  for (let size = wanted; size > 1; size--) {
    const lines = [0, 1].flatMap((across) =>
      Array.from({ length: size }, (_, before) => {
        const cells = Array.from({ length: size }, (__, i) => ({
          x: x + across * (i - before),
          y: y + (1 - across) * (i - before),
        }));
        // Boards are read from left to right, so machines of one part go above each other.
        const cost =
          10 * cells.reduce((sum, at) => sum + hidden(at), 0) +
          3 * across +
          Math.abs(before - Math.floor((size - 1) / 2));
        return { cells, cost };
      }),
    );
    const [best] = lines.filter(({ cells }) => cells.every(isFree)).sort((a, b) => a.cost - b.cost);
    if (best) return best.cells;
  }
  return [{ x, y }];
}

const cellOf = ({ x, y }: Point): string => `${x},${y}`;

/** The zones that a part has machines in. Two are enough for a pair. */
const homesOf = ({ kind }: OpsNode, zones?: Zones): Zone[] =>
  COMPONENTS[kind].failover ? ['A', 'B'] : zonesOf(zones);

const mostPerZone = ({ kind, level }: OpsNode, zones?: Zones): number =>
  Math.ceil((COMPONENTS[kind].instances?.[level - 1] ?? 1) / zonesOf(zones).length);

/** How many machines this tile stands for. */
function countAt({ level, outage }: Board, node: OpsNode, zone: Zone, row: number): number {
  if (!COMPONENTS[node.kind].instances) return row === 0 ? 1 : 0;
  // Those that a power cut leaves are all in the other zones. One in the dark says what happened.
  if (outage?.zone === zone) return row === 0 ? 1 : 0;
  const lit = zonesOf(level.zones).filter((one) => one !== outage?.zone);
  const here = serversIn(node, zone, lit, level.zones);
  if (row < mostIn(level.zones) - 1) return here > row ? 1 : 0;
  return Math.max(0, here - row);
}

function machine(
  { level, outage }: Board,
  node: OpsNode,
  zone: Zone,
  row: number,
): Omit<Tile, 'x' | 'y' | 'count'> {
  const { instances, failover } = COMPONENTS[node.kind];
  const isDark = outage?.zone === zone;
  const homes = homesOf(node, level.zones);
  const half = failover ? (node.activeZone === zone ? 'active' : 'standby') : undefined;
  return {
    node,
    name: `${node.name}.${row * homes.length + homes.indexOf(zone) + 1}`,
    look: machinesOf(node.kind)[0]?.look ?? (instances ? 'server' : node.kind),
    zone,
    // Only the half that works is busy starting.
    downTicks: isDark ? outage.ticks : half === 'standby' ? 0 : node.downTicks,
    ...(half && { half }),
  };
}

/** The nearest free square of this zone. The same column first: boards are read from left to right. */
function freeSpot(
  x: number,
  zone: Zone,
  taken: ReadonlySet<string>,
  zones?: Zones,
): Point | undefined {
  const cost = (at: Point) => Math.abs(at.y - rowFor(zone, zones)) + 2.5 * Math.abs(at.x - x);
  return (
    Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
      x: i % BOARD_COLS,
      y: Math.floor(i / BOARD_COLS),
    }))
      .filter((at) => at.x >= REGION_LEFT && zoneOf(at.y, zones) === zone && !taken.has(cellOf(at)))
      // The name of the region is written in its first corner.
      .filter((at) => at.x > REGION_LEFT + 1 || at.y > 0)
      .sort((a, b) => cost(a) - cost(b))[0]
  );
}

/** Does it take requests now? */
const works = ({ half, downTicks }: Tile): boolean => half !== 'standby' && downTicks === 0;

/** The one machine of a part that handles this request, all the way there and back. */
export function handlerOf(tiles: readonly Tile[], id: NodeId, request: number): Tile | undefined {
  const all = tiles.filter(({ node }) => node.id === id);
  const able = all.filter(works);
  const from = able.length > 0 ? able : all;
  return from[(request * 7 + id * 3) % from.length];
}

export interface FlatWire {
  from: Tile;
  to: Tile;
  link: Link;
}

/** Each machine may call each machine of the next part, in any zone. A standby gets no calls. */
export function wiresBetween(tiles: readonly Tile[], links: Iterable<Link>): FlatWire[] {
  const byNode = Map.groupBy(tiles, ({ node }) => node.id);
  const open = (id: NodeId) => (byNode.get(id) ?? []).filter(({ half }) => half !== 'standby');
  return [...links].flatMap((link) =>
    open(link.from).flatMap((from) => open(link.to).map((to) => ({ from, to, link }))),
  );
}

/** The machines of a part that keeps data copy it from one to the next. */
export function copiesBetween(tiles: readonly Tile[]): [Tile, Tile][] {
  const holders = tiles.filter(
    ({ node: { kind } }) => machinesOf(kind).length > 0 && INSIDES[kind]?.copies,
  );
  return [...Map.groupBy(holders, ({ node }) => node.id).values()].flatMap((machines) =>
    machines.slice(1).map((to, i): [Tile, Tile] => [machines[i]!, to]),
  );
}
