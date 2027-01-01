import { t } from '../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { COMPONENTS } from '../core/ops/components';
import { earnedIn, LEVELS } from '../core/ops/levels';
import { TRAFFIC } from '../core/ops/traffic';
import type { ComponentKind, TrafficKind } from '../core/ops/types';
import { insideButton, insideView } from './ops/inside-view';
import { cloudNote, trafficMark } from './ops/panels';
import './ui/dialog';
import { icon } from './ui/icons';
import { LightElement } from './ui/light-element';
import { chip } from './ui/chip';
import { loadSave } from './ui/storage';
import { FLOWS, FLOW_INFO, FLOW_OF } from '../core/ops/flows';

/** Where the campaign lets you rent this part, and whether you have got that far. */
function wonIn(kind: ComponentKind): TemplateResult | typeof nothing {
  const level = earnedIn(kind);
  if (!level) return nothing;
  const isWon = (loadSave().stars[level.id] ?? 0) > 0;
  const told = { number: LEVELS.indexOf(level) + 1, title: level.title };
  return html`<p class="cloud-note" data-testid="won-in">
    ${icon(isWon ? 'check' : 'lock', 18)}
    <span
      >${isWon ? t('Earned in level {number}, “{title}”.', told) : t('In the campaign, you earn it in level {number}, “{title}”.', told)}</span
    >
  </p>`;
}

@customElement('codex-screen')
export class CodexScreen extends LightElement {
  /** The component whose inside is shown. */
  @state() private explained: ComponentKind | null = null;

  private readonly close = (): void => {
    this.explained = null;
  };

  protected override render(): TemplateResult {
    const kinds = Object.keys(COMPONENTS) as ComponentKind[];
    return html`<main class="page">
        <header class="page__head">
          <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
          <h1>${t('Codex')}</h1>
        </header>
        <p>
          ${t('One colour code: requests and the parts made for them share a colour. Parts in black serve all traffic. The board is a scale model: count each dot as about a hundred requests.')}
        </p>
        ${[null, ...FLOWS].map((flow) => {
          const traffic = (Object.keys(TRAFFIC) as TrafficKind[]).filter(
            (k) => FLOW_OF[k] === flow,
          );
          return html`<section class="codex">
            <h2 class="flow--${flow ?? 'any'}">
              <span class="flow--any">${flow ? FLOW_INFO[flow].label : t('For all traffic')}</span>
            </h2>
            ${flow ? html`<p>${FLOW_INFO[flow].description}</p>` : nothing}
            ${
              traffic.length > 0
                ? html`<ul class="codex__traffic">
                    ${traffic.map(
                      (kind) =>
                        html`<li>
                          ${trafficMark(kind)}
                          <span><b>${TRAFFIC[kind].label}.</b> ${TRAFFIC[kind].description}</span>
                        </li>`,
                    )}
                  </ul>`
                : nothing
            }
            <div class="codex__grid">
              ${kinds
                .filter((kind) => COMPONENTS[kind].helps === flow)
                .map((kind) => {
                  const spec = COMPONENTS[kind];
                  return html`<article class="panel">
                    <header>
                      ${chip(kind, 24)}
                      <h3>${spec.label}</h3>
                    </header>
                    <p>${spec.lesson}</p>
                    ${cloudNote(kind)} ${wonIn(kind)}
                    <p class="quiet">
                      ${t('In the wild: {realWorld}', { realWorld: spec.realWorld })}
                    </p>
                    ${insideButton(kind, () => (this.explained = kind))}
                  </article>`;
                })}
            </div>
          </section>`;
        })}
      </main>
      <nines-dialog
        .content=${this.explained && insideView(this.explained, this.close)}
        .onDismiss=${this.close}
      ></nines-dialog>`;
  }
}
