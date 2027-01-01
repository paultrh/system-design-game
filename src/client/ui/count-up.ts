import type { PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { REDUCED_MOTION } from './device';
import { money } from './format';
import { LightElement } from './light-element';

const DELAY_MS = 900;
const DURATION_MS = 1100;

/** An amount of money that climbs to its new value, once. */
@customElement('count-up')
export class CountUp extends LightElement {
  @property({ type: Number }) from = 0;
  @property({ type: Number }) to = 0;
  @state() private shown = 0;
  private frame = 0;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    cancelAnimationFrame(this.frame);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('from') && !changed.has('to')) return;
    cancelAnimationFrame(this.frame);
    this.shown = REDUCED_MOTION ? this.to : this.from;
    const start = performance.now() + DELAY_MS;
    const climb = (now: number): void => {
      const done = Math.min(1, Math.max(0, (now - start) / DURATION_MS));
      // Fast at first, then it settles.
      this.shown = this.from + (this.to - this.from) * (1 - (1 - done) ** 3);
      if (done < 1) this.frame = requestAnimationFrame(climb);
    };
    if (!REDUCED_MOTION) this.frame = requestAnimationFrame(climb);
  }

  protected override render(): string {
    return money(this.shown);
  }
}
