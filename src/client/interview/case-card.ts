import { t } from '../../core/shared/i18n';
import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { MAX_TOTAL } from '../../core/interview';
import type { Interview } from '../../core/interview/types';
import { icon } from '../ui/icons';
import { loadSave } from '../ui/storage';

const PASS = 0.6;

export function isPassed(best: number | undefined): boolean {
  return best !== undefined && best >= MAX_TOTAL * PASS;
}

/** A case on the campaign page and in the list of interviews. */
export function caseCard(interview: Interview): TemplateResult {
  const best = loadSave().interviews[interview.id];
  const passed = isPassed(best);
  return html`<a class="case ${passed ? 'is-done' : ''}" href="#/interview/${interview.id}">
    <strong>${interview.title}</strong>
    <span class="quiet">${interview.company}</span>
    <span class="tags">${interview.concepts.map((concept) => html`<span>${concept}</span>`)}</span>
    <span class="case__score">
      ${icon(passed ? 'check' : 'users', 16)}
      ${best === undefined ? t('Interview, about 15 minutes') : t('Best score {best} of {max}', { best, max: MAX_TOTAL })}
    </span>
  </a>`;
}
