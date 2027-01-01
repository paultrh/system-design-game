import { inSentence, t } from '../../core/shared/i18n';
import { html, nothing, svg } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { interviewById } from '../../core/interview';
import { LIBRARY, systemById } from '../../core/ops/library';
import { asExam, asLevel, boardOfSystem } from '../../core/ops/library/system';
import type { FamousSystem, Idea } from '../../core/ops/library/system';
import { entryOf } from '../../core/ops/regions';
import { stageFrom } from '../../core/ops/stage';
import { TRAFFIC } from '../../core/ops/traffic';
import { BOARD_COLS, BOARD_ROWS } from '../../core/ops/types';
import type { TrafficKind } from '../../core/ops/types';
import { newId, saveStage } from '../builder/stages';
import '../ops/ops-screen';
import { trafficMark } from '../ops/panels';
import '../styles/library.css';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import '../ui/live-board';
import { componentColor } from '../ui/theme';

const HOME = entryOf({ name: '', share: 1, ping: 0 });

/** Famous systems: the list, a page for each, and the two ways to play it. */
@customElement('library-screen')
export class LibraryScreen extends LightElement {
  @property() systemId = '';
  /** `peak` plays the system as it is, `rebuild` starts from an empty board. */
  @property() mode = '';
  @state() private traced: TrafficKind | null = null;
  @state() private notice = '';
  /** Shows every machine, instead of the parts that stand for them. */
  @state() private flat = false;

  protected override render(): TemplateResult {
    const system = systemById(this.systemId);
    if (!system) return this.renderList();
    if (this.mode) {
      const level = this.mode === 'rebuild' ? asExam(system) : asLevel(system);
      return html`${keyed(
        `${system.id}/${this.mode}`,
        html`<ops-screen .level=${level} exit="#/library/${system.id}"></ops-screen>`,
      )}`;
    }
    return this.renderSystem(system);
  }

  private renderList(): TemplateResult {
    return html`<main class="page">
      <header class="page__head">
        <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
        <h1>${t('Library')}</h1>
      </header>
      <p class="iv-lead">
        ${t('How famous systems work, drawn from what their engineers have published. Watch each one run, put it through its worst hour, then rebuild it from memory.')}
      </p>
      ${LIBRARY.map(
        ({ title, systems }) =>
          html`<section class="iv-group">
            <h2>${title}</h2>
            <ul class="library">
              ${systems.map((system) => html`<li>${card(system)}</li>`)}
            </ul>
          </section>`,
      )}
      <p class="quiet">
        ${t('Names and trademarks belong to their owners, who have nothing to do with this game.')}
      </p>
    </main>`;
  }

  private renderSystem(system: FamousSystem): TemplateResult {
    const { id, company, title, scale, story, ideas, simplified, reading } = system;
    const interview = interviewById(system.interview ?? '');
    return html`<main class="page">
      <header class="page__head">
        <a class="btn-icon" href="#/library" aria-label=${t('Library')}>${icon('back')}</a>
        <h1>${company}</h1>
      </header>
      <div class="system__intro">
        <h2>${title}</h2>
        <p class="quiet">${scale}</p>
        <p>${story}</p>
      </div>
      <div class="system__actions">
        <a class="btn btn--go" href="#/library/${id}/peak"
          >${icon('play', 16)} ${t('Play its worst hour')}</a
        >
        <a class="btn" href="#/library/${id}/rebuild"
          >${icon('pencil', 16)} ${t('Rebuild it from memory')}</a
        >
        <button class="btn" @click=${() => this.copy(system)}>
          ${t('Change it in the stage builder')}
        </button>
        <button
          class="btn ${this.flat ? 'is-on' : ''}"
          data-testid="under-the-hood"
          title=${t('Shows the machines behind each cloud component')}
          @click=${() => (this.flat = !this.flat)}
        >
          ${icon('layers', 16)} ${this.flat ? t('Simple view') : t('Under the hood')}
        </button>
      </div>
      ${this.notice ? html`<p class="notice" role="alert">${this.notice}</p>` : nothing}
      <div
        class="system__board"
        role="img"
        tabindex="0"
        aria-label=${t('The architecture of {company}, at work', { company })}
      >
        ${keyed(
          id,
          html`<live-board
            .level=${asLevel(system)}
            .traced=${this.traced}
            .flat=${this.flat}
          ></live-board>`,
        )}
      </div>
      ${
        this.flat
          ? html`<p class="system__zones" data-testid="why-three-zones">
              ${t('Why three zones? One of them may go dark, and the others must carry everybody. With two zones, each needs room for all the traffic, so you pay for twice what you use. With three, any two are enough, and you pay for one and a half times. And when copies have to vote, two of three are still a majority. A simple pair needs only two of the zones.')}
            </p>`
          : nothing
      }
      <section class="system__ideas" aria-label=${t('Ideas')}>
        ${ideas.map((idea) => this.renderIdea(idea))}
      </section>
      <section class="panel system__more">
        <h2>${t('What this leaves out')}</h2>
        <p>${simplified}</p>
        <h2>${t('Read the original')}</h2>
        <ul>
          ${reading.map(
            ({ title: name, url }) =>
              html`<li><a href=${url} target="_blank" rel="noreferrer">${name}</a></li>`,
          )}
        </ul>
        ${
          interview
            ? html`<p>
                ${t('Ready for the question? This system is also an interview:')}
                <a href="#/interview/${interview.id}">${interview.title}</a>
              </p>`
            : nothing
        }
      </section>
    </main>`;
  }

  private renderIdea({ title, text, traffic }: Idea): TemplateResult {
    const isOn = traffic !== undefined && this.traced === traffic;
    return html`<article class="panel">
      <h3>${title}</h3>
      <p>${text}</p>
      ${
        traffic
          ? html`<button
              class="btn ${isOn ? 'is-on' : ''}"
              aria-pressed=${isOn}
              @click=${() => (this.traced = isOn ? null : traffic)}
            >
              ${trafficMark(traffic)}
              ${t('Show the path: {label}', { label: inSentence(TRAFFIC[traffic].label) })}
            </button>`
          : nothing
      }
    </article>`;
  }

  private copy(system: FamousSystem): void {
    const id = newId();
    if (saveStage(id, stageFrom(asLevel(system)))) location.hash = `#/builder/${id}`;
    else this.notice = t('This browser refuses to store the stage.');
  }

  override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('systemId')) {
      this.traced = null;
      this.flat = false;
    }
  }
}

function card(system: FamousSystem): TemplateResult {
  return html`<a class="panel" href="#/library/${system.id}">
    ${thumbnail(system)}
    <strong>${system.company}</strong>
    <span>${system.title}</span>
    <span class="quiet">${system.scale}</span>
  </a>`;
}

/** The board from very far away. */
function thumbnail(system: FamousSystem): SVGTemplateResult {
  const { nodes, links } = boardOfSystem(system);
  const placeOf = (index: number) =>
    index >= 0 ? nodes[index]! : system.regions ? entryOf(system.regions[-1 - index]!) : HOME;
  return svg`<svg viewBox="-1 -1 ${BOARD_COLS + 1} ${BOARD_ROWS + 1}" aria-hidden="true">
    ${links.map(([from, to]) => {
      const [a, b] = [placeOf(from), placeOf(to)];
      return svg`<line x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} />`;
    })}
    ${nodes.map(
      ({ kind, x, y }) =>
        svg`<rect x=${x - 0.35} y=${y - 0.35} width="0.7" height="0.7" rx="0.18" fill=${componentColor(kind)} />`,
    )}
  </svg>`;
}
