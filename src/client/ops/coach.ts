import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { CurrentHint } from '../../core/ops/hints';
import { icon } from '../ui/icons';

/** The place on the screen where the next press goes. */
export interface Spot {
  left: number;
  top: number;
  width: number;
  height: number;
  text: string;
}

const MARGIN = 6;
/** Room that the words need above the spot. Without it, they go below, under the hand. */
const WORDS_HEIGHT = 170;
/** On a phone on its side there is room neither above nor below, so they go next to it. */
const LOW_SCREEN = 520;
const WORDS_WIDTH = 300;

/** A spot around a box, unless something covers it, or it is scrolled out of sight. */
export function spotOn(
  { left, top, width, height }: DOMRectReadOnly,
  target: Element,
  text: string,
): Spot | null {
  const inFront = document.elementFromPoint(left + width / 2, top + height / 2);
  if (!inFront || !target.contains(inFront)) return null;
  return {
    left: left - MARGIN,
    top: top - MARGIN,
    width: width + 2 * MARGIN,
    height: height + 2 * MARGIN,
    text,
  };
}

/** Darkens all but one spot, and shows a hand that presses there. It never catches a press itself. */
export function coachMark(
  { left, top, width, height, text }: Spot,
  { index, total }: CurrentHint,
): TemplateResult {
  const px = (value: number) => `${Math.round(value)}px`;
  const place = {
    '--left': px(left),
    '--top': px(top),
    '--width': px(width),
    '--height': px(height),
  };
  const isLow = window.innerHeight <= LOW_SCREEN;
  const hasRoom = left + width + WORDS_WIDTH + 80 < window.innerWidth;
  const side = isLow
    ? `coach__words--${hasRoom ? 'after' : 'before'}`
    : top < WORDS_HEIGHT
      ? 'coach__words--below'
      : '';
  return html`<div class="coach" data-testid="coach" style=${styleMap(place)}>
    <div class="coach__spot"></div>
    <div class="coach__hand">${icon('hand', 44)}</div>
    <p class="coach__words ${side}" role="status" data-testid="hint">
      <b class="mono">${index + 1}/${total}</b> ${text}
    </p>
  </div>`;
}
