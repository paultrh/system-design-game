import { expect, it } from 'vitest';
import { blueprintOf } from '../../src/core/ops/blueprint';
import { LEVELS } from '../../src/core/ops/levels';
import { mayCall } from '../../src/core/ops/routing';

it.each(LEVELS.map((level) => [level.id, level] as const))(
  'draws %s with legal wires and nothing left out',
  (_, level) => {
    const { tiles, wires } = blueprintOf(level);
    for (const [from, to] of wires) {
      expect(mayCall(tiles[from]!.kind, tiles[to]!.kind)).toBe(true);
      expect(tiles[from]!.column).toBeLessThan(tiles[to]!.column);
    }
    const wired = new Set(wires.map(([, to]) => to));
    tiles.forEach(({ kind }, i) => {
      if (kind !== 'internet' && kind !== 'monitor') expect(wired, kind).toContain(i);
    });
    expect(tiles.filter((tile) => tile.isNew).map((tile) => tile.kind)).toEqual(
      expect.arrayContaining([...level.introduces, ...(level.revisits ?? [])]),
    );
    expect(tiles.filter(({ kind }) => kind === 'internet')).toHaveLength(
      level.regions?.length ?? 1,
    );
    const cells = tiles.map(({ column, row }) => `${column}/${row}`);
    expect(new Set(cells).size).toBe(cells.length);
  },
);
