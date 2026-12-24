import { COMPONENTS } from './components';
import type { Lesson } from './level';
import type { ComponentKind } from './types';

/** A small architecture diagram of a level, worked out from its data. */
export interface Blueprint {
  tiles: readonly Tile[];
  /** Pairs of indexes into `tiles`. */
  wires: readonly (readonly [number, number])[];
  columns: number;
  rows: number;
}

export interface Tile {
  kind: ComponentKind;
  /** Taught by this level. */
  isNew: boolean;
  /** Steps from the users. */
  column: number;
  /** Counted from the middle, so that columns are centred. */
  row: number;
}

export function blueprintOf(level: Lesson): Blueprint {
  const taught = [...level.introduces, ...(level.revisits ?? [])];
  const kinds = partsOf(level, taught);
  const callersOf = (kind: ComponentKind) => [
    ...new Set(
      COMPONENTS[kind].drawnAfter.flatMap(
        (group) => group.find((caller) => kinds.includes(caller)) ?? [],
      ),
    ),
  ];
  const columnOf = (kind: ComponentKind): number =>
    1 + Math.max(-1, ...callersOf(kind).map(columnOf));

  const entries = Array.from({ length: level.regions?.length ?? 1 }, () => 'internet' as const);
  const placed = [...entries, ...kinds.filter((kind) => kind !== 'internet')].map((kind) => ({
    kind,
    isNew: taught.includes(kind),
    // Monitoring has no wires: it stands with the servers it watches.
    column: columnOf(kind === 'monitor' ? 'server' : kind),
  }));
  const heights = new Map(
    [...Map.groupBy(placed, (tile) => tile.column)].map(([column, tiles]) => [
      column,
      tiles.length,
    ]),
  );
  const filled = new Map<number, number>();
  const tiles = placed.map((tile) => {
    const above = filled.get(tile.column) ?? 0;
    filled.set(tile.column, above + 1);
    return { ...tile, row: above - (heights.get(tile.column)! - 1) / 2 };
  });
  return {
    tiles,
    wires: tiles.flatMap((to, j) =>
      tiles.flatMap((from, i) => (callersOf(to.kind).includes(from.kind) ? [[i, j] as const] : [])),
    ),
    columns: Math.max(...heights.keys()) + 1,
    rows: Math.max(...heights.values()),
  };
}

/** What stands on the board at first, plus what the level teaches. For an empty board, what one may buy. */
function partsOf(level: Lesson, taught: readonly ComponentKind[]): ComponentKind[] {
  const given = (level.prebuilt?.nodes ?? []).map((node) => node.kind);
  const drawn = [...given, ...taught];
  const parts = drawn.length > 0 ? drawn : level.unlocked;
  return ['internet', ...new Set(parts)];
}
