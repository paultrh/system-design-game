import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { importStage } from '../../core/ops/stage';
import type { Stage } from '../../core/ops/stage';
import { fileInAnswer, stageRequest } from '../../core/ops/stage-guide';
import { LightElement } from '../ui/light-element';

const STATUS = {
  idle: t('It explains the whole game to your assistant. Nothing is sent from here.'),
  copied: t('Copied. Paste it in Claude, ChatGPT or any other assistant.'),
  refused: t('This browser refuses to copy. Copy this text yourself:'),
};

/** A wish goes out as text for any assistant, and its answer comes back as a stage. */
@customElement('assistant-panel')
export class AssistantPanel extends LightElement {
  @property({ attribute: false }) onStage!: (stage: Stage) => void;
  @property({ attribute: false }) onProblem!: (problem: string) => void;
  @state() private wish = '';
  @state() private answer = '';
  @state() private request: keyof typeof STATUS = 'idle';

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(stageRequest(this.wish));
      this.request = 'copied';
    } catch {
      // Not allowed, or not a secure page: the text is shown instead.
      this.request = 'refused';
    }
  }

  private open(): void {
    const read = importStage(fileInAnswer(this.answer));
    if ('stage' in read) this.onStage(read.stage);
    else {
      this.onProblem(
        t('{problem} Send this sentence to your assistant, and paste its new answer.', {
          problem: read.problem,
        }),
      );
    }
  }

  protected override render(): TemplateResult {
    return html`<section class="panel form stages__new" aria-labelledby="ask">
      <h2 id="ask">${t('Describe it, and let an AI build it')}</h2>
      <label class="form__field">
        <span>${t('What should players practise?')}</span>
        <textarea
          rows="3"
          data-testid="wish"
          placeholder=${t('A ticket shop on the day of a big concert. The database gives up first. For juniors, three waves.')}
          @input=${(e: Event) => {
            this.wish = (e.target as HTMLTextAreaElement).value;
            this.request = 'idle';
          }}
        ></textarea>
      </label>
      <div class="stages__actions">
        <button
          class="btn btn--go"
          data-testid="ask"
          ?disabled=${this.wish.trim() === ''}
          @click=${() => void this.copy()}
        >
          ${t('Copy the request')}
        </button>
        <span class="quiet" role="status">${STATUS[this.request]}</span>
      </div>
      ${
        this.request === 'refused'
          ? html`<textarea
              rows="4"
              readonly
              aria-label=${t('Request')}
              .value=${stageRequest(this.wish)}
            ></textarea>`
          : nothing
      }
      <label class="form__field">
        <span>${t('Its answer')}</span>
        <textarea
          rows="3"
          data-testid="answer"
          placeholder=${t('Paste the whole answer here')}
          @input=${(e: Event) => (this.answer = (e.target as HTMLTextAreaElement).value)}
        ></textarea>
      </label>
      <div class="stages__actions">
        <button
          class="btn"
          data-testid="open-answer"
          ?disabled=${this.answer.trim() === ''}
          @click=${() => this.open()}
        >
          ${t('Open the stage')}
        </button>
      </div>
    </section>`;
  }
}
