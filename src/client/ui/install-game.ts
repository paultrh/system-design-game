import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { t } from '../../core/shared/i18n';
import './dialog';
import { icon } from './icons';
import { canInstall, install, IS_APPLE_TOUCH, isInstalled } from './install';
import { LightElement } from './light-element';
import { exportSave, hasProgress, importSave } from './storage';

/**
 * A button that installs the game. An iPhone never asks by itself, so there it explains where to press.
 * An app on an iPhone has a memory of its own, so this also takes the progress of the browser to it.
 */
@customElement('install-game')
export class InstallGame extends LightElement {
  @state() private isOpen = false;
  @state() private message = '';

  private readonly refresh = (): void => this.requestUpdate();

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('beforeinstallprompt', this.refresh);
    window.addEventListener('appinstalled', this.refresh);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('beforeinstallprompt', this.refresh);
    window.removeEventListener('appinstalled', this.refresh);
  }

  protected override render(): TemplateResult | typeof nothing {
    if (IS_APPLE_TOUCH && isInstalled() && !hasProgress()) return this.renderArrival();
    if (!canInstall()) return nothing;
    return html`<button class="btn install" data-testid="install" @click=${this.start}>
        ${icon('save', 20)} ${t('Install the game')}
      </button>
      <nines-dialog .content=${this.isOpen ? this.renderSteps() : null} .onDismiss=${this.close}>
      </nines-dialog>`;
  }

  private readonly start = (): void => {
    this.message = '';
    this.isOpen = !install();
    this.requestUpdate();
  };

  private readonly close = (): void => {
    this.isOpen = false;
  };

  private renderSteps(): TemplateResult {
    return html`<section class="install-steps">
      <header>
        <h1>${t('Install the game')}</h1>
        <p>${t('It gets its own icon, fills the whole screen, and works offline.')}</p>
      </header>
      ${
        IS_APPLE_TOUCH
          ? html`<ol>
              ${hasProgress() ? this.renderCopy() : nothing}
              <li>
                ${icon('share', 22)}
                <span
                  >${t('Press the share button of your browser. In Safari, it may be behind the three dots.')}</span
                >
              </li>
              <li>
                ${icon('add', 22)}
                <span
                  >${t('Choose “Add to Home Screen”, then “Add”. It may be lower in the list, or under “More”.')}</span
                >
              </li>
            </ol>`
          : html`<ol>
              <li>${icon('dots', 22)} <span>${t('Open the menu of your browser.')}</span></li>
              <li>
                ${icon('add', 22)}
                <span>${t('Choose “Install app” or “Add to Home screen”.')}</span>
              </li>
            </ol>`
      }
      <footer><button class="btn btn--go" @click=${this.close}>${t('Close')}</button></footer>
    </section>`;
  }

  private renderCopy(): TemplateResult {
    return html`<li>
      ${icon('twin', 22)}
      <span>
        ${t('The app starts with an empty save. Copy your progress here, then paste it on the home page of the app.')}
        <button class="btn" data-testid="copy-progress" @click=${this.copy}>
          ${t('Copy my progress')}
        </button>
        <em role="status">${this.message}</em>
      </span>
    </li>`;
  }

  private readonly copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(exportSave());
      this.message = t('Copied.');
    } catch {
      this.message = t('Your browser does not let the game copy it.');
    }
  };

  private renderArrival(): TemplateResult {
    return html`<button class="btn install" data-testid="paste-progress" @click=${this.paste}>
        ${icon('twin', 20)} ${t('Paste my progress')}
      </button>
      <em role="status">${this.message}</em>`;
  }

  private readonly paste = async (): Promise<void> => {
    try {
      importSave(await navigator.clipboard.readText());
      // The whole page shows progress, so all of it is drawn again.
      location.reload();
    } catch {
      this.message = t(
        'No progress was copied. In your browser, press “Install the game”, then copy it.',
      );
    }
  };
}
