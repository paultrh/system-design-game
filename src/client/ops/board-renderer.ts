import { percentage, t } from '../../core/shared/i18n';
import { COMPLAINS, healthOf } from '../../core/ops/advisor';
import { pathOf } from '../../core/ops/flows';
import { COMPONENTS, radiusOf, slotsOf } from '../../core/ops/components';
import { copiesBetween, handlerOf, isRented, unfold, wiresBetween } from '../../core/ops/flat';
import type { Tile } from '../../core/ops/flat';
import type { Region } from '../../core/ops/level';
import {
  isFar,
  LANE,
  pingBetween,
  REGION_LEFT,
  shoresOf,
  spansZones,
} from '../../core/ops/regions';
import type { Duty } from '../../core/ops/routing';
import type { OpsSim } from '../../core/ops/sim';
import { arrowsOf, isTape } from '../../core/ops/tape';
import type { Arrow, Tape } from '../../core/ops/tape';
import { BOARD_COLS, BOARD_ROWS } from '../../core/ops/types';
import type {
  ComponentKind,
  FailReason,
  NodeId,
  OpsEvent,
  OpsNode,
  Request,
  TrafficKind,
  Point,
} from '../../core/ops/types';
import { drawIcon } from '../ui/icons';
import { REDUCED_MOTION } from '../ui/device';
import {
  FONT_MONO,
  FONT_SANS,
  THEME,
  componentColor,
  healthColor,
  trafficColor,
} from '../ui/theme';
import { CLOUD } from '../ui/cloud';
import { traceShape } from './request-shapes';
import { crossing, distanceToWire, pointAlong, wireCurve, wirePoints } from '../../core/ops/wires';

const CLOUD_PATH = new Path2D(CLOUD);

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A link as it is drawn, in pixels. */
interface Wire {
  points: Point[];
  color: string;
  /** Lit up or selected. */
  strong: boolean;
  ocean: boolean;
}

/** What the player is currently doing, as far as drawing is concerned. */
export interface BoardView {
  hoverCell: Point | null;
  selectedNode: NodeId | null;
  /** The links of the selected arrow. */
  selectedLinks: readonly number[];
  placing: ComponentKind | null;
  /** Traffic whose path is lit up. */
  traced: TrafficKind | null;
  placementOk: boolean;
  /** Link being dragged from a node to the pointer, in cell coordinates. */
  dragging: { from: NodeId | null; start: Point; to: Point; valid: Set<NodeId> } | null;
  /** The strip of tape being pulled, and the links it would hold. */
  taping: { from: Point; to: Point; links: readonly number[] } | null;
  selectedTape: number | null;
  /** The component under the pointer. */
  hoverNode: NodeId | null;
  /** The square chosen with the keyboard. */
  cursor: Point | null;
  /** Under the hood: every machine, instead of the parts that stand for them. */
  flat: boolean;
}

interface Effect {
  kind: 'text' | 'ring' | 'cross';
  x: number;
  y: number;
  born: number;
  life: number;
  color: string;
  text?: string;
}

const NODE_SIZE = 0.74;
const CORNER = 0.17;
/** Pixels between a region's outline and the cells next to it. */
const SHORE = 3;
const REQUEST_SIZE = 0.075;
const CONNECTOR_SIZE = 0.09;
/** In cells. */
export const TAPE_STRIP = { width: 0.24, height: 0.66 };
const DUTY_TEXT: Record<Duty | 'standby', string> = {
  primary: t('reads + writes'),
  copy: t('reads only'),
  promoted: t('now primary'),
  standby: t('standby'),
};
const REASON_LABEL: Record<FailReason, string> = {
  timeout: t('504 timeout'),
  overload: t('503 full'),
  down: t('502 down'),
  noroute: t('404 no route'),
  crash: t('500 crash'),
  unfinished: t('never done'),
  lost: t('lost'),
  refused: t('come back later'),
};

/** The dot on a component's edge, from which connections are drawn. */
export function connectorOf(node: OpsNode): Point {
  return { x: node.x + NODE_SIZE / 2, y: node.y };
}

/** The dot of a tape, from which one arrow serves everything on it. */
export function tapeConnectorOf({ x, y }: Point): Point {
  return { x: x + 0.27, y };
}

/** Both ends of an arrow, in cells. */
const wireOf = ({ from, to }: Arrow): Point[] => wirePoints(from, to);

/** Dots appear when they are useful: under the pointer, on the selection, on loose parts. */
export function showsConnector(sim: OpsSim, node: OpsNode, view: BoardView): boolean {
  if (node.kind === 'monitor' || view.placing) return false;
  if (view.dragging) return view.dragging.from === node.id;
  if (view.hoverNode === node.id || view.selectedNode === node.id) return true;
  return ![...sim.topology.links.values()].some((l) => l.from === node.id || l.to === node.id);
}

export class BoardRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private cell = 60;
  private originX = 0;
  private originY = 0;
  private width = 0;
  private height = 0;
  private effects: Effect[] = [];
  private arrows: Arrow[] = [];
  /** What stands on the board while it is flat, and null otherwise. */
  private tiles: Tile[] | null = null;
  private readonly lastFailText = new Map<NodeId, number>();
  private readonly lastBlockRing = new Map<NodeId, number>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = clientWidth;
    this.height = clientHeight;
    this.canvas.width = Math.round(clientWidth * ratio);
    this.canvas.height = Math.round(clientHeight * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.cell = Math.min(clientWidth / BOARD_COLS, clientHeight / BOARD_ROWS);
    this.originX = (clientWidth - this.cell * BOARD_COLS) / 2;
    this.originY = (clientHeight - this.cell * BOARD_ROWS) / 2;
  }

  /** Pixel position to fractional cell coordinates, where node centres are integers. */
  toBoard(px: number, py: number): Point {
    return {
      x: (px - this.originX) / this.cell - 0.5,
      y: (py - this.originY) / this.cell - 0.5,
    };
  }

  toPixels(p: Point): Point {
    return {
      x: this.originX + (p.x + 0.5) * this.cell,
      y: this.originY + (p.y + 0.5) * this.cell,
    };
  }

  /** The part whose machine is under this point, on a flat board. */
  partAt(p: Point): OpsNode | undefined {
    return this.tiles?.find(({ x, y }) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) < 0.5)
      ?.node;
  }

  /** The arrow under this point. */
  arrowAt(sim: OpsSim, p: Point): Arrow | null {
    let best: Arrow | null = null;
    let bestDistance = 0.18;
    for (const arrow of this.tiles ? this.arrows : arrowsOf(sim.topology, sim.tapes.values())) {
      const d = distanceToWire(p, wireOf(arrow));
      if (d < bestDistance) {
        best = arrow;
        bestDistance = d;
      }
    }
    return best;
  }

  /** The arrows that a strip of tape from `a` to `b` would hold, and the middle of them. */
  arrowsAcross(sim: OpsSim, a: Point, b: Point): { links: number[]; at: Point } {
    const links: number[] = [];
    const points: Point[] = [];
    for (const arrow of arrowsOf(sim.topology, sim.tapes.values())) {
      const point = crossing(a, b, wireOf(arrow));
      if (!point) continue;
      points.push(point);
      links.push(...arrow.links.map(({ id }) => id));
    }
    return { links, at: middleOf(points) };
  }

  /** Turns simulation events into short-lived effects. */
  addEvents(sim: OpsSim, events: readonly OpsEvent[]): void {
    const now = performance.now();
    for (const event of events) {
      if (!('nodeId' in event)) continue;
      const node = sim.topology.nodes.get(event.nodeId);
      if (!node) continue;
      const { x, y } = this.placeOf(node);
      const at = { x, y, born: now };
      switch (event.type) {
        case 'fail': {
          this.effects.push({
            ...at,
            kind: 'cross',
            life: 500,
            color: trafficColor(event.kind),
          });
          // One label at a time per node: a pile of them is unreadable.
          if (isDue(this.lastFailText, node.id, now, 700))
            this.text(at, REASON_LABEL[event.reason], THEME.danger);
          break;
        }
        case 'slow':
          // A CDN always misses a few files. Only a region that suffers is worth a word.
          if (node.slow >= COMPLAINS && isDue(this.lastFailText, node.id, now, 900))
            this.text(at, t('too slow'), THEME.danger);
          break;
        case 'retry':
          this.effects.push({ ...at, kind: 'ring', life: 300, color: THEME.accent });
          break;
        case 'blocked':
          // A flood blocks dozens per second: one ring now and then says it all.
          if (isDue(this.lastBlockRing, node.id, now, 180))
            this.effects.push({ ...at, kind: 'ring', life: 260, color: THEME.ok });
          break;
        case 'breach':
          this.effects.push({ ...at, kind: 'ring', life: 900, color: THEME.danger });
          this.text(at, t('DATA BREACH'), THEME.danger, 1600);
          break;
        case 'crash':
          this.effects.push({ ...at, kind: 'ring', life: 700, color: THEME.danger });
          break;
        case 'recover':
          this.text(at, t('back up'), THEME.ok);
          break;
        case 'squash':
          this.effects.push({ ...at, kind: 'ring', life: 220, color: THEME.ink });
          if (event.done) this.text(at, t('rolled back'), THEME.ok);
          break;
        case 'scale':
          this.text(at, `×${event.instances}`, THEME.ink);
          break;
      }
    }
  }

  /** Where something happens to this part. On a flat board, that is at one of its machines. */
  private placeOf(node: OpsNode): Point {
    return handlerOf(this.tiles ?? [], node.id, Math.floor(Math.random() * 100)) ?? node;
  }

  private text(at: Point & { born: number }, text: string, color: string, life = 1000): void {
    this.effects.push({ ...at, kind: 'text', life, color, text });
  }

  /** `alpha` is the fraction of a tick elapsed since the last simulation step. */
  draw(sim: OpsSim, view: BoardView, alpha: number): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.width, this.height);
    this.tiles = view.flat ? unfold(sim) : null;
    this.drawGrid(sim, view);
    const groups = this.groups();
    for (const group of groups) this.drawGroup(group);
    this.drawRanges(sim, view);
    this.arrows = this.tiles
      ? wiresBetween(this.tiles, sim.topology.links.values()).map(({ from, to, link }) => ({
          from: asNode(from),
          to: asNode(to),
          links: [link],
        }))
      : arrowsOf(sim.topology, sim.tapes.values());
    this.drawLinks(sim, view);
    for (const shore of shoresOf(sim.regions)) this.drawDistance(shore);
    if (sim.level.zones) this.drawHome(sim.regions[0]);
    this.drawDraggedLink(view);
    this.drawRequests(sim, view, alpha);
    for (const { x, y } of groups) this.drawCloud(x, y, 0);
    if (this.tiles) for (const tile of this.tiles) this.drawNode(sim, asNode(tile), view, tile);
    else {
      for (const node of sim.nodes) this.drawNode(sim, node, view);
      for (const tape of sim.tapes.values()) this.drawTape(tape, view);
    }
    if (view.taping) this.drawTapeInHand(view.taping);
    this.drawGhost(view);
    if (view.cursor) this.drawCursor(view.cursor);
    this.drawEffects();
  }

  // ------------------------------------------------------------- background

  private drawGrid(sim: OpsSim, view: BoardView): void {
    const { ctx, cell } = this;
    if (sim.level.zones) this.drawZones(sim, view);
    for (const shore of shoresOf(sim.regions)) this.drawRegion(shore);
    ctx.fillStyle = THEME.grid;
    for (let y = 0; y < BOARD_ROWS; y++) {
      for (let x = 0; x < BOARD_COLS; x++) {
        const p = this.toPixels({ x, y });
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, cell * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** The squares of each part whose machines stand together, in pixels. */
  private groups(): Area[] {
    const grouped = (this.tiles ?? []).filter((tile) => tile.grouped);
    return [...Map.groupBy(grouped, ({ node }) => node.id).values()].map((machines) => {
      const first = this.toPixels(machines[0]!);
      const last = this.toPixels(machines.at(-1)!);
      const reach = this.cell * 0.47;
      return {
        x: first.x - reach,
        y: first.y - reach,
        width: last.x - first.x + reach * 2,
        // Down to the name of the last machine.
        height: last.y - first.y + reach * 2 + this.cell * 0.12,
      };
    });
  }

  /** Several machines, one part: the provider runs all that stands in here. */
  private drawGroup(area: Area): void {
    const { ctx, cell } = this;
    this.fillArea(area, `${THEME.cloud}14`);
    ctx.lineWidth = Math.max(1.5, cell * 0.025);
    ctx.strokeStyle = `${THEME.cloud}99`;
    ctx.stroke();
  }

  private drawZones(sim: OpsSim, { placing, flat }: BoardView): void {
    const { cell } = this;
    const left = this.originX + cell * REGION_LEFT + SHORE;
    const width = this.originX + cell * BOARD_COLS - SHORE - left;
    this.drawShore(left, this.originY + 10, width, cell * BOARD_ROWS - 20);
    const inside = { x: left + 6, width: width - 12 };
    const rows = (from: number, to: number) => ({
      ...inside,
      y: this.originY + from * cell,
      height: (to - from) * cell,
    });
    const lane = rows(LANE.top, LANE.bottom + 1);
    for (const zone of ['A', 'B'] as const) {
      const dark = sim.outage?.zone === zone;
      const area = flat
        ? rows(zone === 'A' ? 0 : BOARD_ROWS / 2, zone === 'A' ? BOARD_ROWS / 2 : BOARD_ROWS)
        : zone === 'A'
          ? rows(0, LANE.top)
          : rows(LANE.bottom + 1, BOARD_ROWS);
      const box = { ...area, y: zone === 'A' ? area.y + 16 : area.y + 5, height: area.height - 21 };
      this.fillArea(box, dark ? '#16243b2e' : '#ffffff70');
      const text = dark ? t('Zone {zone}: power lost', { zone }) : t('Zone {zone}', { zone });
      // In the outer corners, where fewer arrows pass.
      this.nameArea(box, text, dark ? THEME.danger : THEME.muted, zone === 'A');
    }
    if (flat) return;
    const wanted = placing !== null && spansZones(placing);
    this.fillArea(lane, wanted ? '#1a9c7440' : '#1a9c741c');
    this.nameArea(lane, t('In both zones'), THEME.ok, false, true);
  }

  private fillArea({ x, y, width, height }: Area, color: string): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 12);
    ctx.fillStyle = color;
    ctx.fill();
  }

  private nameArea(
    { x, y, width, height }: Area,
    text: string,
    color: string,
    atTop: boolean,
    atRight = false,
  ): void {
    const { ctx, cell } = this;
    ctx.font = `700 ${Math.max(12, Math.round(cell * 0.2))}px ${FONT_SANS}`;
    ctx.fillStyle = color;
    ctx.textAlign = atRight ? 'right' : 'left';
    ctx.textBaseline = atTop ? 'top' : 'bottom';
    ctx.fillText(text, atRight ? x + width - 12 : x + 12, atTop ? y + 10 : y + height - 10);
  }

  /** A piece of another continent. */
  private drawRegion({ area }: Required<Region>): void {
    const { cell } = this;
    const { x, y } = this.toPixels({ x: area.x - 0.5, y: area.y - 0.5 });
    this.drawShore(
      x + SHORE,
      y + SHORE,
      area.width * cell - SHORE * 2,
      area.height * cell - SHORE * 2,
    );
    this.ctx.fillStyle = THEME.abroad;
    this.ctx.fill();
  }

  /** The outline of a region, near or far. */
  private drawShore(x: number, y: number, width: number, height: number): void {
    const { ctx, cell } = this;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, cell * 0.25);
    ctx.setLineDash([cell * 0.12, cell * 0.09]);
    ctx.lineWidth = Math.max(1.5, cell * 0.03);
    ctx.strokeStyle = THEME.muted;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The distance is written on the shore that faces home, over the wires that leave from it. */
  private drawDistance({ name, ping, area }: Required<Region>): void {
    const { cell } = this;
    const facesDown = area.y + area.height / 2 < BOARD_ROWS / 2;
    const edge = facesDown ? area.y + area.height : area.y;
    const { x, y } = this.toPixels({ x: area.x - 0.5, y: edge - 0.5 });
    // Near home, the neighbours write on both shores, so this one stands under the users.
    const shore = !isFar(ping) ? y + cell * 3.1 : facesDown ? y - SHORE : y + SHORE;
    this.drawPlace(t('{name}, {ping} ms away', { name, ping }), x + cell * 0.3, shore);
  }

  /** Your own region, around both zones. */
  private drawHome(home: Region | undefined): void {
    const left = this.originX + this.cell * (REGION_LEFT + 0.3);
    const text = home ? t('Your region: {name}', { name: home.name }) : t('Your region');
    this.drawPlace(text, left, this.originY + 10);
  }

  /** The name of a region, written over its outline. */
  private drawPlace(text: string, left: number, shore: number): void {
    const { ctx, cell } = this;
    const size = Math.max(11, Math.round(cell * 0.18));
    ctx.font = `700 ${size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.beginPath();
    ctx.roundRect(left - 6, shore - size * 0.75, ctx.measureText(text).width + 12, size * 1.5, 4);
    ctx.fillStyle = THEME.paper;
    ctx.fill();
    ctx.fillStyle = THEME.ink;
    ctx.fillText(text, left, shore + 1);
  }

  private drawRanges(sim: OpsSim, view: BoardView): void {
    const circles: (Point & { radius: number })[] = [];
    if (view.placing === 'monitor' && view.hoverCell) {
      circles.push({ ...view.hoverCell, radius: COMPONENTS.monitor.radius ?? 0 });
    }
    for (const node of sim.nodes) {
      if (node.kind !== 'monitor') continue;
      if (view.placing === 'monitor' || view.selectedNode === node.id || sim.bugs.size > 0) {
        circles.push({ x: node.x, y: node.y, radius: radiusOf(node) });
      }
    }
    for (const circle of circles) {
      const p = this.toPixels(circle);
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, circle.radius * this.cell, 0, Math.PI * 2);
      this.ctx.fillStyle = '#2466d112';
      this.ctx.fill();
      this.ctx.setLineDash([6, 6]);
      this.ctx.strokeStyle = '#2466d166';
      this.ctx.lineWidth = 1.5;
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    }
  }

  // ------------------------------------------------------------------ links

  private drawLinks(sim: OpsSim, view: BoardView): void {
    if (this.tiles) for (const pair of copiesBetween(this.tiles)) this.drawCopying(pair);
    const { traced } = view;
    const path = traced && pathOf(sim.topology, sim.sources, traced);
    const wires = this.arrows.map((arrow): Wire => {
      const { links } = arrow;
      const selected =
        links.some(
          ({ id, from, to }) =>
            view.selectedLinks.includes(id) ||
            view.taping?.links.includes(id) ||
            view.selectedNode === from ||
            view.selectedNode === to,
        ) || [arrow.from, arrow.to].some((end) => isTape(end) && end.id === view.selectedTape);
      const { nodes } = sim.topology;
      const { from, to } = arrow;
      const [first] = links;
      // Wires carry every kind of traffic, so only a traced path has a colour.
      const ocean = isFar(pingBetween(sim.regions, nodes.get(first!.from)!, nodes.get(first!.to)!));
      const points = wireCurve(from, to).map((p) => this.toPixels(p));
      if (!path) return { points, color: THEME.wire, strong: selected, ocean };
      const lit = links.some(({ id }) => path.has(id));
      return { points, color: lit ? trafficColor(traced) : THEME.grid, strong: lit, ocean };
    });
    // What is lit up comes last, all its edges before its lines, so that no wire hides another.
    const [strong, others] = [wires.filter((w) => w.strong), wires.filter((w) => !w.strong)];
    for (const wire of others) this.strokeWire(wire);
    for (const wire of strong) this.strokeEdge(wire);
    for (const wire of strong) this.strokeLine(wire);
    for (const wire of strong) this.drawArrow(wire);
  }

  /** The two halves keep each other up to date. */
  private drawCopying([a, b]: readonly [Tile, Tile]): void {
    const { ctx, cell } = this;
    const [from, to] = [this.toPixels(a), this.toPixels(b)];
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.lineWidth = Math.max(3, cell * 0.09);
    ctx.setLineDash([cell * 0.12, cell * 0.1]);
    ctx.strokeStyle = THEME.cloud;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private strokeWire(wire: Wire): void {
    this.strokeEdge(wire);
    this.strokeLine(wire);
    this.drawArrow(wire);
  }

  private trace(points: Point[]): void {
    const { ctx } = this;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }

  /** A band of paper around the wire, which keeps it apart from those that it crosses. */
  private strokeEdge({ points }: Wire): void {
    const { ctx, cell } = this;
    this.trace(points);
    ctx.lineWidth = Math.max(3, cell * 0.1);
    ctx.strokeStyle = THEME.paper;
    ctx.stroke();
  }

  /** Wires that cross an ocean are dashed: the same length on screen, but a longer trip. */
  private strokeLine({ points, color, strong, ocean }: Wire): void {
    const { ctx, cell } = this;
    this.trace(points);
    // A flat board has many of them.
    const width = strong ? 0.1 : this.tiles ? 0.035 : 0.065;
    ctx.lineWidth = Math.max(this.tiles ? 1 : 2, cell * width);
    ctx.strokeStyle = strong ? color : color + '6e';
    if (ocean) ctx.setLineDash([cell * 0.02, cell * 0.17]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawArrow({ points, color, strong }: Wire): void {
    const { ctx, cell } = this;
    const tip = pointAlong(points, 0.54);
    const tail = pointAlong(points, 0.5);
    const angle = Math.atan2(tip.y - tail.y, tip.x - tail.x);
    const size = cell * (this.tiles ? 0.065 : 0.1);
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.8, size);
    ctx.lineTo(-size * 0.8, -size);
    ctx.closePath();
    ctx.fillStyle = strong ? THEME.paper : color;
    ctx.fill();
    ctx.restore();
  }

  private drawDraggedLink(view: BoardView): void {
    if (!view.dragging) return;
    const { start, to } = view.dragging;
    const points = wireCurve(start, to).map((p) => this.toPixels(p));
    this.strokeWire({ points, color: THEME.ink, strong: true, ocean: false });
  }

  // --------------------------------------------------------------- requests

  private drawRequests(sim: OpsSim, view: BoardView, alpha: number): void {
    // Requests follow the arrow that is drawn, which may stand for many links.
    const wires = new Map<string, Point[]>();
    for (const arrow of this.arrows) {
      const curve = wireCurve(arrow.from, arrow.to);
      for (const { from, to } of arrow.links) {
        const key = `${from}>${to}`;
        const other = wires.get(key);
        // A taped link has two halves, and they come in any order.
        if (!other) wires.set(key, curve);
        else wires.set(key, isTape(arrow.from) ? [...other, ...curve] : [...curve, ...other]);
      }
    }
    for (const request of sim.requests.values()) {
      if (request.phase !== 'travel') continue;
      const { nodes } = sim.topology;
      const [a, b] = [nodes.get(request.from), nodes.get(request.to)];
      if (!a || !b) continue;
      const machines =
        this.tiles && [a, b].map(({ id }) => handlerOf(this.tiles!, id, request.id)!);
      const wire =
        (machines && wireCurve(machines[0]!, machines[1]!)) ??
        wires.get(`${a.id}>${b.id}`) ??
        wires.get(`${b.id}>${a.id}`)?.toReversed() ??
        wireCurve(a, b);
      const progress = Math.min(1, (request.progress + alpha * 0.9) / request.length);
      const p = pointAlong(wire, progress);
      this.ctx.globalAlpha = view.traced && view.traced !== request.kind ? 0.15 : 1;
      this.drawRequest(request, p);
    }
    this.ctx.globalAlpha = 1;
  }

  private drawRequest(request: Request, at: Point): void {
    const { ctx } = this;
    const p = this.toPixels(at);
    const size = this.cell * REQUEST_SIZE;
    ctx.beginPath();
    traceShape(ctx, request.kind, p.x, p.y, size);
    if (request.returning) {
      ctx.fillStyle = THEME.panel;
      ctx.fill();
      ctx.strokeStyle = trafficColor(request.kind);
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = trafficColor(request.kind);
      ctx.fill();
      ctx.strokeStyle = THEME.panel;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ nodes

  /** `tile`: the machine that is drawn, when it is not the whole part. */
  private drawNode(sim: OpsSim, node: OpsNode, view: BoardView, tile?: Tile): void {
    const { ctx, cell } = this;
    const center = this.toPixels(node);
    const size = cell * NODE_SIZE;
    const down = node.downTicks > 0;
    const { dragging } = view;
    const dimmed = dragging !== null && dragging.from !== node.id && !dragging.valid.has(node.id);

    ctx.save();
    if (dimmed) ctx.globalAlpha = 0.3;
    if (!REDUCED_MOTION && node.strain > 50 && !down) {
      center.x += Math.sin(performance.now() / 22) * (node.strain / 100) * 2.5;
    }
    const x = center.x - size / 2;
    const y = center.y - size / 2;

    if (view.selectedNode === node.id || dragging?.valid.has(node.id)) {
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 6, size + 12, size + 12, cell * CORNER + 6);
      ctx.fillStyle = dragging ? '#1a9c7440' : '#f5b70080';
      ctx.fill();
    }

    this.drawStack(node, x, y, size);
    const whole = tile?.node ?? node;
    const duty = tile?.half ? dutyOf(tile.half) : sim.topology.duty(whole);
    this.drawBody(node, duty, x, y, size);

    if (node.kind === 'internet') {
      if (sim.sources.length > 1) this.drawUsers(sim, node, center, size);
    } else this.drawFace(node, duty, center, size, hasCloud(sim, whole, tile));
    if (!tile && showsConnector(sim, node, view)) this.drawConnector(center.x + size / 2, center.y);
    this.drawBugs(sim, node, center, size);
    ctx.restore();
  }

  /** All that is written on a part and around it. */
  private drawFace(
    node: OpsNode,
    duty: Duty | 'standby' | null,
    center: Point,
    size: number,
    rented: boolean,
  ): void {
    const { x, y } = { x: center.x - size / 2, y: center.y - size / 2 };
    this.drawLoad(node, x, y, size);
    this.drawBadges(node, x, y, size);
    if (rented) this.drawCloud(x, y, size);
    this.drawLabel(node.name, node, center, size);
    if (duty) this.drawDuty(duty, node.downTicks > 0, center, size);
  }

  /** The tile and its icon. */
  private drawBody(
    node: OpsNode,
    duty: Duty | 'standby' | null,
    x: number,
    y: number,
    size: number,
  ): void {
    const { ctx, cell } = this;
    const down = node.downTicks > 0;
    const isInternet = node.kind === 'internet';
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, cell * CORNER);
    ctx.fillStyle = isInternet ? THEME.ink : down ? '#c9d3db' : THEME.panel;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, cell * 0.035);
    ctx.strokeStyle = down ? THEME.danger : THEME.ink;
    ctx.stroke();
    if (duty === 'promoted') this.drawPromotion(x, y, size);
    ctx.strokeStyle = isInternet ? THEME.panel : down ? THEME.muted : componentColor(node.kind);
    // A promoted copy is the database now, so it looks like one.
    const look = duty === 'promoted' ? 'db' : node.kind;
    drawIcon(ctx, look, x + size / 2, y + size / 2, size * 0.56);
  }

  /** Your cloud provider looks after this part. */
  private drawCloud(x: number, y: number, size: number): void {
    const { ctx, cell } = this;
    const width = Math.max(12, cell * 0.3);
    ctx.save();
    ctx.translate(x + size * 0.12 - width / 2, y - width / 2);
    ctx.scale(width / 24, width / 24);
    ctx.lineWidth = 3;
    ctx.strokeStyle = THEME.panel;
    ctx.stroke(CLOUD_PATH);
    ctx.fillStyle = THEME.cloud;
    ctx.fill(CLOUD_PATH);
    ctx.restore();
  }

  private drawConnector(x: number, y: number): void {
    const { ctx, cell } = this;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(5, cell * CONNECTOR_SIZE), 0, Math.PI * 2);
    ctx.fillStyle = THEME.accent;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, cell * 0.03);
    ctx.strokeStyle = THEME.ink;
    ctx.stroke();
  }

  /** Extra cards behind an autoscaling group, one per running instance. */
  private drawStack(node: OpsNode, x: number, y: number, size: number): void {
    const { ctx, cell } = this;
    for (let i = Math.min(3, node.instances - 1); i > 0; i--) {
      ctx.beginPath();
      ctx.roundRect(x + i * 4, y - i * 4, size, size, cell * CORNER);
      ctx.fillStyle = THEME.panel;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = THEME.ink;
      ctx.stroke();
    }
  }

  /** The outline fills clockwise with load: green, amber, then red. */
  private drawLoad(node: OpsNode, x: number, y: number, size: number): void {
    if (node.downTicks > 0) return;
    const load = COMPONENTS[node.kind].role === 'queue' ? queueFill(node) : node.load;
    if (load < 0.03 || slotsOf(node) === 0) return;
    const { ctx, cell } = this;
    const radius = cell * CORNER;
    const perimeter = 4 * (size - 2 * radius) + 2 * Math.PI * radius;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, radius);
    ctx.setLineDash([perimeter * Math.min(1, load), perimeter]);
    ctx.lineWidth = Math.max(3, cell * 0.075);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = healthColor(load);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawBadges(node: OpsNode, x: number, y: number, size: number): void {
    const { ctx, cell } = this;
    if (node.level > 1) {
      for (let i = 0; i < node.level; i++) {
        ctx.beginPath();
        ctx.arc(x + size * (0.5 + (i - (node.level - 1) / 2) * 0.17), y + size, cell * 0.045, 0, 7);
        ctx.fillStyle = THEME.accent;
        ctx.fill();
        ctx.strokeStyle = THEME.ink;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    let badge = '';
    if (node.downTicks > 0) badge = `${Math.ceil(node.downTicks / 20)}s`;
    else if (COMPONENTS[node.kind].instances) badge = `×${node.instances}`;
    else if (node.jobs.length > 0) badge = String(node.jobs.length);
    else if (node.waiting.length > 0) badge = `+${node.waiting.length}`;
    if (node.safe) this.drawSafe(x, y);
    if (!badge) return;
    ctx.font = `700 ${Math.round(cell * 0.18)}px ${FONT_MONO}`;
    const width = ctx.measureText(badge).width + cell * 0.14;
    const height = cell * 0.25;
    const left = x + size - width * 0.6;
    ctx.beginPath();
    ctx.roundRect(left, y - height * 0.5, width, height, height / 2);
    ctx.fillStyle = node.downTicks > 0 ? THEME.danger : THEME.ink;
    ctx.fill();
    ctx.fillStyle = THEME.panel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, left + width / 2, y + 1);
  }

  /** A padlock on databases that wait for a copy before they confirm a write. */
  private drawSafe(x: number, y: number): void {
    const { ctx, cell } = this;
    const radius = cell * 0.13;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fillStyle = THEME.ink;
    ctx.fill();
    const w = radius * 0.95;
    ctx.fillStyle = THEME.panel;
    ctx.fillRect(x - w / 2, y - radius * 0.1, w, radius * 0.65);
    ctx.beginPath();
    ctx.arc(x, y - radius * 0.1, radius * 0.3, Math.PI, 0);
    ctx.strokeStyle = THEME.panel;
    ctx.lineWidth = Math.max(1, radius * 0.18);
    ctx.stroke();
  }

  private drawLabel(name: string, node: OpsNode, center: Point, size: number): void {
    const { ctx, cell } = this;
    if (cell < 38) return;
    ctx.font = `600 ${Math.round(cell * 0.165)}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const y = center.y + size / 2 + cell * 0.09;
    ctx.lineWidth = 4;
    ctx.strokeStyle = THEME.paper;
    ctx.strokeText(name, center.x, y);
    ctx.fillStyle = healthOf(node) === 'down' ? THEME.danger : THEME.muted;
    ctx.fillText(name, center.x, y);
  }

  /** Says which database takes the writes: that changes when one dies. */
  private drawDuty(duty: Duty | 'standby', down: boolean, center: Point, size: number): void {
    const { ctx, cell } = this;
    if (cell < 38) return;
    const text = down ? t('down') : DUTY_TEXT[duty];
    const promoted = duty === 'promoted' && !down;
    ctx.font = `700 ${Math.round(cell * 0.165)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y = center.y + size / 2 + cell * 0.37;
    const width = ctx.measureText(text).width + cell * 0.16;
    const height = cell * 0.23;
    ctx.beginPath();
    ctx.roundRect(center.x - width / 2, y - height / 2, width, height, height / 2);
    ctx.fillStyle = promoted ? THEME.accent : THEME.paper;
    ctx.fill();
    ctx.fillStyle = down
      ? THEME.danger
      : duty === 'copy' || duty === 'standby'
        ? THEME.muted
        : THEME.ink;
    ctx.fillText(text, center.x, y + 1);
  }

  private drawPromotion(x: number, y: number, size: number): void {
    const { ctx, cell } = this;
    const beat = REDUCED_MOTION ? 0.5 : (Math.sin(performance.now() / 220) + 1) / 2;
    const gap = cell * (0.07 + 0.05 * beat);
    ctx.beginPath();
    ctx.roundRect(x - gap, y - gap, size + gap * 2, size + gap * 2, cell * CORNER + gap);
    ctx.lineWidth = Math.max(3, cell * 0.06);
    ctx.strokeStyle = THEME.accent;
    ctx.stroke();
  }

  /** Who comes in here, and whether they are happy with the wait. */
  private drawUsers(sim: OpsSim, node: OpsNode, center: Point, size: number): void {
    const { ctx, cell } = this;
    const share = sim.regions[sim.sources.indexOf(node)]?.share ?? 0;
    const late = node.slow > COMPLAINS;
    const label = late
      ? t('{share} too slow', { share: percentage(node.slow) })
      : `${node.name} ${percentage(share)}`;
    ctx.font = `700 ${Math.max(11, Math.round(cell * 0.18))}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const y = center.y + size / 2 + cell * 0.08;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = THEME.paper;
    ctx.strokeText(label, center.x, y);
    ctx.fillStyle = late ? THEME.danger : THEME.ink;
    ctx.fillText(label, center.x, y);
    if (!late) return;
    ctx.beginPath();
    ctx.roundRect(center.x - size / 2, center.y - size / 2, size, size, cell * CORNER);
    ctx.lineWidth = Math.max(3, cell * 0.06);
    ctx.strokeStyle = THEME.danger;
    ctx.stroke();
  }

  private drawBugs(sim: OpsSim, node: OpsNode, center: Point, size: number): void {
    const { ctx } = this;
    let i = 0;
    for (const bug of sim.bugs.values()) {
      if (bug.nodeId !== node.id) continue;
      const wiggle = REDUCED_MOTION ? 0 : performance.now() / 300 + bug.id;
      const x = center.x - size * 0.32 + i * size * 0.36 + Math.sin(wiggle) * size * 0.08;
      const y = center.y - size * 0.34 + Math.cos(wiggle * 1.3) * size * 0.06;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = THEME.danger;
      ctx.fill();
      ctx.strokeStyle = THEME.panel;
      drawIcon(ctx, 'bug', x, y, size * 0.32);
      for (let hp = 0; hp < bug.hp; hp++) {
        ctx.beginPath();
        ctx.arc(x + (hp - (bug.hp - 1) / 2) * size * 0.12, y - size * 0.31, size * 0.045, 0, 7);
        ctx.fillStyle = THEME.danger;
        ctx.fill();
      }
      i++;
    }
  }

  // ------------------------------------------------------------------- tape

  /** A strip across the arrows to hold it by, and a dot to pull more of them from. */
  private drawTape(tape: Tape, view: BoardView): void {
    const { x, y } = this.toPixels(tape);
    const { width, height } = TAPE_STRIP;
    const selected = view.selectedTape === tape.id;
    this.drawStrip(x, y, height * this.cell, width * this.cell, Math.PI / 2 - 0.06, selected);
    if (view.placing) return;
    const dot = this.toPixels(tapeConnectorOf(tape));
    this.drawConnector(dot.x, dot.y);
  }

  private drawTapeInHand({ from, to }: NonNullable<BoardView['taping']>): void {
    const [a, b] = [this.toPixels(from), this.toPixels(to)];
    const width = TAPE_STRIP.width * this.cell;
    const length = Math.max(width, Math.hypot(b.x - a.x, b.y - a.y));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    this.ctx.globalAlpha = 0.85;
    this.drawStrip((a.x + b.x) / 2, (a.y + b.y) / 2, length, width, angle, false);
    this.ctx.globalAlpha = 1;
  }

  /** With torn ends. */
  private drawStrip(
    x: number,
    y: number,
    length: number,
    width: number,
    angle: number,
    selected: boolean,
  ): void {
    const { ctx, cell } = this;
    const teeth = 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#f7cf5a';
    ctx.strokeStyle = selected ? THEME.ink : '#c99a10';
    ctx.lineWidth = selected ? 2.5 : 1;
    ctx.beginPath();
    for (let i = 0; i <= teeth; i++) {
      ctx.lineTo(-length / 2 + (i % 2) * cell * 0.05, width * (i / teeth - 0.5));
    }
    for (let i = teeth; i >= 0; i--) {
      ctx.lineTo(length / 2 - (i % 2) * cell * 0.05, width * (i / teeth - 0.5));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawCursor(at: Point): void {
    const { ctx, cell } = this;
    const { x, y } = this.toPixels(at);
    const size = cell * 0.96;
    ctx.beginPath();
    ctx.roundRect(x - size / 2, y - size / 2, size, size, cell * CORNER);
    ctx.lineWidth = 6;
    ctx.strokeStyle = THEME.accent;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = THEME.ink;
    ctx.stroke();
  }

  private drawGhost(view: BoardView): void {
    if (!view.placing || !view.hoverCell) return;
    const { ctx, cell } = this;
    const p = this.toPixels(view.hoverCell);
    const size = cell * NODE_SIZE;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.roundRect(p.x - size / 2, p.y - size / 2, size, size, cell * CORNER);
    ctx.fillStyle = THEME.panel;
    ctx.fill();
    const color = view.placementOk ? THEME.ok : THEME.danger;
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    drawIcon(ctx, view.placing, p.x, p.y, size * 0.56);
    ctx.restore();
  }

  // ---------------------------------------------------------------- effects

  private drawEffects(): void {
    const { ctx, cell } = this;
    const now = performance.now();
    this.effects = this.effects.filter((e) => now - e.born < e.life);
    const labelsAt = new Map<string, number>();
    for (const effect of this.effects) {
      const t = (now - effect.born) / effect.life;
      const p = this.toPixels(effect);
      ctx.save();
      ctx.globalAlpha = 1 - t * t;
      ctx.strokeStyle = effect.color;
      if (effect.kind === 'ring') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, cell * (0.45 + t * 0.5), 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (effect.kind === 'cross') {
        const s = cell * 0.09;
        const y = p.y - cell * (0.45 + t * 0.35);
        ctx.beginPath();
        ctx.moveTo(p.x - s, y - s);
        ctx.lineTo(p.x + s, y + s);
        ctx.moveTo(p.x + s, y - s);
        ctx.lineTo(p.x - s, y + s);
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        const key = `${effect.x},${effect.y}`;
        const row = labelsAt.get(key) ?? 0;
        labelsAt.set(key, row + 1);
        ctx.font = `700 ${Math.round(cell * 0.2)}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const y = p.y - cell * (0.55 + t * 0.4 + row * 0.22);
        ctx.lineWidth = 4;
        ctx.strokeStyle = THEME.panel;
        ctx.strokeText(effect.text ?? '', p.x, y);
        ctx.fillStyle = effect.color;
        ctx.fillText(effect.text ?? '', p.x, y);
      }
      ctx.restore();
    }
  }
}

/** Has it been long enough since the last time? Then this is the last time. */
function isDue(last: Map<NodeId, number>, id: NodeId, now: number, gap: number): boolean {
  if (now - (last.get(id) ?? 0) < gap) return false;
  last.set(id, now);
  return true;
}

/** Machines that stand together share the cloud of their group. */
const hasCloud = (sim: OpsSim, whole: OpsNode, tile?: Tile): boolean =>
  isRented(sim, whole) && !tile?.grouped;

const dutyOf = (half: 'active' | 'standby') => (half === 'active' ? 'primary' : 'standby');

/** One machine of a part, to be drawn like a part. */
const asNode = ({ node, look, name, x, y, count, downTicks }: Tile): OpsNode => ({
  ...node,
  kind: look,
  name,
  x,
  y,
  instances: count,
  downTicks,
});

function queueFill(node: OpsNode): number {
  return node.jobs.length / (COMPONENTS[node.kind].capacity?.[node.level - 1] ?? 1);
}

function middleOf(points: readonly Point[]): Point {
  const mean = (pick: (p: Point) => number) =>
    points.reduce((sum, p) => sum + pick(p), 0) / Math.max(1, points.length);
  return { x: mean((p) => p.x), y: mean((p) => p.y) };
}
