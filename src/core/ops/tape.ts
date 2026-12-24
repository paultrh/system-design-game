import { t } from '../shared/i18n';
import { OK, fail } from '../shared/result';
import type { Result } from '../shared/result';
import { COMPONENTS } from './components';
import type { Topology } from './routing';
import { BOARD_COLS, BOARD_ROWS } from './types';
import type { Link, NodeId, OpsNode, Point } from './types';

/**
 * Tape around several arrows. They become one bundle: whatever goes in on one side comes out at
 * every part on the other. It is free, and only notation: the simulation knows the links.
 */
export interface Tape {
  id: number;
  /** Where the arrows meet: a square of the grid, like a part. */
  x: number;
  y: number;
  /** Each of these is linked to each part in `to`, always. */
  from: NodeId[];
  to: NodeId[];
}

/** One line to draw, for one link or for many. */
export interface Arrow {
  /** Its links, the first one standing for all. */
  links: Link[];
  from: OpsNode | Tape;
  to: OpsNode | Tape;
}

/** Tape in one line: 'web api > cache queue @ 9 5' goes around these links, and sits on that square. */
export function tapeIn(text: string): { x: number; y: number; from: string[]; to: string[] } {
  const [ends = '', spot = ''] = text.split('@');
  const [from = [], to = []] = ends.split('>').map((side) => side.trim().split(/\s+/));
  const [x = 0, y = 0] = spot.trim().split(/\s+/).map(Number);
  return { x, y, from, to };
}

export const isTape = (end: OpsNode | Tape): end is Tape => 'from' in end;

/** Does this tape hold the link between these two? */
const holds = (tape: Tape, { from, to }: Pick<Link, 'from' | 'to'>): boolean =>
  tape.from.includes(from) && tape.to.includes(to);

/** What tape needs from the board that it is on. */
interface Board {
  readonly topology: Topology;
  newId(): number;
  canLink(from: NodeId, to: NodeId): Result;
  link(from: NodeId, to: NodeId): Result;
}

/** All the tape on a board. */
export class Tapes {
  private readonly all = new Map<number, Tape>();

  constructor(private readonly board: Board) {}

  get size(): number {
    return this.all.size;
  }

  get(id: number): Tape | undefined {
    return this.all.get(id);
  }

  values(): IterableIterator<Tape> {
    return this.all.values();
  }

  /** Puts back what `values` gave. */
  restore(tapes: Iterable<Tape>): void {
    this.all.clear();
    for (const tape of tapes) this.all.set(tape.id, tape);
  }

  /** Sticks tape on links that are there already. Does nothing if one of them is not. */
  stick({ x, y, from, to }: Omit<Tape, 'id'>): void {
    const { topology } = this.board;
    const links = [...topology.links.values()].filter(
      (link) => from.includes(link.from) && to.includes(link.to),
    );
    if (links.length < from.length * to.length) return;
    const { id } = this.bundle(
      links.map((link) => link.id),
      { x, y },
    );
    if (id !== undefined) this.move(id, x, y);
  }

  /**
   * Tapes these links together where they pass `at`. What goes in on one side then comes out at
   * every part on the other, so links that were missing for that are added.
   */
  bundle(links: readonly number[], at: Point): Result & { id?: number; added?: number } {
    const { topology } = this.board;
    const picked = links.map((id) => topology.links.get(id)).filter((link) => link !== undefined);
    if (picked.length === 0) return fail(t('Pull the tape across the arrows to bundle.'));
    const older = [...this.all.values()].filter((tape) => picked.some((link) => holds(tape, link)));
    const from = [...new Set([...older.flatMap((t) => t.from), ...picked.map((l) => l.from)])];
    const to = [...new Set([...older.flatMap((t) => t.to), ...picked.map((l) => l.to)])];
    if (from.some((id) => to.includes(id))) {
      return fail(t('These arrows follow one another. Tape arrows that run side by side.'));
    }
    const before = topology.links.size;
    const linked = this.linkEvery(from, to);
    if (!linked.ok) return linked;
    for (const { id } of older) this.all.delete(id);
    const id = this.board.newId();
    this.all.set(id, { id, ...this.clearSpot(at), from, to });
    return { ok: true, id, added: topology.links.size - before };
  }

  /** The links stay. */
  remove(id: number): Result {
    return this.all.delete(id) ? OK : fail(t('No such tape.'));
  }

  /** To the closest square. */
  move(id: number, toX: number, toY: number): Result {
    const [x, y] = [Math.round(toX), Math.round(toY)];
    const tape = this.all.get(id);
    if (!tape) return fail(t('No such tape.'));
    if (x < 0 || y < 0 || x > BOARD_COLS - 1 || y > BOARD_ROWS - 1) {
      return fail(t('Outside the board.'));
    }
    if (!this.isClear({ x, y }, id)) return fail(t('This spot is taken.'));
    Object.assign(tape, { x, y });
    return OK;
  }

  /** On which side of a tape would this part go? */
  sideOf(tapeId: number, nodeId: NodeId): 'from' | 'to' | null {
    const tape = this.all.get(tapeId);
    if (!tape || tape.from.includes(nodeId) || tape.to.includes(nodeId)) return null;
    const fits = (a: NodeId, b: NodeId) =>
      this.board.topology.hasLink(a, b) || this.board.canLink(a, b).ok;
    if (tape.from.every((id) => fits(id, nodeId))) return 'to';
    return tape.to.every((id) => fits(nodeId, id)) ? 'from' : null;
  }

  /** One more arrow into a tape, or out of it: the part is linked to everything on the other side. */
  join(tapeId: number, nodeId: NodeId): Result {
    const tape = this.all.get(tapeId);
    if (!tape) return fail(t('No such tape.'));
    if (tape.from.includes(nodeId) || tape.to.includes(nodeId))
      return fail(t('Already connected.'));
    const side = this.sideOf(tapeId, nodeId);
    if (!side) {
      const reason = this.board.canLink(tape.from[0]!, nodeId);
      return reason.ok ? fail(t('Not every arrow on this tape can go there.')) : reason;
    }
    const linked =
      side === 'to' ? this.linkEvery(tape.from, [nodeId]) : this.linkEvery([nodeId], tape.to);
    if (linked.ok) tape[side].push(nodeId);
    return linked;
  }

  /** Forgets what is gone, and moves tape out from under the parts. For after any change. */
  tidy(): void {
    const linked = (a: NodeId, b: NodeId) => this.board.topology.hasLink(a, b);
    for (const tape of [...this.all.values()]) {
      tape.from = tape.from.filter((a) => tape.to.some((b) => linked(a, b)));
      tape.to = tape.to.filter((b) => tape.from.some((a) => linked(a, b)));
      const whole = tape.from.every((a) => tape.to.every((b) => linked(a, b)));
      if (tape.from.length === 0 || !whole) this.all.delete(tape.id);
      else if (!this.isClear(tape, tape.id)) Object.assign(tape, this.clearSpot(tape, tape.id));
    }
  }

  /** Connects each of these to each of those, or changes nothing. */
  private linkEvery(from: readonly NodeId[], to: readonly NodeId[]): Result {
    const { topology } = this.board;
    const before = [...topology.links];
    for (const a of from) {
      for (const b of to) {
        if (topology.hasLink(a, b)) continue;
        const result = this.linkOnce(a, b);
        if (result.ok) continue;
        topology.links.clear();
        for (const [id, link] of before) topology.links.set(id, link);
        topology.rebuild();
        return result;
      }
    }
    return OK;
  }

  /** A part with a single output would drop its old link for the new one. Not here. */
  private linkOnce(a: NodeId, b: NodeId): Result {
    const { topology } = this.board;
    const source = topology.nodes.get(a);
    const isFull = source && COMPONENTS[source.kind].maxOut === 1 && topology.targets(a).length > 0;
    return isFull
      ? fail(
          t('{name} sends to one part only. Put a load balancer in between.', {
            name: source.name,
          }),
        )
      : this.board.link(a, b);
  }

  private isClear({ x, y }: Point, self?: number): boolean {
    const isElsewhere = (other: Point) => other.x !== x || other.y !== y;
    return (
      [...this.board.topology.nodes.values()].every(isElsewhere) &&
      [...this.all.values()].every((tape) => tape.id === self || isElsewhere(tape))
    );
  }

  /** The closest free square. */
  private clearSpot(at: Point, self?: number): Point {
    const spots: Point[] = [];
    for (let x = 0; x <= BOARD_COLS - 1; x++) {
      for (let y = 0; y <= BOARD_ROWS - 1; y++) spots.push({ x, y });
    }
    const distance = ({ x, y }: Point) => (x - at.x) * (x - at.x) + (y - at.y) * (y - at.y);
    spots.sort((a, b) => distance(a) - distance(b));
    return spots.find((spot) => this.isClear(spot, self)) ?? spots[0]!;
  }
}

/** Taped links run through their tape. All the others go straight. */
export function arrowsOf(topology: Topology, tapes: Iterable<Tape>): Arrow[] {
  const all = [...tapes];
  const arrows = new Map<string, Arrow>();
  const add = (key: string, link: Link, from: OpsNode | Tape, to: OpsNode | Tape) => {
    const arrow = arrows.get(key);
    if (arrow) arrow.links.push(link);
    else arrows.set(key, { links: [link], from, to });
  };
  for (const link of topology.links.values()) {
    const from = topology.nodes.get(link.from);
    const to = topology.nodes.get(link.to);
    if (!from || !to) continue;
    const tape = all.find((one) => holds(one, link));
    if (tape) {
      add(`${from.id}>t${tape.id}`, link, from, tape);
      add(`t${tape.id}>${to.id}`, link, tape, to);
    } else add(`${from.id}>${to.id}`, link, from, to);
  }
  return [...arrows.values()];
}
