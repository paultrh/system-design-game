import { t } from '../../core/shared/i18n';
import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { EXPERT_ACT, MAX_TOTAL } from '../../core/interview';
import { isPassed } from '../interview/case-card';
import { icon } from '../ui/icons';
import type { Save } from '../ui/storage';
import type { Act } from './atlas';

/** The interview cases that an act prepares for. */
export const casesPanel = ({ act, cases }: Act, { interviews }: Save): TemplateResult => html`
  <header><h2>${t('Interview cases')}</h2></header>
  <p class="quiet">
    ${
      act === EXPERT_ACT
        ? t('They use everything you have learnt. About 15 minutes each.')
        : t(
            'Best taken after the levels of this act. They only ask about what you have covered so far. About 15 minutes each.',
          )
    }
  </p>
  <ul class="case-links">
    ${cases.map(({ id, title, company }) => {
      const best = interviews[id];
      return html`<li>
        <a href="#/interview/${id}/campaign" class=${isPassed(best) ? 'is-done' : ''}>
          ${icon(isPassed(best) ? 'check' : 'play', 16)}
          <span>
            <strong>${title}</strong>
            <small
              >${best === undefined ? company : t('Best score {best} of {max}', { best, max: MAX_TOTAL })}</small
            >
          </span>
        </a>
      </li>`;
    })}
  </ul>
`;
