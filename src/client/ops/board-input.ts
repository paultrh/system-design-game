import { t } from '../../core/shared/i18n';
import { isTape } from '../../core/ops/tape';
import type { Tape } from '../../core/ops/tape';
import type { OpsSim } from '../../core/ops/sim';
import type { ComponentKind, NodeId, OpsNode, Point } from '../../core/ops/types';
import { OK } from '../../core/shared/result';
import type { Result } from '../../core/shared/result';
import { TAPE_STRIP, connectorOf, showsConnector, tapeConnectorOf } from './board-renderer';
import type { BoardCamera } from './board-camera';
import type { BoardRenderer, BoardView } from './board-renderer';

const DRAG_THRESHOLD = 0.25;
/** How close to a connector dot a press must be, in cells. */
const DOT_REACH = { mouse: 0.18, touch: 0.32 };
/** How far from a component, in cells, a press still counts as on it. */
const SNAP = 0.7;
/** Pixels a finger may tremble before it pans the board. */
const PAN_THRESHOLD = 8;
/** Pulling something this close to the side of the board, in pixels, shows more of it. */
const EDGE = { width: 44, speed: 7 };

/** The screen around the board. */
interface Host {
  sim(): OpsSim;
  renderer(): BoardRenderer;
  camera(): BoardCamera;
  canvas(): HTMLCanvasElement | null;
  /** Gives feedback on a command, and says whether it worked. */
  attempt(result: Result, success: 'place' | 'link' | 'remove'): boolean;
  notify(text: string, tone: 'info' | 'danger'): void;
  changed(): void;
}

/** Turns what a mouse or a finger does on the board into commands and selections. */
export class BoardInput {
  readonly view: BoardView = {
    hoverCell: null,
    selectedNode: null,
    selectedLinks: [],
    taping: null,
    selectedTape: null,
    placing: null,
    traced: null,
    placementOk: false,
    dragging: null,
    hoverNode: null,
    cursor: null,
    flat: false,
    forecast: null,
  };

  /** The part that follows the next click, for those who cannot drag. */
  moving: NodeId | null = null;
  /** Pulling tape: from where, once the pointer is down. */
  private tapeTool: { start: Point | null } | null = null;
  /** A press on a component. It becomes a click, a new connection or a move. */
  private pressed: {
    what: OpsNode | Tape;
    at: Point;
    origin: Point;
    does: 'link' | 'move';
    moving: boolean;
  } | null = null;
  /** A finger on the board: it pans, or acts where it lifts if it did not move. */
  private touch: { from: Point; left: number; top: number; panned: boolean } | null = null;
  /** The fingers that are on the board, by pointer. */
  private readonly fingers = new Map<number, Point>();
  /** Two fingers: how far apart they were, what they hold, and how large a square was. */
  private pinch: { gap: number; middle: Point; square: number } | null = null;
  /** The button to connect was pressed: the next tap says to what. */
  private linking: OpsNode | null = null;

  constructor(private readonly host: Host) {}

  private get sim(): OpsSim {
    return this.host.sim();
  }

  get isLinking(): boolean {
    return this.linking !== null;
  }

  get isTaping(): boolean {
    return this.tapeTool !== null;
  }

  /** Building needs the lane, so a flat board makes way for it. */
  get isBuilding(): boolean {
    const { placing, cursor } = this.view;
    return (
      placing !== null || cursor !== null || this.moving !== null || this.isTaping || this.isLinking
    );
  }

  /** Is a part on its way, with the pointer still down? */
  get isMoving(): boolean {
    return this.pressed?.moving === true;
  }

  // -------------------------------------------------------------- selection

  clearSelection(): void {
    this.view.selectedNode = null;
    this.view.selectedLinks = [];
    this.view.selectedTape = null;
    this.moving = null;
    this.stopTaping();
    this.cancelPress();
  }

  /** Forgets the press, and puts a component that was being moved back. */
  cancelPress(): void {
    const { pressed } = this;
    this.pressed = null;
    this.linking = null;
    this.view.dragging = null;
    if (pressed?.moving) this.shift(pressed, pressed.origin);
    this.setCursor('');
  }

  private shift({ what }: NonNullable<typeof this.pressed>, to: Point): void {
    if (isTape(what)) this.sim.tapes.move(what.id, to.x, to.y);
    else this.sim.move(what.id, to.x, to.y);
  }

  private stopTaping(): void {
    this.tapeTool = null;
    this.view.taping = null;
  }

  pickTape(): void {
    const start = this.tapeTool === null;
    const { selectedLinks } = this.view;
    this.view.placing = null;
    // Arrows that are selected already need no pulling.
    if (selectedLinks.length > 0) this.tapeSelected();
    else {
      this.clearSelection();
      if (start) this.tapeTool = { start: null };
    }
    this.host.changed();
  }

  private applyTape(): void {
    const strip = this.view.taping;
    this.stopTaping();
    if (!strip) return;
    const { from, to } = strip;
    const across = this.host.renderer().arrowsAcross(this.sim, from, to);
    // A click tapes the arrow under it.
    const [one] = across.links.length > 0 ? [] : [this.host.renderer().arrowAt(this.sim, to)];
    if (one)
      this.tapeLinks(
        one.links.map(({ id }) => id),
        to,
      );
    else this.tapeLinks(across.links, across.at);
  }

  tapeSelected(): void {
    const { selectedLinks } = this.view;
    this.tapeLinks(selectedLinks, this.selectedAt);
  }

  private tapeLinks(links: readonly number[], at: Point): void {
    const result = this.sim.tapes.bundle(links, at);
    if (!this.host.attempt(result, 'place')) return;
    this.clearSelection();
    this.view.selectedTape = result.id ?? null;
    const added = result.added ?? 0;
    if (added > 0) {
      const what = added === 1 ? t('1 connection') : t('{added} connections', { added });
      this.host.notify(
        t('{what} added: tape connects every part on its left to every part on its right.', {
          what,
        }),
        'info',
      );
    }
  }

  /** `from`: where on the screen it was pressed, since it may be dragged from there. */
  pickPart(kind: ComponentKind | null, from: Point | null = null): void {
    this.paletteDrag = from;
    this.clearSelection();
    this.view.placing = this.view.placing === kind ? null : kind;
    this.host.changed();
  }

  private placeAt(cell: Point, keepPlacing: boolean): void {
    const kind = this.view.placing;
    if (!kind) return;
    const old = this.replaceable(kind, cell);
    const result: Result & { id?: NodeId } = old
      ? this.sim.evolve(old.id)
      : this.sim.place(kind, cell.x, cell.y);
    if (!this.host.attempt(result, 'place')) return;
    if (!keepPlacing) this.view.placing = null;
    this.view.selectedNode = keepPlacing ? null : (old?.id ?? result.id ?? null);
  }

  /** The part on this square, if the one in hand is what it can evolve into. */
  private replaceable(kind: ComponentKind, { x, y }: Point): OpsNode | undefined {
    const there = this.sim.nodeAt(x, y);
    return there && this.sim.evolutionOf(there)?.into === kind ? there : undefined;
  }

  private fits(kind: ComponentKind, cell: Point): boolean {
    return !!this.replaceable(kind, cell) || this.sim.canPlace(kind, cell.x, cell.y).ok;
  }

  /** Links in whichever direction makes sense, so players need not remember it. */
  private connect(from: OpsNode, to: OpsNode): void {
    const forward = this.sim.canLink(from.id, to.id);
    const backwards = !forward.ok && this.sim.canLink(to.id, from.id).ok;
    const [asks, answers] = backwards ? [to, from] : [from, to];
    const before = this.sim.topology.targets(asks.id);
    if (!this.host.attempt(this.sim.link(asks.id, answers.id), 'link')) return;
    // Some parts have a single way on, and the new one takes the place of the old one.
    const lost = before.find(({ id }) => !this.sim.topology.hasLink(asks.id, id));
    if (lost) {
      this.host.notify(
        t('{name} has one way on. It now leads to {to}, and no longer to {lost}.', {
          name: asks.name,
          to: answers.name,
          lost: lost.name,
        }),
        'info',
      );
    }
  }

  private linkable(from: OpsNode | Tape): Set<NodeId> {
    const { sim } = this;
    const fits = (id: NodeId) =>
      isTape(from)
        ? sim.tapes.sideOf(from.id, id) !== null
        : sim.canLink(from.id, id).ok || sim.canLink(id, from.id).ok;
    return new Set([...sim.nodes].map(({ id }) => id).filter(fits));
  }

  // --------------------------------------------------------------- keyboard

  /** The square that a part in hand would go to. */
  pointAt(cell: Point): void {
    this.view.hoverCell = cell;
    this.view.hoverNode = null;
    if (this.view.placing) {
      this.view.placementOk = this.fits(this.view.placing, cell);
    }
  }

  /** Shows an arrow that is not connected yet. */
  pull(from: OpsNode | Tape, to: Point): void {
    this.view.dragging = {
      from: isTape(from) ? null : from.id,
      start: from,
      to,
      valid: this.linkable(from),
    };
  }

  /** Connects two things, or cuts the connection that they have. */
  connectOrCut(from: OpsNode | Tape, to: OpsNode | Tape): void {
    const both = [from.id, to.id];
    const links = [...this.sim.topology.links.values()]
      .filter((link) => from !== to && both.includes(link.from) && both.includes(link.to))
      .map(({ id }) => id);
    if (links.length > 0) this.host.attempt(this.sim.unlinkAll(links), 'remove');
    else this.drop(from, to);
  }

  /** What a click on this square does. */
  clickAt(cell: Point, thing: OpsNode | Tape | undefined, shift: boolean): void {
    if (this.view.placing) this.placeAt(cell, shift);
    else if (this.moving !== null) this.moveTo(cell);
    else if (thing && !isTape(thing) && this.hasBug(thing)) this.sim.squash(thing.id);
    else if (thing) this.toggle(thing);
    else this.clearSelection();
    this.host.changed();
  }

  private moveTo(cell: Point): void {
    if (this.moving === null) return;
    if (!this.host.attempt(this.sim.move(this.moving, cell.x, cell.y), 'place')) return;
    this.sim.tapes.tidy();
    this.moving = null;
  }

  private hasBug({ id }: OpsNode): boolean {
    return [...this.sim.bugs.values()].some((bug) => bug.nodeId === id);
  }

  /** Selects it, or lets go of it. */
  private toggle(what: OpsNode | Tape): void {
    const { selectedNode, selectedTape } = this.view;
    const id = what.id !== (isTape(what) ? selectedTape : selectedNode) ? what.id : null;
    this.view.selectedNode = isTape(what) ? null : id;
    this.view.selectedTape = isTape(what) ? id : null;
    this.view.selectedLinks = [];
  }

  removeSelected(): void {
    const { selectedNode, selectedLinks, selectedTape } = this.view;
    if (selectedTape !== null) this.host.attempt(this.sim.tapes.remove(selectedTape), 'remove');
    else if (selectedLinks.length > 0)
      this.host.attempt(this.sim.unlinkAll(selectedLinks), 'remove');
    else if (selectedNode !== null) this.host.attempt(this.sim.sell(selectedNode), 'remove');
    this.clearSelection();
  }

  /** Connects the selected part to the next one that is tapped. */
  startLink(): void {
    const from = this.sim.topology.nodes.get(this.view.selectedNode ?? -1);
    if (!from) return;
    this.linking = from;
    this.pull(from, from);
    this.host.changed();
  }

  private finishLink(point: Point): void {
    const from = this.linking;
    const to = this.targetNear(point);
    this.cancelPress();
    // The first part stays selected, as it often has more than one connection.
    if (from && to) this.drop(from, to);
    this.host.changed();
  }

  toggleMove(): void {
    if (this.sim.phase !== 'build') return;
    this.moving = this.moving === null ? this.view.selectedNode : null;
    this.host.changed();
  }

  // ---------------------------------------------------------- pointer input

  private boardPoint(event: PointerEvent): Point {
    const box = this.host.canvas()!.getBoundingClientRect();
    return this.host.renderer().toBoard(event.clientX - box.left, event.clientY - box.top);
  }

  readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    if (event.pointerType === 'touch') {
      if (event.isPrimary) this.fingers.clear();
      this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.fingers.size > 1) {
        this.startPinch();
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
        return;
      }
      this.pinch = null;
    }
    if (event.pointerType === 'touch' && !this.grabs(event)) {
      const { scrollLeft, scrollTop } = this.scroller;
      this.touch = {
        from: { x: event.clientX, y: event.clientY },
        left: scrollLeft,
        top: scrollTop,
        panned: false,
      };
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    this.press(event);
  };

  /** The second finger says that the first one meant nothing else. */
  private startPinch(): void {
    if (!this.linking) this.cancelPress();
    this.touch = null;
    if (this.tapeTool) this.tapeTool.start = this.view.taping = null;
    this.pinch = { ...this.grip, square: this.host.camera().size };
  }

  /** The distance between two fingers, and the point between them. */
  private get grip(): { gap: number; middle: Point } {
    const [a, b] = [...this.fingers.values()] as [Point, Point];
    return {
      gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  private movePinch(pinch: NonNullable<typeof this.pinch>): void {
    if (this.fingers.size < 2) return;
    const { gap, middle } = this.grip;
    this.host.camera().zoom((pinch.square * gap) / pinch.gap, pinch.middle, middle);
    pinch.middle = middle;
  }

  /** Returns whether this finger was one of two. The one that stays does nothing more. */
  private lift({ pointerId }: PointerEvent): boolean {
    this.fingers.delete(pointerId);
    const pinched = this.pinch !== null;
    if (this.fingers.size === 0) this.pinch = null;
    return pinched;
  }

  private get scroller(): HTMLElement {
    return this.host.canvas()!.parentElement!;
  }

  /** Would this finger take hold of a component, rather than of the board? */
  private grabs(event: PointerEvent): boolean {
    if (this.tapeTool) return true;
    if (this.view.placing || this.moving !== null || this.linking) return false;
    if (this.view.flat) return false;
    const point = this.boardPoint(event);
    return (
      this.tapeNear(point, event) !== null ||
      (this.dotNear(point, event) ?? this.nodeNear(point)) !== undefined
    );
  }

  /** Fingers are wide, so the closest component counts too. */
  private nodeNear(point: Point): OpsNode | undefined {
    const distance = (n: OpsNode) => Math.hypot(n.x - point.x, n.y - point.y);
    const [closest] = [...this.sim.nodes].sort((a, b) => distance(a) - distance(b));
    return closest && distance(closest) < SNAP ? closest : undefined;
  }

  /** The dot of a tape, or its strip. */
  private tapeNear(
    point: Point,
    event: PointerEvent,
  ): { tape: Tape; does: 'link' | 'move' } | null {
    const reach = event.pointerType === 'touch' ? DOT_REACH.touch : DOT_REACH.mouse;
    for (const tape of this.sim.tapes.values()) {
      const dot = tapeConnectorOf(tape);
      if (Math.hypot(dot.x - point.x, dot.y - point.y) < reach) return { tape, does: 'link' };
      const dx = Math.abs(tape.x - point.x) - TAPE_STRIP.width / 2;
      const dy = Math.abs(tape.y - point.y) - TAPE_STRIP.height / 2;
      if (Math.max(dx, dy) < reach / 3) return { tape, does: 'move' };
    }
    return null;
  }

  private dotNear(point: Point, event: PointerEvent): OpsNode | undefined {
    const reach = event.pointerType === 'touch' ? DOT_REACH.touch : DOT_REACH.mouse;
    return [...this.sim.nodes].find((node) => {
      const dot = connectorOf(node);
      return (
        showsConnector(this.sim, node, this.view) &&
        Math.hypot(dot.x - point.x, dot.y - point.y) < reach
      );
    });
  }

  private setCursor(cursor: '' | 'grab' | 'grabbing' | 'crosshair'): void {
    // The first reset comes before the first render.
    const canvas = this.host.canvas();
    if (canvas) canvas.style.cursor = cursor;
  }

  private press(event: PointerEvent): void {
    const point = this.boardPoint(event);
    if (this.view.flat) {
      this.pressMachine(point, event.shiftKey);
      return;
    }
    if (this.linking) {
      this.finishLink(point);
      return;
    }
    const cell = roundCell(point);
    const dot = this.dotNear(point, event);
    const node = dot ?? this.nodeNear(point);
    if (this.view.placing) {
      this.placeAt(cell, event.shiftKey);
      // At once, as the board may move to keep the new part in sight.
      this.host.changed();
      return;
    }
    if (this.tapeTool) {
      this.tapeTool.start = point;
      this.view.taping = { from: point, to: point, links: [] };
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    const held = this.tapeNear(point, event);
    if (held) {
      this.pressed = {
        what: held.tape,
        at: point,
        origin: { x: held.tape.x, y: held.tape.y },
        does: held.does,
        moving: false,
      };
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    if (this.moving !== null) {
      this.moveTo(cell);
      return;
    }
    if (node) {
      if (!dot && this.hasBug(node)) {
        this.sim.squash(node.id);
        return;
      }
      this.pressed = {
        what: node,
        at: point,
        origin: { x: node.x, y: node.y },
        does: dot || this.onlyLinks(node, event) ? 'link' : 'move',
        moving: false,
      };
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    this.view.selectedNode = null;
    this.view.selectedTape = null;
    this.selectArrow(point, event.shiftKey);
    this.host.changed();
  }

  /**
   * The Internet stays where it is, so all of it draws connections. So does every part under a finger, which is
   * too wide for a dot: there, a button moves it.
   */
  private onlyLinks({ kind }: OpsNode, { pointerType }: PointerEvent): boolean {
    return kind === 'internet' || (pointerType === 'touch' && kind !== 'monitor');
  }

  /** A flat board is for looking, repairing and choosing: its machines are not placed one by one. */
  private pressMachine(point: Point, more: boolean): void {
    const node = this.host.renderer().partAt(point);
    if (node && this.hasBug(node)) this.sim.squash(node.id);
    else if (node) this.toggle(node);
    else {
      this.view.selectedNode = null;
      this.selectArrow(point, more);
    }
    this.host.changed();
  }

  /** With Shift, one arrow more, or one less. */
  private selectArrow(point: Point, more: boolean): void {
    const found =
      this.host
        .renderer()
        .arrowAt(this.sim, point)
        ?.links.map(({ id }) => id) ?? [];
    const before = more ? this.view.selectedLinks : [];
    const again = found.length > 0 && found.every((id) => before.includes(id));
    this.view.selectedLinks = again
      ? before.filter((id) => !found.includes(id))
      : [...new Set([...before, ...found])];
    // Tape goes halfway between the arrows that were clicked.
    this.selectedAt =
      more && before.length > 0
        ? { x: (this.selectedAt.x + point.x) / 2, y: (this.selectedAt.y + point.y) / 2 }
        : point;
  }
  private selectedAt: Point = { x: 0, y: 0 };

  readonly onPointerMove = (event: PointerEvent): void => {
    this.pointer = event;
    this.view.cursor = null;
    if (this.fingers.has(event.pointerId))
      this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pinch) {
      this.movePinch(this.pinch);
      return;
    }
    if (this.touch) {
      const { from, left, top } = this.touch;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (Math.hypot(dx, dy) > PAN_THRESHOLD) this.touch.panned = true;
      if (this.touch.panned) {
        this.scroller.scrollLeft = left - dx;
        this.scroller.scrollTop = top - dy;
      }
      return;
    }
    const point = this.boardPoint(event);
    const cell = roundCell(point);
    this.view.hoverCell = cell;
    if (this.view.placing) {
      this.view.placementOk = this.fits(this.view.placing, cell);
    }
    if (this.tapeTool?.start) {
      const from = this.tapeTool.start;
      const { links } = this.host.renderer().arrowsAcross(this.sim, from, point);
      this.view.taping = { from, to: point, links };
    } else if (this.pressed) this.drag(this.pressed, point);
    else this.hover(point, event);
  };

  private pointer: PointerEvent | null = null;

  /** Lets an arrow or a part reach what is off the screen. Called on every frame. */
  scrollAtEdge(): void {
    const pulling = this.view.dragging ?? this.view.taping ?? this.pressed?.moving;
    if (!pulling || !this.pointer || this.view.cursor || this.linking) return;
    const { scroller } = this;
    const { left, right, top, bottom } = this.host.camera().room;
    const { clientX, clientY } = this.pointer;
    const { scrollLeft, scrollTop } = scroller;
    scroller.scrollLeft += wayOut(clientX, left, right) * EDGE.speed;
    scroller.scrollTop += wayOut(clientY, top, bottom) * EDGE.speed;
    if (scroller.scrollLeft !== scrollLeft || scroller.scrollTop !== scrollTop)
      this.onPointerMove(this.pointer);
  }

  private hover(point: Point, event: PointerEvent): void {
    if (this.view.flat) {
      this.setCursor('');
      return;
    }
    const busy = this.view.placing !== null || this.moving !== null || this.tapeTool !== null;
    const node = busy ? undefined : (this.dotNear(point, event) ?? this.nodeNear(point));
    this.view.hoverNode = node?.id ?? null;
    const held = busy ? null : this.tapeNear(point, event);
    if (this.tapeTool) this.setCursor('crosshair');
    else if (held) this.setCursor(held.does === 'link' ? 'crosshair' : 'grab');
    else if (!node) this.setCursor('');
    else if (node.kind === 'internet' || this.dotNear(point, event)) this.setCursor('crosshair');
    else this.setCursor(this.sim.phase === 'build' ? 'grab' : '');
  }

  private drag(pressed: NonNullable<typeof this.pressed>, point: Point): void {
    const { what, at, origin } = pressed;
    const dx = point.x - at.x;
    const dy = point.y - at.y;
    const started = this.view.dragging !== null || pressed.moving;
    if (!started && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
    if (pressed.does === 'link') {
      const over = this.targetNear(point);
      this.view.dragging ??= {
        from: isTape(what) ? null : what.id,
        start: what,
        to: point,
        valid: this.linkable(what),
      };
      this.view.dragging.to = over ? { x: over.x, y: over.y } : point;
      return;
    }
    // Tape is only on the drawing, so it may move at any time.
    if (!isTape(what) && this.sim.phase !== 'build') {
      this.pressed = null;
      // It cannot, and says why.
      this.host.attempt(this.sim.move(what.id, what.x, what.y), 'place');
      return;
    }
    pressed.moving = true;
    this.setCursor('grabbing');
    // It moves at once, wires included, and skips squares that are taken.
    const cell = roundCell({ x: origin.x + dx, y: origin.y + dy });
    this.shift(pressed, cell);
  }

  readonly onPointerUp = (event: PointerEvent): void => {
    if (this.lift(event)) return;
    if (this.touch) {
      const { panned } = this.touch;
      this.touch = null;
      if (!panned) this.press(event);
      return;
    }
    if (this.tapeTool?.start) {
      this.applyTape();
      return;
    }
    if (!this.pressed) return;
    const { what, moving, origin } = this.pressed;
    if (moving) {
      this.sim.tapes.tidy();
      if (what.x !== origin.x || what.y !== origin.y) this.host.attempt(OK, 'place');
      this.setCursor('grab');
    } else if (this.view.dragging) this.drop(what, this.targetNear(this.boardPoint(event)));
    else this.toggle(what);
    this.view.dragging = null;
    this.pressed = null;
    this.host.changed();
  };

  /** The end of an arrow that was drawn from one of them to the other. */
  private drop(from: OpsNode | Tape, to: OpsNode | Tape | undefined): void {
    if (!to || to === from) return;
    if (isTape(from) && isTape(to))
      this.host.notify(t('Pull an arrow from tape to a part.'), 'danger');
    else if (isTape(from)) this.host.attempt(this.sim.tapes.join(from.id, to.id), 'link');
    else if (isTape(to)) this.host.attempt(this.sim.tapes.join(to.id, from.id), 'link');
    else this.connect(from, to);
  }

  /** What an arrow would end on. */
  private targetNear(point: Point): OpsNode | Tape | undefined {
    const node = this.nodeNear(point);
    const away = (p: Point) => Math.hypot(p.x - point.x, p.y - point.y);
    const tape = [...this.sim.tapes.values()].find((one) => away(one) < SNAP);
    return node && (!tape || away(node) <= away(tape)) ? node : tape;
  }

  readonly onPointerCancel = (event: PointerEvent): void => {
    this.lift(event);
    this.touch = null;
    this.cancelPress();
  };

  readonly onPointerLeave = (): void => {
    this.view.hoverCell = null;
    this.view.hoverNode = null;
  };

  /** Dropping a part dragged from the palette straight onto the board. */
  readonly onWindowPointerUp = (event: PointerEvent): void => {
    const start = this.paletteDrag;
    this.paletteDrag = null;
    if (!start || !this.view.placing) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 24) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (target instanceof HTMLCanvasElement) {
      this.placeAt(roundCell(this.boardPoint(event)), event.shiftKey);
    }
  };
  private paletteDrag: Point | null = null;
}

/** Towards which side to go on: -1, 1, or 0 when it is near none of them. */
function wayOut(at: number, start: number, end: number): number {
  return at > end - EDGE.width ? 1 : at < start + EDGE.width ? -1 : 0;
}

function roundCell(p: Point): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}
