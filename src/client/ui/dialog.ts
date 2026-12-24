import { html } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { LightElement } from './light-element';

/** Modal dialog on top of the native element, which brings focus trapping. */
@customElement('nines-dialog')
export class NinesDialog extends LightElement {
  @property({ attribute: false }) content: TemplateResult | null = null;
  @property({ attribute: false }) onDismiss: (() => void) | null = null;
  @property() size: 'normal' | 'wide' | 'full' = 'normal';

  protected override render(): TemplateResult {
    return html`<dialog
      class="dialog dialog--${this.size}"
      @cancel=${(event: Event) => {
        event.preventDefault();
        this.onDismiss?.();
      }}
    >
      ${this.content}
    </dialog>`;
  }

  protected override updated(): void {
    const dialog = this.querySelector('dialog');
    if (!dialog) return;
    if (this.content && !dialog.open) {
      dialog.showModal();
      // Focus goes to a button at the bottom, which would scroll the title away.
      dialog.scrollTop = 0;
      for (const part of dialog.children) part.scrollTop = 0;
    }
    if (!this.content && dialog.open) dialog.close();
  }
}
