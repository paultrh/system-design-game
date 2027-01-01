import { t } from '../core/shared/i18n';
import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { interviewById } from '../core/interview';
import { onTheRoad } from '../core/interview/campaign';
import { levelById } from '../core/ops/levels';
import './campaign-screen';
import './codex-screen';
import './home-screen';
import './interview/interview-list';
import './interview/interview-screen';
import './ops/ops-screen';
import { LightElement } from './ui/light-element';

/** Routes on the URL hash, so the game can be hosted as static files. */
@customElement('nines-app')
export class NinesApp extends LightElement {
  @state() private route = location.hash;
  /** A file of the game could not be fetched. */
  @state() private isMissing = false;

  private readonly onHashChange = (): void => {
    // While the game loads, this event can come after the screen that it announces.
    if (this.route === location.hash) return;
    this.route = location.hash;
    this.isMissing = false;
    window.scrollTo(0, 0);
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.onHashChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
  }

  /** Screens that come after the first page. */
  private load(screen: () => Promise<unknown>): void {
    screen().catch(() => (this.isMissing = true));
  }

  protected override render(): TemplateResult {
    if (this.isMissing) return this.renderMissing();
    return this.renderScreen();
  }

  private renderMissing(): TemplateResult {
    return html`<main class="page">
      <h1>${t('This page did not load')}</h1>
      <p>${t('Check your connection, then try again. Your progress is safe.')}</p>
      <p>
        <button class="btn btn--go" @click=${() => location.reload()}>${t('Try again')}</button>
      </p>
    </main>`;
  }

  private renderScreen(): TemplateResult {
    const [, screen, argument, mode] = this.route.split('/');
    switch (screen) {
      case 'campaign':
        return html`<campaign-screen></campaign-screen>`;
      case 'builder':
      case 'import':
      case 'stage':
        this.load(() => import('./builder/builder-screen'));
        return html`<builder-screen
          .stageId=${screen === 'import' ? '' : (argument ?? '')}
          .shared=${screen === 'import' ? (argument ?? '') : ''}
          ?playing=${screen === 'stage'}
        ></builder-screen>`;
      case 'library':
        this.load(() => import('./library/library-screen'));
        return html`<library-screen
          .systemId=${argument ?? ''}
          .mode=${mode ?? ''}
        ></library-screen>`;
      case 'rapid':
        this.load(() => import('./drill/drill-screen'));
        return html`<drill-screen></drill-screen>`;
      case 'codex':
        return html`<codex-screen></codex-screen>`;
      case 'interview':
        return this.renderInterview(argument, mode);
      case 'level': {
        const level = levelById(argument ?? '');
        if (level) {
          return html`${keyed(level.id, html`<ops-screen .level=${level}></ops-screen>`)}`;
        }
        break;
      }
    }
    return html`<home-screen></home-screen>`;
  }

  private renderInterview(id = '', mode = ''): TemplateResult {
    const interview = interviewById(id);
    if (!interview) return html`<interview-list></interview-list>`;
    const asked = mode === 'campaign' ? onTheRoad(interview) : interview;
    return html`${keyed(
      id + mode,
      html`<interview-screen .interview=${asked}></interview-screen>`,
    )}`;
  }
}
