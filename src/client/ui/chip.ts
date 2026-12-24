import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import type { ComponentKind } from '../../core/ops/types';
import { icon } from './icons';

/** A component's icon in a tile, in the colour of the traffic it helps with. */
export const chip = (kind: ComponentKind, size: number): TemplateResult =>
  html`<span class="chip flow--${COMPONENTS[kind].helps ?? 'any'}">${icon(kind, size)}</span>`;
