import { COMPONENTS, upgradeCost } from '../../src/core/ops/components';
import type { OpsSim } from '../../src/core/ops/sim';
import { BOARD_COLS, BOARD_ROWS } from '../../src/core/ops/types';
import type { ComponentKind, OpsNode } from '../../src/core/ops/types';

/** Dearest losses first. An index does the work of ten databases, so nothing can stand in for it. */
const ORDER: readonly ComponentKind[] = [
  'index',
  'db',
  'cache',
  'feeds',
  'warehouse',
  'document',
  'graph',
  'timeseries',
  'gateway',
  'server',
  'asg',
  'worker',
  'transcoder',
];

/** Is there money for it, and is the third star still within reach afterwards? */
function worthBuying(sim: OpsSim, price: number): boolean {
  const { challenge } = sim.level;
  return sim.cash >= price && (challenge.type !== 'maxCost' || sim.cost + price <= challenge.value);
}

/** What a careful player does with spare money: a second one of everything that can die. */
export function buySpares(sim: OpsSim): void {
  // The monkey sleeps in the first wave.
  if (sim.waveIndex === 0) return;
  shareStores(sim);
  for (const wanted of [2, 3, 4]) {
    for (const kind of ORDER) {
      for (const node of [...sim.nodes].filter((n) => n.kind === kind)) {
        const spare = kind === 'db' ? 'replica' : kind;
        const twins = twinsOf(sim, node, spare);
        if (twins.length + 1 < wanted) addTwin(sim, node, spare);
        else for (const twin of [node, ...twins]) if (twin.level < wanted) improve(sim, twin);
      }
    }
  }
}

/** A second group that the solution does not know of also needs each new store. */
function shareStores(sim: OpsSim): void {
  const groups = [...sim.nodes].filter(({ kind }) => kind === 'asg');
  for (const group of groups)
    for (const { id } of groups.flatMap((other) => sim.topology.targets(other.id)))
      sim.link(group.id, id);
}

const callersOf = (sim: OpsSim, node: OpsNode): OpsNode[] =>
  [...sim.topology.links.values()]
    .filter((link) => link.to === node.id)
    .map((link) => sim.topology.nodes.get(link.from)!);

function twinsOf(sim: OpsSim, node: OpsNode, spare: ComponentKind): OpsNode[] {
  if (node.kind === 'db') return sim.topology.targets(node.id).filter((n) => n.kind === spare);
  const callers = callersOf(sim, node);
  const targets = callers.flatMap((caller) => sim.topology.targets(caller.id));
  return [...new Set(targets)].filter((n) => n !== node && n.kind === spare);
}

function improve(sim: OpsSim, node: OpsNode): void {
  const price = upgradeCost(node.kind, node.level);
  if (price !== null && sim.cash > 350 && worthBuying(sim, price)) sim.upgrade(node.id);
}

function addTwin(sim: OpsSim, node: OpsNode, spare: ComponentKind): void {
  if (!worthBuying(sim, COMPONENTS[spare].price)) return;
  const callers = callersOf(sim, node).filter((n) => !(node.kind === 'db' && n.kind === 'shard'));
  // Whoever sends to one part only would leave the first one for the spare.
  if (callers.some(({ kind }) => COMPONENTS[kind].maxOut === 1)) return;
  const targets = sim.topology.targets(node.id);
  const cell = freeCell(sim, node, spare);
  if (!cell) return;
  const { id } = sim.place(spare, cell.x, cell.y);
  if (id === undefined) return;
  if (node.kind === 'db') sim.link(node.id, id);
  for (const caller of callers) sim.link(caller.id, id);
  if (node.kind !== 'db') for (const target of targets) sim.link(id, target.id);
}

/** In the other zone if there is one, and as close as possible. */
function freeCell(
  sim: OpsSim,
  node: OpsNode,
  kind: ComponentKind,
): { x: number; y: number } | null {
  const cells = Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
    x: i % BOARD_COLS,
    y: Math.floor(i / BOARD_COLS),
  }));
  const half = BOARD_ROWS / 2;
  const cost = ({ x, y }: { x: number; y: number }) =>
    Math.hypot(x - node.x, y - node.y) + (sim.level.zones && y < half === node.y < half ? 20 : 0);
  return (
    cells.filter((c) => sim.canPlace(kind, c.x, c.y).ok).sort((a, b) => cost(a) - cost(b))[0] ??
    null
  );
}
