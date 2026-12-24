import { LitElement } from 'lit';

/** Renders into the light DOM, so the global stylesheets apply. */
export class LightElement extends LitElement {
  protected override createRenderRoot(): HTMLElement {
    return this;
  }
}
