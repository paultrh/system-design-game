import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { Scenario } from '../../core/ops/level';
import { OpsSim } from '../../core/ops/sim';
import { TICKS_PER_SECOND } from '../../core/ops/types';
import type { TrafficKind } from '../../core/ops/types';
import { BoardRenderer } from '../ops/board-renderer';
import { LightElement } from './light-element';
import { REDUCED_MOTION } from './device';

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Starts with requests already on their way. */
const WARM_UP_TICKS = 200;

const NOTHING_SELECTED = {
  hoverCell: null,
  selectedNode: null,
  selectedLinks: [],
  selectedTape: null,
  taping: null,
  placing: null,
  placementOk: false,
  dragging: null,
  hoverNode: null,
  cursor: null,
  forecast: null,
  flat: false,
};

/** A board that runs by itself, to look at. It repeats the first wave for ever. */
@customElement('live-board')
export class LiveBoard extends LightElement {
  @property({ attribute: false }) level!: Scenario;
  /** Shows the path of this traffic only. */
  @property({ attribute: false }) traced: TrafficKind | null = null;

  /** Under the hood. */
  @property({ type: Boolean }) flat = false;

  private frame = 0;
  private observer: ResizeObserver | null = null;

  protected override firstUpdated(): void {
    const canvas = this.querySelector('canvas')!;
    const renderer = new BoardRenderer(canvas);
    renderer.resize();
    this.observer = new ResizeObserver(() => renderer.resize());
    this.observer.observe(canvas);
    const [day] = this.level.waves;
    const sim = new OpsSim({
      ...this.level,
      errorBudget: 1e9,
      waves: [{ ...day!, duration: 1e6 }],
    });
    sim.startWave();
    for (let i = 0; i < WARM_UP_TICKS; i++) sim.step();
    let last = performance.now();
    let pending = 0;
    const loop = (now: number) => {
      if (!REDUCED_MOTION) pending += Math.min(100, now - last);
      last = now;
      for (; pending >= TICK_MS; pending -= TICK_MS) sim.step();
      renderer.addEvents(sim, sim.drainEvents());
      renderer.draw(
        sim,
        { ...NOTHING_SELECTED, traced: this.traced, flat: this.flat },
        pending / TICK_MS,
      );
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
  }

  protected override render(): TemplateResult {
    return html`<canvas></canvas>`;
  }
}
