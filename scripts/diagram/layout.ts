/**
 * Places the boxes of a diagram, so that nobody has to think of coordinates. Columns count the steps
 * from the users. A link that jumps over a column gets a bend there, which keeps it off the boxes.
 */

export interface Point {
  x: number;
  y: number;
}

interface Item {
  column: number;
  y: number;
  /** Bends need less room than boxes. */
  height: number;
  before: string[];
  after: string[];
}

const BEND = 0.45;
const SWEEPS = 24;

/** In columns and rows. The links must not form a loop. */
export function layout(
  names: readonly string[],
  links: readonly (readonly [string, string])[],
): { boxes: Map<string, Point>; routes: Point[][] } {
  const columns = columnsOf(names, links);
  const items = new Map<string, Item>();
  const add = (name: string, column: number, height: number) =>
    items.set(name, { column, y: 0, height, before: [], after: [] });
  for (const name of names) add(name, columns.get(name)!, 1);

  const stops = links.map(([from, to], i) => {
    const bends: string[] = [];
    for (let column = columns.get(from)! + 1; column < columns.get(to)!; column++) {
      bends.push(`bend ${i} ${column}`);
      add(bends.at(-1)!, column, BEND);
    }
    const route = [from, ...bends, to];
    for (const [k, name] of route.entries()) {
      if (k > 0) items.get(name)!.before.push(route[k - 1]!);
      if (k < route.length - 1) items.get(name)!.after.push(route[k + 1]!);
    }
    return route;
  });

  const byColumn = [...Map.groupBy(items.values(), ({ column }) => column).values()];
  for (const column of byColumn) spread(column);
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    // Towards the callers, then back towards the called: each box ends up near those it talks to.
    const side = sweep % 2 === 0 ? 'before' : 'after';
    for (const column of sweep % 2 === 0 ? byColumn : byColumn.toReversed()) {
      for (const item of column) {
        const near = item[side].map((name) => items.get(name)!.y);
        if (near.length > 0) item.y = near.reduce((sum, y) => sum + y, 0) / near.length;
      }
      spread(column);
    }
  }

  const at = (name: string): Point => ({ x: items.get(name)!.column, y: items.get(name)!.y });
  return {
    boxes: new Map(names.map((name) => [name, at(name)])),
    routes: stops.map((route) => route.map(at)),
  };
}

/** The longest way from the users to each box. */
function columnsOf(
  names: readonly string[],
  links: readonly (readonly [string, string])[],
): Map<string, number> {
  const columns = new Map(names.map((name) => [name, 0]));
  // Without a loop, no way is longer than the number of boxes.
  for (let step = 1; step < names.length; step++) {
    for (const [from, to] of links) {
      columns.set(to, Math.max(columns.get(to)!, columns.get(from)! + 1));
    }
  }
  return columns;
}

/** Pushes the items of a column apart, in their order, around where they wanted to be. */
function spread(column: Item[]): void {
  column.sort((a, b) => a.y - b.y);
  const middle = average(column);
  for (const [i, item] of column.entries()) {
    const above = column[i - 1];
    if (above) item.y = Math.max(item.y, above.y + (above.height + item.height) / 2);
  }
  const shift = middle - average(column);
  for (const item of column) item.y += shift;
}

const average = (column: readonly Item[]) =>
  column.reduce((sum, { y }) => sum + y, 0) / column.length;
