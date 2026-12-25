import { COMPONENTS } from './components';
import { REGION_LEFT, regionAt, spansZones } from './regions';
import type { OpsSim } from './sim';
import { BOARD_COLS, BOARD_ROWS, zoneOf } from './types';
import type { ComponentKind, Link, NodeId, OpsNode, Point, Zone } from './types';

/**
 * The board without its lane. A part between the zones is a short way of drawing several machines:
 * here, each of them stands in its own zone. The simulation knows nothing of it.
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
}

/** Servers of one group that are drawn in each zone. The last one stands for those that follow. */
const MOST = 3;
/** Where they go first, which leaves the middle to the wires. */
const ROW: Record<Zone, number> = { A: 3, B: 6 };
const ZONES: readonly Zone[] = ['A', 'B'];

type Board = Pick<OpsSim, 'nodes' | 'level' | 'regions' | 'outage'>;

/** Is it drawn once, and runs in both zones? */
export function isFolded({ level, regions }: Board, node: OpsNode): boolean {
  return (
    level.zones === true &&
    node.x >= REGION_LEFT &&
    spansZones(node.kind) &&
    !regionAt(regions, node)
  );
}

export function unfold(board: Board): Tile[] {
  const nodes = [...board.nodes];
  const folded = nodes.filter((node) => isFolded(board, node)).sort((a, b) => a.x - b.x);
  const tiles = nodes
    .filter((node) => !folded.includes(node))
    .map((node): Tile => {
      const { name, kind, x, y, downTicks } = node;
      return { node, name, look: kind, x, y, zone: zoneOf(y), count: 1, downTicks };
    });
  const taken = new Set(tiles.map(cellOf));
  for (let row = 0; row < MOST; row++) {
    for (const node of folded) {
      // A square is kept for each server that may still come, so that nothing jumps when one does.
      if (row >= mostPerZone(node)) continue;
      for (const zone of ZONES) {
        const spot = freeSpot(node.x, zone, taken);
        if (!spot) continue;
        taken.add(cellOf(spot));
        const count = countAt(board, node, zone, row);
        if (count > 0) tiles.push({ ...machine(board, node, zone, row), ...spot, count });
      }
    }
  }
  return tiles;
}

const cellOf = ({ x, y }: Point): string => `${x},${y}`;

const mostPerZone = ({ kind, level }: OpsNode): number =>
  Math.ceil((COMPONENTS[kind].instances?.[level - 1] ?? 1) / 2);

/** How many machines this tile stands for. */
function countAt({ outage }: Board, node: OpsNode, zone: Zone, row: number): number {
  if (!COMPONENTS[node.kind].instances) return row === 0 ? 1 : 0;
  // Those that a power cut leaves are all in the other zone. One in the dark says what happened.
  if (outage?.zone === zone) return row === 0 ? 1 : 0;
  const first = zoneOf(node.y) === zone;
  const here = outage
    ? node.instances
    : first
      ? Math.ceil(node.instances / 2)
      : Math.floor(node.instances / 2);
  if (row < MOST - 1) return here > row ? 1 : 0;
  return Math.max(0, here - row);
}

function machine(
  { outage }: Board,
  node: OpsNode,
  zone: Zone,
  row: number,
): Omit<Tile, 'x' | 'y' | 'count'> {
  const { instances, failover } = COMPONENTS[node.kind];
  const isDark = outage?.zone === zone;
  const half = failover ? (node.activeZone === zone ? 'active' : 'standby') : undefined;
  return {
    node,
    name: `${node.name}.${row * 2 + (zone === 'A' ? 1 : 2)}`,
    look: instances ? 'server' : failover ? 'db' : node.kind,
    zone,
    // Only the half that works is busy starting.
    downTicks: isDark ? outage.ticks : half === 'standby' ? 0 : node.downTicks,
    ...(half && { half }),
  };
}

/** The nearest free square of this zone. The same column first: boards are read from left to right. */
function freeSpot(x: number, zone: Zone, taken: ReadonlySet<string>): Point | undefined {
  const cost = (at: Point) => Math.abs(at.y - ROW[zone]) + 2.5 * Math.abs(at.x - x);
  return Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
    x: i % BOARD_COLS,
    y: Math.floor(i / BOARD_COLS),
  }))
    .filter((at) => at.x >= REGION_LEFT && zoneOf(at.y) === zone && !taken.has(cellOf(at)))
    .sort((a, b) => cost(a) - cost(b))[0];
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

/** Each machine may call each machine of the next part, in either zone. A standby gets no calls. */
export function wiresBetween(tiles: readonly Tile[], links: Iterable<Link>): FlatWire[] {
  const byNode = Map.groupBy(tiles, ({ node }) => node.id);
  const open = (id: NodeId) => (byNode.get(id) ?? []).filter(({ half }) => half !== 'standby');
  return [...links].flatMap((link) =>
    open(link.from).flatMap((from) => open(link.to).map((to) => ({ from, to, link }))),
  );
}

/** Whatever keeps data in both zones copies it from one to the other. */
export function copiesBetween(tiles: readonly Tile[]): [Tile, Tile][] {
  const holders = tiles.filter(
    ({ node }) => COMPONENTS[node.kind].managed && KEEPS_DATA.includes(node.kind),
  );
  return [...Map.groupBy(holders, ({ node }) => node.id).values()].flatMap(([a, b]) =>
    a && b ? [[a, b] as [Tile, Tile]] : [],
  );
}

const KEEPS_DATA: readonly ComponentKind[] = ['manageddb', 'storage', 'queue', 'log', 'keyval'];
