import { LANGUAGES, currentLanguage, decimal, t } from '../core/shared/i18n';
import type { Language } from '../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { INTERVIEWS } from '../core/interview';
import { LEVELS } from '../core/ops/levels';
import { LIBRARY } from '../core/ops/library';
import { DEMO_LEVEL } from './demo-level';
import { icon } from './ui/icons';
import { canInstall, install } from './ui/install';
import { chooseLanguage } from './ui/language';
import { LightElement } from './ui/light-element';
import './ui/live-board';
import { dayName, loadSave } from './ui/storage';

/**
 * Where to find the code of this copy, and its licence.
 * Set VITE_SOURCE_URL at build time to show the link.
 */
const SOURCE_URL = import.meta.env.VITE_SOURCE_URL as string | undefined;

const SYSTEMS = LIBRARY.flatMap(({ systems }) => systems).length;

@customElement('home-screen')
export class HomeScreen extends LightElement {
  private readonly onInstallOffer = (): void => this.requestUpdate();

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('beforeinstallprompt', this.onInstallOffer);
    window.addEventListener('appinstalled', this.onInstallOffer);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('beforeinstallprompt', this.onInstallOffer);
    window.removeEventListener('appinstalled', this.onInstallOffer);
  }

  protected override render(): TemplateResult {
    const { drill, stars } = loadSave();
    const won = Object.values(stars).filter((stars) => stars > 0).length;
    return html`<main class="home">
      <section class="home__intro">
        <h1 class="wordmark">${t('System Design Game')}</h1>
        <p class="home__pitch">
          ${t('A tower defense where the towers are servers, the monsters are traffic, and the lives are your uptime.')}
        </p>
        <nav class="home__modes">
          <a class="mode mode--campaign" href="#/campaign">
            <i>${icon('play', 24)}</i>
            <b>${t('Play')}</b>
            <strong>${t('Campaign')}</strong>
            <span
              >${t('{levels} outages and {cases} famous interview questions, from a blog to global video.', { levels: LEVELS.length, cases: INTERVIEWS.length })}</span
            >
            <em
              >${won > 0 ? t('{won} of {levels} survived', { won, levels: LEVELS.length }) : t('Start here')}</em
            >
          </a>
          <a class="mode mode--interview" href="#/interview">
            <i>${icon('users', 24)}</i>
            <strong>${t('Interview')}</strong>
            <span
              >${t('Clarify, estimate, design, survive the load test, then defend your choices.')}</span
            >
            <em>${t('All {cases} cases, in any order', { cases: INTERVIEWS.length })}</em>
          </a>
          <a class="mode mode--library" href="#/library">
            <i>${icon('book', 24)}</i>
            <strong>${t('Library')}</strong>
            <span
              >${t('YouTube, Uber, Amazon and others: see how they work, then rebuild them.')}</span
            >
            <em>${t('{systems} famous systems, running', { systems: SYSTEMS })}</em>
          </a>
          <a class="mode mode--builder" href="#/builder">
            <i>${icon('pencil', 24)}</i>
            <strong>${t('Stage builder')}</strong>
            <span
              >${t('Make your own exercise: draw it, or describe it to an AI. Then play it or share it.')}</span
            >
            <em>${t('From an idea to a playable outage')}</em>
          </a>
          <a class="mode mode--drill" href="#/rapid" data-testid="rapid">
            <i>${icon('cache', 24)}</i>
            <strong>${t('Rapid fire')}</strong>
            <span
              >${t('SQL, key-value, graph or time series? Sort needs into stores against the clock.')}</span
            >
            <em
              >${this.renderToday()}
              ${drill > 0 ? t('Your record: {score}', { score: decimal(drill) }) : nothing}</em
            >
          </a>
        </nav>
        <footer class="home__links">
          <a href="#/codex">${icon('book', 16)} ${t('Codex')}</a>
          ${canInstall() ? this.renderInstall() : nothing}
          ${
            SOURCE_URL
              ? html`<a href=${SOURCE_URL} rel="noreferrer">${t('Source code')}</a>`
              : html`<span>${t('Free and open source')}</span>`
          }
          ${import.meta.env.PROD ? html`<a href="licences.txt">${t('Licences')}</a>` : nothing}
          <select
            aria-label=${t('Language')}
            @change=${(e: Event) => chooseLanguage((e.target as HTMLSelectElement).value as Language)}
          >
            ${Object.entries(LANGUAGES).map(
              ([code, name]) =>
                html`<option value=${code} lang=${code} ?selected=${code === currentLanguage()}>
                  ${name}
                </option>`,
            )}
          </select>
        </footer>
      </section>
      <live-board class="home__demo" aria-hidden="true" .level=${DEMO_LEVEL}></live-board>
    </main>`;
  }

  /** What brings somebody back tomorrow. */
  private renderToday(): string {
    const { daily } = loadSave();
    if (daily?.day === dayName()) return t('Today’s ten: done.');
    return daily?.day === dayName(1)
      ? t('Today’s ten are waiting. Your streak in days: {count}.', { count: daily.streak })
      : t('Today’s ten are waiting.');
  }

  private renderInstall(): TemplateResult {
    const accept = (): void => {
      install();
      this.requestUpdate();
    };
    return html`<button @click=${accept}>${icon('save', 16)} ${t('Install the game')}</button>`;
  }
}
