import { t } from '../../core/shared/i18n';
import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { EXPERT_ACT, INTERVIEWS, interviewsOf } from '../../core/interview';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import { caseCard } from './case-card';

/** Every case at once, for those who came to practise rather than to learn. */
@customElement('interview-list')
export class InterviewList extends LightElement {
  protected override render(): TemplateResult {
    const acts = Array.from({ length: EXPERT_ACT }, (_, i) => i + 1);
    const groups = acts.map(interviewsOf).filter((cases) => cases.length > 0);
    const labels = [
      t('Start here'),
      t('Work in the background'),
      t('Protect the service'),
      t('Products'),
      t('At scale'),
      t('Expert'),
    ];
    return html`<main class="page">
      <header class="page__head">
        <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
        <h1>${t('Interview')}</h1>
      </header>
      <p class="iv-lead">
        ${t('{cases} classic questions, with the same steps as the real thing. Several designs can pass: what counts is that yours fits the requirements, and that it holds.', { cases: INTERVIEWS.length })}
      </p>
      ${groups.map(
        (cases, i) =>
          html`<section class="iv-group">
            <h2>${labels[i]}</h2>
            <ul class="iv-list">
              ${cases.map((interview) => html`<li>${caseCard(interview)}</li>`)}
            </ul>
          </section>`,
      )}
      <p class="quiet">
        ${t('New to this? The campaign teaches each part first, and brings up these cases when you are ready for them.')}
        <a href="#/campaign">${t('Open the campaign')}</a>
      </p>
    </main>`;
  }
}
