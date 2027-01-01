import { BOARD_COLS, BOARD_ROWS } from '../../core/ops/types';
import type { Point } from '../../core/ops/types';
import type { BoardRenderer } from './board-renderer';

/** A square that a finger hits without care, in pixels. */
const FINGER = 44;
const LARGEST = 88;
/** What floats over the top and the bottom of the board, in pixels. The board can be pulled out from under it. */
const OVERLAYS = 40;
/** The height of the card of a part that was touched, at the bottom. */
const CARD = 72;
/** Free squares around what is framed. */
const AIR = 1.6;

interface Frame {
  square: number;
  left: number;
  top: number;
}

/**
 * The part of the board that a phone shows. Its squares are as large as a finger, so the board is larger than the
 * screen: one finger drags it, and two make it larger or smaller.
 */
export class BoardCamera {
  /** The size of a square, in pixels. Zero where the whole board always fits: on everything but phones. */
  private square = 0;
  /** What to go back to after the wave, unless the player chose something else since. */
  private before: Frame | null = null;

  constructor(
    private readonly scroller: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: BoardRenderer,
    /** Do numbers and buttons float over the board? */
    private readonly isCovered: () => boolean,
  ) {}

  /** What is free of buttons. The board goes on under those at the right, which shows that there is more. */
  get room(): DOMRect {
    const { left, top } = this.scroller.getBoundingClientRect();
    const { clientWidth, clientHeight } = this.scroller;
    const rail = parseFloat(getComputedStyle(this.scroller).paddingRight) || 0;
    return new DOMRect(left, top, clientWidth - rail, clientHeight);
  }

  /** The whole board at once. */
  private get smallest(): number {
    const { width, height } = this.room;
    return Math.min(width / BOARD_COLS, height / BOARD_ROWS);
  }

  /** The screen has another size, or was turned. Returns whether it is a phone only now. */
  fit(isPhone: boolean): boolean {
    const isNew = isPhone && this.square === 0;
    this.show(isPhone ? this.square || FINGER : 0);
    return isNew;
  }

  /** Two fingers: the squares change, and what was between the fingers stays there. */
  zoom(square: number, from: Point, to: Point): void {
    if (this.square === 0) return;
    const box = this.canvas.getBoundingClientRect();
    const held = this.renderer.toBoard(from.x - box.x, from.y - box.y);
    this.show(square);
    const now = this.canvas.getBoundingClientRect();
    const at = this.renderer.toPixels(held);
    this.scroller.scrollLeft += now.x + at.x - to.x;
    this.scroller.scrollTop += now.y + at.y - to.y;
    this.before = null;
  }

  /** The last pixel of the board that is on the screen, and not under the buttons. */
  get sight(): number {
    return this.square === 0 ? Infinity : this.scroller.scrollLeft + this.room.width;
  }

  /** Is a part of the board off the screen? */
  get hidesSome(): boolean {
    return this.square > this.smallest + 1;
  }

  get size(): number {
    return this.square;
  }

  /** Puts the middle of these parts in the middle of the screen. */
  centre(parts: Iterable<Point>): void {
    const around = boundsOf(parts);
    if (this.square === 0 || !around) return;
    const box = this.canvas.getBoundingClientRect();
    const view = this.room;
    const middle = this.renderer.toPixels({
      x: (around.left + around.right) / 2,
      y: (around.top + around.bottom) / 2,
    });
    this.scroller.scrollLeft += box.x + middle.x - (view.x + view.width / 2);
    this.scroller.scrollTop += box.y + middle.y - (view.y + view.height / 2);
  }

  /** Moves the board no more than it takes to see this part, between what lies over the board. */
  reveal(part: Point): void {
    if (this.square === 0) return;
    const box = this.canvas.getBoundingClientRect();
    const { x, y } = this.renderer.toPixels(part);
    const { left, right, top, bottom } = this.room;
    const [above, below] = this.isCovered() ? [OVERLAYS + 10, CARD] : [0, 0];
    const half = this.square / 2;
    const off = (at: number, start: number, end: number) =>
      Math.min(0, at - half - start) + Math.max(0, at + half - end);
    this.scroller.scrollLeft += off(box.x + x, left, right);
    this.scroller.scrollTop += off(box.y + y, top + above, bottom - below);
  }

  /** While a wave runs, nothing may fail off the screen. */
  watch(parts: Iterable<Point>): void {
    const all = [...parts];
    const around = boundsOf(all);
    if (this.square === 0 || !around) return;
    const { scrollLeft, scrollTop } = this.scroller;
    const room = this.room;
    const before = { square: this.square, left: scrollLeft, top: scrollTop };
    const height = room.height - (this.isCovered() ? OVERLAYS * 2 : 0);
    this.show(
      Math.min(
        this.square,
        room.width / (around.right - around.left + AIR),
        height / (around.bottom - around.top + AIR),
      ),
    );
    this.centre(all);
    this.before = before;
  }

  /** The wave is over: back to squares that can be touched. */
  rest(): void {
    if (!this.before || this.square === 0) return;
    const { square, left, top } = this.before;
    this.before = null;
    this.show(square);
    this.scroller.scrollLeft = left;
    this.scroller.scrollTop = top;
  }

  private show(square: number): void {
    const { scroller, canvas, smallest, room } = this;
    this.square = square === 0 ? 0 : Math.min(LARGEST, Math.max(smallest, square));
    const isLarger = this.square * BOARD_ROWS > room.height + 1;
    const size = (squares: number, free: number) =>
      this.square === 0 ? '' : `${Math.max(free, squares * this.square)}px`;
    scroller.style.paddingBlock = isLarger && this.isCovered() ? `${OVERLAYS}px` : '';
    canvas.style.width = size(BOARD_COLS, room.width);
    canvas.style.height = size(BOARD_ROWS, room.height);
    this.renderer.resize();
  }
}

function boundsOf(
  parts: Iterable<Point>,
): { left: number; right: number; top: number; bottom: number } | null {
  const all = [...parts];
  if (all.length === 0) return null;
  const xs = all.map(({ x }) => x);
  const ys = all.map(({ y }) => y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}
