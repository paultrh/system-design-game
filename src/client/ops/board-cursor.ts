import { listOf, percentage, t } from '../../core/shared/i18n';
import { COMPONENTS } from '../../core/ops/components';
import type { OpsSim } from '../../core/ops/sim';
import { isTape } from '../../core/ops/tape';
import type { Tape } from '../../core/ops/tape';
import { BOARD_COLS, BOARD_ROWS } from '../../core/ops/types';
import type { OpsNode, Point } from '../../core/ops/types';
import type { BoardInput } from './board-input';

const STEPS: Record<string, readonly [dx: number, dy: number]> = {
  arrowleft: [-1, 0],
  arrowright: [1, 0],
  arrowup: [0, -1],
  arrowdown: [0, 1],
};

interface Host {
  sim(): OpsSim;
  canvas(): HTMLCanvasElement | null;
}

/** Plays the board without a mouse: the arrow keys choose a square, and Enter acts on it. */
export class BoardCursor {
  /** For those who listen: what is on the chosen square. */
  spoken = '';
  private at: Point | null = null;
  private connecting: OpsNode | Tape | null = null;

  constructor(
    private readonly host: Host,
    private readonly input: BoardInput,
  ) {}

  get isConnecting(): boolean {
    return this.connecting !== null;
  }

  /** Returns whether the key meant something here. */
  press(key: string, shift: boolean): boolean {
    const step = STEPS[key];
    if (step) this.move(...step);
    else if (key === 'enter') this.act(shift);
    else if (key === 'c') this.connect();
    else return false;
    return true;
  }

  show(): void {
    this.move(0, 0);
  }

  /** Remembers the square, for when the keyboard comes back. */
  hide(): void {
    this.input.view.cursor = null;
    this.stopConnecting();
  }

  /** For another level, or the same one from the start. */
  reset(): void {
    this.hide();
    this.at = null;
    this.spoken = '';
  }

  stopConnecting(): void {
    if (this.connecting) this.input.view.dragging = null;
    this.connecting = null;
  }

  private get start(): Point {
    const sim = this.host.sim();
    return sim.topology.nodes.get(this.input.view.selectedNode ?? -1) ?? sim.internet;
  }

  private move(dx: number, dy: number): void {
    const { x, y } = this.at ?? this.start;
    this.at = { x: clamp(x + dx, BOARD_COLS), y: clamp(y + dy, BOARD_ROWS) };
    this.input.view.cursor = this.at;
    this.input.pointAt(this.at);
    if (this.connecting) this.input.pull(this.connecting, this.at);
    this.scrollTo(this.at);
    this.speak();
  }

  private act(shift: boolean): void {
    if (!this.at || !this.input.view.cursor) this.show();
    const at = this.at!;
    const from = this.connecting;
    if (from) {
      this.stopConnecting();
      const to = this.thingAt(at);
      if (to) this.input.connectOrCut(from, to);
    } else this.input.clickAt(at, this.thingAt(at), shift);
    this.speak();
  }

  /** From the part on this square, or from the selected one. */
  private connect(): void {
    const { nodes } = this.host.sim().topology;
    const here = this.at && this.input.view.cursor ? this.thingAt(this.at) : undefined;
    const from = here ?? nodes.get(this.input.view.selectedNode ?? -1);
    this.input.view.placing = null;
    this.stopConnecting();
    if (!from) return;
    this.at ??= { x: from.x, y: from.y };
    this.connecting = from;
    this.move(0, 0);
  }

  private thingAt({ x, y }: Point): OpsNode | Tape | undefined {
    const sim = this.host.sim();
    const onSquare = (tape: Tape) => Math.round(tape.x) === x && Math.round(tape.y) === y;
    return sim.nodeAt(x, y) ?? [...sim.tapes.values()].find(onSquare);
  }

  /** Phones show a part of the board only. */
  private scrollTo({ x }: Point): void {
    const scroller = this.host.canvas()?.parentElement;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    scroller.scrollLeft =
      ((x + 0.5) / BOARD_COLS) * scroller.scrollWidth - scroller.clientWidth / 2;
  }

  private speak(): void {
    const { x, y } = this.at!;
    const place = t('Column {x}, row {y}', { x: x + 1, y: y + 1 });
    this.spoken = `${describe(this.host.sim(), this.thingAt(this.at!))} ${place}.`;
  }
}

function describe(sim: OpsSim, thing: OpsNode | Tape | undefined): string {
  if (!thing) return t('Empty square.');
  if (isTape(thing)) return `${t('Tape')}.`;
  const { kind, name, downTicks, load } = thing;
  const targets = sim.topology.targets(thing.id).map((target) => target.name);
  const says = [kind === 'internet' ? `${name}.` : `${name}, ${COMPONENTS[kind].label}.`];
  if (downTicks > 0) says.push(t('It is down.'));
  else if (sim.phase === 'wave' && kind !== 'internet')
    says.push(t('Load {load}.', { load: percentage(Math.min(1, load)) }));
  if (targets.length > 0) says.push(t('Sends to {names}.', { names: listOf(targets, 'and') }));
  return says.join(' ');
}

const clamp = (value: number, size: number) => Math.min(size - 1, Math.max(0, value));
