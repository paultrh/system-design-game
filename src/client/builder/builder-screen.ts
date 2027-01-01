import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { boardOf } from '../../core/ops/board';
import type { Lesson, Scenario } from '../../core/ops/level';
import { LEVELS, levelById } from '../../core/ops/levels';
import {
  MAX_STAGE_BYTES,
  PARTS,
  asScenario,
  exportStage,
  fitBoard,
  importStage,
  newStage,
  rehearse,
  reviewStage,
  stageFrom,
} from '../../core/ops/stage';
import type { Rehearsal, Stage } from '../../core/ops/stage';
import type { OpsSim } from '../../core/ops/sim';
import { blueprint } from '../campaign/blueprint';
import '../ops/ops-screen';
import type { Design } from '../ops/ops-screen';
import '../styles/builder.css';
import { download } from '../ui/download';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import './assistant-panel';
import { TABS, partsTab, reviewPanel, stageTab, wavesTab } from './stage-form';
import type { Tab } from './stage-form';
import { deleteStage, listStages, loadStage, newId, saveStage } from './stages';
import type { SavedStage } from './stages';

/** Money is no concern while building. */
const PLENTY = 1e9;

/** The list of stages, the stage builder, and the game played on one of them. */
@customElement('builder-screen')
export class BuilderScreen extends LightElement {
  @property() stageId = '';
  @property({ type: Boolean }) playing = false;
  /** A stage that comes with the game, in `public/stages`, to open as one's own. */
  @property() shared = '';

  @state() private stage: Stage | null = null;
  @state() private tab: Tab = 'stage';
  @state() private saved = true;
  @state() private notice = '';
  @state() private rehearsal: Rehearsal | { problem: string } | null = null;
  /** A new board screen is made whenever this changes. */
  @state() private boardVersion = 0;
  /** What the board screen shows. Kept as one object, so that it sees new waves at once. */
  private scenario: Scenario | null = null;

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('shared') && this.shared) void this.openShared(this.shared);
    if (!changed.has('stageId')) return;
    this.stage = this.stageId ? loadStage(this.stageId) : null;
    this.notice = '';
    this.rehearsal = null;
    this.rebuildBoard();
  }

  private rebuildBoard(): void {
    this.scenario = this.stage && {
      ...asScenario(this.stage),
      unlocked: PARTS,
      cash: PLENTY,
      // These switches belong to the player.
      copiesLag: false,
      ceilings: false,
    };
    this.boardVersion++;
  }

  private readonly change = (part: Partial<Stage>): void => {
    if (!this.stage) return;
    const next = { ...this.stage, ...part };
    const redraw = 'regions' in part || 'zones' in part;
    this.stage = redraw ? fitBoard(next) : next;
    this.rehearsal = null;
    this.saved = saveStage(this.stageId, this.stage);
    if (redraw) this.rebuildBoard();
    else if (this.scenario) this.scenario.waves = this.stage.waves;
  };

  private open(stage: Stage): void {
    const id = newId();
    // Going back from an import must not import it again.
    if (saveStage(id, stage)) location.replace(`#/builder/${id}`);
    else this.notice = t('This browser refuses to store the stage.');
  }

  private async import(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const read = importStage(file.size > MAX_STAGE_BYTES ? '' : await file.text());
    input.value = '';
    if ('stage' in read) this.open(read.stage);
    else this.notice = read.problem;
  }

  private async openShared(name: string): Promise<void> {
    const file = await fetch(`stages/${encodeURIComponent(name)}.stage.json`)
      .then((response) => (response.ok ? response.text() : ''))
      .catch(() => '');
    // Some hosts answer with a page when there is no such file.
    const read = file.startsWith('{')
      ? importStage(file)
      : { problem: t('This copy of the game has no stage of that name.') };
    if ('stage' in read) this.open(read.stage);
    else
      this.notice = t('“{name}” could not be opened. {problem}', { name, problem: read.problem });
  }

  protected override render(): TemplateResult {
    if (!this.stageId) return this.renderList();
    if (!this.stage || !this.scenario) {
      return html`<main class="page">
        <header class="page__head">
          <a class="btn-icon" href="#/builder" aria-label=${t('Your stages')}>${icon('back')}</a>
          <h1>${t('Stage not found')}</h1>
        </header>
        <p>
          ${t('Stages are kept in the browser that made them. Import the file to play it here.')}
        </p>
      </main>`;
    }
    if (this.playing) {
      return html`<ops-screen
        .level=${asLesson(this.stageId, this.stage)}
        exit="#/builder/${this.stageId}"
      ></ops-screen>`;
    }
    return html`${keyed(
      `${this.stageId}/${this.boardVersion}`,
      html`<ops-screen
        .level=${this.scenario}
        .design=${this.design(this.stage)}
        exit="#/builder"
      ></ops-screen>`,
    )}`;
  }

  // ------------------------------------------------------------- your stages

  private renderList(): TemplateResult {
    const stages = listStages();
    return html`<main class="page">
      <header class="page__head">
        <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
        <h1>${t('Stage builder')}</h1>
      </header>
      ${this.notice ? html`<p class="notice" role="alert">${this.notice}</p>` : nothing}
      <section class="panel stages__new">
        <p>
          ${t('Draw the starting board, choose the parts, plan the waves and what goes wrong. Then play it, and send the file to somebody who thinks they are good at this.')}
        </p>
        <div class="stages__actions">
          <button class="btn btn--go" data-testid="new-stage" @click=${() => this.open(newStage())}>
            ${icon('plus', 18)} ${t('New stage')}
          </button>
          <button
            class="btn"
            @click=${() => this.querySelector<HTMLInputElement>('.stages__new input')!.click()}
          >
            ${t('Import a file')}
          </button>
          <input
            type="file"
            accept=".json,application/json"
            aria-label=${t('Stage file')}
            hidden
            @change=${(e: Event) => void this.import(e)}
          />
          <label>
            <span>${t('or start from')}</span>
            <select
              aria-label=${t('Start from a campaign level')}
              @change=${(e: Event) => {
                const level = levelById((e.target as HTMLSelectElement).value);
                if (level) this.open(stageFrom(level));
              }}
            >
              <option value="">${t('a campaign level')}</option>
              ${LEVELS.map(
                (level, i) => html`<option value=${level.id}>${i + 1}. ${level.title}</option>`,
              )}
            </select>
          </label>
        </div>
      </section>
      <assistant-panel
        .onStage=${(stage: Stage) => this.open(stage)}
        .onProblem=${(problem: string) => (this.notice = problem)}
      ></assistant-panel>
      ${
        stages.length === 0
          ? html`<p class="quiet">
              ${t('Your stages will be listed here. They stay in this browser, so export the ones you care about.')}
            </p>`
          : html`<ul class="stages">
              ${stages.map((saved) => this.renderCard(saved))}
            </ul>`
      }
    </main>`;
  }

  private renderCard({ id, stage }: SavedStage): TemplateResult {
    return html`<li class="panel stages__card">
      ${blueprint(asLesson(id, stage))}
      <h2><a href="#/builder/${id}">${stage.title}</a></h2>
      <p class="quiet">${stage.company}</p>
      <div class="stages__actions">
        <a class="btn btn--go" href="#/stage/${id}">${icon('play', 16)} ${t('Play')}</a>
        <a class="btn" href="#/builder/${id}">${icon('pencil', 16)} ${t('Edit')}</a>
        <button
          class="btn-icon"
          title=${t('Export')}
          aria-label=${t('Export {title}', { title: stage.title })}
          @click=${() => downloadStage(stage)}
        >
          ${icon('save', 18)}
        </button>
        <button
          class="btn-icon"
          title=${t('Delete')}
          aria-label=${t('Delete {title}', { title: stage.title })}
          @click=${() => {
            if (
              !confirm(
                t('Delete “{title}”? There is no way back without an export.', {
                  title: stage.title,
                }),
              )
            )
              return;
            deleteStage(id);
            this.requestUpdate();
          }}
        >
          ${icon('trash', 18)}
        </button>
      </div>
    </li>`;
  }

  // ------------------------------------------------------------- the builder

  private design(stage: Stage): Design {
    const notes = reviewStage(stage);
    return {
      changed: (sim: OpsSim) => this.change({ prebuilt: boardOf(sim) }),
      bar: html`<header class="bar">
        <a class="btn-icon" href="#/builder" aria-label=${t('Your stages')}>${icon('back')}</a>
        <div class="bar__title">
          <h1>${stage.title}</h1>
          <span class="quiet"
            >${this.saved ? t('Saved in this browser') : t('Not saved: this browser refuses. Export it.')}</span
          >
        </div>
        <div class="builder__actions">
          <button class="btn" data-testid="export" @click=${() => downloadStage(stage)}>
            ${icon('save', 18)} ${t('Export')}
          </button>
          <a class="btn btn--go" data-testid="play-stage" href="#/stage/${this.stageId}">
            ${icon('play', 18)} ${t('Play')}
          </a>
        </div>
      </header>`,
      side: html`<div class="tabs" role="tablist">
          ${(Object.keys(TABS) as Tab[]).map(
            (tab) =>
              html`<button
                role="tab"
                aria-selected=${this.tab === tab}
                @click=${() => (this.tab = tab)}
              >
                ${TABS[tab]}
                ${
                  tab === 'check' && notes.length > 0
                    ? html`<b class="tabs__count" title=${t('Things to look at')}
                        >${notes.length}</b
                      >`
                    : nothing
                }
              </button>`,
          )}
        </div>
        ${this.tab === 'stage' ? stageTab(stage, this.change) : nothing}
        ${this.tab === 'parts' ? partsTab(stage, this.change) : nothing}
        ${this.tab === 'waves' ? wavesTab(stage, this.change) : nothing}
        ${
          this.tab === 'check'
            ? reviewPanel(notes, this.rehearsal, () => (this.rehearsal = rehearse(stage)))
            : nothing
        }`,
    };
  }
}

function downloadStage(stage: Stage): void {
  const name = stage.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  download(`${name || 'stage'}.stage.json`, exportStage(stage));
}

function asLesson(id: string, stage: Stage): Lesson {
  return {
    ...asScenario(stage),
    id,
    act: t('Player-made stage'),
    concept: t('The approach'),
    story: stage.story,
    lesson: stage.lesson,
    debrief: [],
  };
}
