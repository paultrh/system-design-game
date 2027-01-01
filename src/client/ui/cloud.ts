import { t } from '../../core/shared/i18n';
import { html, svg } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';

/** Your cloud provider runs this. The shape carries the meaning, for those who do not tell the colours apart. */
export const CLOUD =
  'M7 19a5 5 0 0 1-.5-10A6.500 6.500 0 0 1 19 9.500a4.800 4.800 0 0 1-.500 9.500z';

export const cloudShape = (): SVGTemplateResult => svg`<path class="cloud" d=${CLOUD} />`;

/** It can be rented one day, but not yet: the cloud is still empty. */
export const lockedCloud = (): TemplateResult =>
  html`<svg
    class="cloud-mark is-locked"
    viewBox="0 3 24 18"
    role="img"
    aria-label=${t('Your own machine')}
  >
    ${cloudShape()}
  </svg>`;

export const cloudMark = (): TemplateResult =>
  html`<svg
    class="cloud-mark"
    viewBox="0 3 24 18"
    role="img"
    aria-label=${t('Run by your provider')}
  >
    ${cloudShape()}
  </svg>`;
