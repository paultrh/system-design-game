import { html } from 'lit';
import type { TemplateResult } from 'lit';

/** Small form controls. Each one only ever hands over a valid value. */

export function textField(
  label: string,
  value: string,
  onChange: (value: string) => void,
  options: { required?: boolean; max?: number } = {},
): TemplateResult {
  const { required = false, max = 80 } = options;
  return html`<label class="form__field">
    <span>${label}</span>
    <input
      maxlength=${max}
      .value=${value}
      @change=${(e: Event) => {
        const input = e.target as HTMLInputElement;
        const typed = input.value.trim();
        if (required && !typed) input.value = value;
        else onChange(typed);
      }}
    />
  </label>`;
}

export function textArea(
  label: string,
  value: string,
  onChange: (value: string) => void,
): TemplateResult {
  return html`<label class="form__field">
    <span>${label}</span>
    <textarea
      rows="3"
      maxlength="2000"
      .value=${value}
      @change=${(e: Event) => onChange((e.target as HTMLTextAreaElement).value.trim())}
    ></textarea>
  </label>`;
}

export interface NumberOptions {
  min: number;
  max: number;
  step?: number;
  unit?: string;
}

export function numberField(
  label: string,
  value: number,
  { min, max, step = 1, unit }: NumberOptions,
  onChange: (value: number) => void,
): TemplateResult {
  return html`<label class="form__field form__field--number">
    <span>${label}</span>
    <span class="form__unit">
      <input
        type="number"
        min=${min}
        max=${max}
        step=${step}
        .value=${String(value)}
        @change=${(e: Event) => {
          const input = e.target as HTMLInputElement;
          const typed = input.value === '' ? value : Number(input.value);
          const steps = Math.round(typed / step);
          // Written as a division, because 3 × 0.1 is not 0.3.
          const rounded = step < 1 ? steps / Math.round(1 / step) : steps * step;
          const valid = Math.min(max, Math.max(min, rounded));
          input.value = String(valid);
          if (valid !== value) onChange(valid);
        }}
      />${unit}
    </span>
  </label>`;
}

export function choice<T extends string>(
  label: string,
  value: T,
  options: readonly (readonly [T, string])[],
  onChange: (value: T) => void,
): TemplateResult {
  return html`<label class="form__field">
    <span>${label}</span>
    <select @change=${(e: Event) => onChange((e.target as HTMLSelectElement).value as T)}>
      ${options.map(
        ([option, text]) =>
          html`<option value=${option} ?selected=${option === value}>${text}</option>`,
      )}
    </select>
  </label>`;
}

export function toggle(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): TemplateResult {
  return html`<label class="form__toggle">
    <input
      type="checkbox"
      .checked=${checked}
      @change=${(e: Event) => onChange((e.target as HTMLInputElement).checked)}
    />
    <span>${label}</span>
  </label>`;
}
