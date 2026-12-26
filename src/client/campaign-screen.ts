import { t } from '../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { INTERVIEWS } from '../core/interview';
import { DIFFICULTY } from '../core/ops/difficulty';
import { LEVELS } from '../core/ops/levels';
import { DIFFICULTIES } from '../core/ops/types';
import type { Difficulty } from '../core/ops/types';
import './styles/campaign.css';
import { atlas } from './campaign/atlas';
import { downloadProgress, restoreProgress } from './campaign/backup';
import { casesPanel } from './campaign/cases-panel';
import { levelPanel } from './campaign/level-panel';
import { map, same } from './campaign/map';
import type { Choice } from './campaign/map';
import { countWon, currentStop, stateOf } from './campaign/progress';
import type * as Scenes from './campaign/scenes';
import { walk } from './campaign/walk';
import { isPassed } from './interview/case-card';
import { REDUCED_MOTION } from './ui/device';
import { icon } from './ui/icons';
import { LightElement } from './ui/light-element';
import { loadSave, updateSave } from './ui/storage';
import type { Save } from './ui/storage';

/** Room for three stops in a row, next to the panel. */
const WIDE = matchMedia('(min-width: 1024px)');
/** A phone on its side has room for them as well, and keeps its panel at the bottom. */
const SIDEWAYS = matchMedia('(min-width: 560px) and (max-height: 520px)');
const inRows = () => WIDE.matches || SIDEWAYS.matches;
/** Nobody wants to watch a longer walk than this, in stops. */
const LONGEST_WALK = 3;
/** What covers the top of the map on a phone, and how far a sign sticks out of its world. */
const BAR = 54;
const SIGN = 30;

@customElement('campaign-screen')
export class CampaignScreen extends LightElement {
  @state() private unlockAll = false;
  /** How the last import went. */
  @state() private imported = '';
  @state() private worlds = atlas(inRows());
  @state() private chosen: Choice = { stop: currentStop(loadSave().stars) };
  @state() private scenes?: typeof Scenes;

  private readonly onResize = (): void => {
    this.worlds = atlas(inRows());
  };

  override connectedCallback(): void {
    super.connectedCallback();
    for (const media of [WIDE, SIDEWAYS]) media.addEventListener('change', this.onResize);
    void import('./campaign/scenes').then((scenes) => (this.scenes = scenes));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const media of [WIDE, SIDEWAYS]) media.removeEventListener('change', this.onResize);
  }

  protected override firstUpdated(): void {
    this.showWorld('instant');
    // A walk that comes from another world begins there.
    if (this.leaving) this.show(this.leaving, 'instant');
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('scenes') || changed.has('imported')) this.advance();
  }

  /** The stop where the walk begins, if there is one to see. */
  private get start(): number | undefined {
    const { stars, stop } = loadSave();
    const here = currentStop(stars);
    if (stop === undefined || stop > here || REDUCED_MOTION) return undefined;
    return Math.max(stop - 1, here - LONGEST_WALK);
  }

  /** The start of the walk, when it is in another world than the end. */
  private get leaving(): Element | undefined {
    if (this.start === undefined) return undefined;
    const stop = this.querySelectorAll('.stop:not(.stop--cases)')[this.start];
    const arrival = this.querySelector('.founder')?.closest('.world');
    return stop?.closest('.world') === arrival ? undefined : stop;
  }

  /** Walks from where the founder was last seen to where the player is now. */
  private advance(): void {
    const founder = this.querySelector<HTMLElement>('.founder');
    if (!founder || !this.scenes) return;
    const { start, leaving } = this;
    const here = currentStop(loadSave().stars);
    updateSave({ stop: here + 1 });
    if (start === undefined) return;
    const time = walk(founder, this.worlds, start, here);
    if (leaving) setTimeout(() => this.showWorld('smooth'), time * 0.4);
  }

  /** The part of the screen where nothing covers the map. */
  private get clear(): { top: number; bottom: number } {
    const panel = this.querySelector('.campaign__panel')!.getBoundingClientRect();
    return {
      top: WIDE.matches ? 0 : BAR,
      bottom: WIDE.matches ? innerHeight : panel.top,
    };
  }

  /** Brings a stop into the part of the map that nothing covers, if it is not in plain sight. */
  private show(stop: Element | null, behavior: ScrollBehavior): void {
    const target = stop?.getBoundingClientRect();
    if (!target) return;
    const { top, bottom } = this.clear;
    // A stop has no size of its own: its disc is above this point, and its name below.
    if (target.top - 60 > top && target.top + 90 < bottom) return;
    scrollBy({
      top: target.top - (top + bottom) / 2,
      behavior: REDUCED_MOTION ? 'instant' : behavior,
    });
  }

  /** The world where the player is, from its sign down, unless that leaves them out of sight. */
  private showWorld(behavior: ScrollBehavior): void {
    const founder = this.querySelector('.founder');
    const world = founder?.closest('.world')?.getBoundingClientRect();
    if (!this.isConnected || !founder || !world) return;
    const { bottom } = this.clear;
    const top = this.clear.top + SIGN;
    const depth = founder.getBoundingClientRect().top - world.top;
    if (top + depth + 90 < bottom) scrollBy({ top: world.top - top, behavior });
    else this.show(founder, behavior);
  }

  private async choose(chosen: Choice, byKeyboard = false): Promise<void> {
    this.chosen = chosen;
    await this.updateComplete;
    this.show(this.querySelector('.stop.is-chosen'), 'smooth');
    // Straight to the button that plays it. Escape goes back to the map.
    if (byKeyboard) {
      const panel = this.querySelector<HTMLElement>('.campaign__panel');
      (panel?.querySelector<HTMLElement>('a') ?? panel)?.focus({ preventScroll: true });
    }
  }

  private backToMap(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    this.querySelector<HTMLElement>('.stop.is-chosen button')?.focus({ preventScroll: true });
  }

  private async import(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.imported = await restoreProgress(file);
    this.chosen = { stop: currentStop(loadSave().stars) };
    // So that choosing the same file again counts as a change.
    input.value = '';
  }

  protected override render(): TemplateResult {
    const save = loadSave();
    const { worlds, chosen, unlockAll, scenes } = this;
    return html`<main class="campaign">
      <div class="campaign__side">
        <header class="campaign__bar">
          <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
          <h1>${t('Campaign')}</h1>
          <button class="btn" popovertarget="campaign-settings">
            <i>${scenes?.feeling(save.difficulty)}</i>
            <span class="campaign__mode">${DIFFICULTY[save.difficulty].label}</span>
          </button>
        </header>
        <section
          class="campaign__panel"
          aria-label=${t('Your choice on the map')}
          tabindex="-1"
          @keydown=${this.backToMap}
        >
          ${this.renderChoice(save)}
        </section>
        <section
          class="campaign__settings"
          id="campaign-settings"
          popover
          aria-label=${t('Difficulty and progress')}
        >
          ${this.renderDifficulty(save.difficulty)} ${this.renderProgress(save)}
        </section>
      </div>
      ${map({
        worlds,
        save,
        unlockAll,
        chosen,
        scenes,
        choose: (choice, byKeyboard) => void this.choose(choice, byKeyboard),
      })}
    </main>`;
  }

  private renderChoice(save: Save): TemplateResult {
    const { chosen } = this;
    const here = { stop: currentStop(save.stars) };
    return html`${this.renderChosen(save)}
    ${
      same(chosen, here) || here.stop >= LEVELS.length
        ? nothing
        : html`<button
            class="btn btn--quiet"
            data-testid="back-to-current"
            @click=${() => void this.choose(here)}
          >
            ${t('Back to level {number}', { number: here.stop + 1 })}
          </button>`
    }`;
  }

  private renderChosen(save: Save): TemplateResult {
    const { chosen } = this;
    if ('casesOf' in chosen) return casesPanel(this.worlds[chosen.casesOf - 1]!, save);
    const level = LEVELS[chosen.stop];
    if (level) return levelPanel(level, stateOf(chosen.stop, save.stars, this.unlockAll), save);
    const missing = LEVELS.length - countWon(save.stars);
    return html`<header><h2>${t('The end of the road')}</h2></header>
      <p>
        ${
          missing === 0
            ? t('Every level survived. The hardest interview cases are next door.')
            : t('The flag waits for whoever survives every level. Still to win: {missing}.', {
                missing,
              })
        }
      </p>`;
  }

  private renderDifficulty(chosen: Difficulty): TemplateResult {
    return html`<fieldset class="difficulty">
      <legend>${t('Difficulty')}</legend>
      ${DIFFICULTIES.map(
        (difficulty) =>
          html`<label>
            <input
              type="radio"
              name="difficulty"
              aria-describedby="difficulty-summary"
              .checked=${difficulty === chosen}
              @change=${() => {
                updateSave({ difficulty });
                this.requestUpdate();
              }}
            />
            <i>${this.scenes?.feeling(difficulty)}</i>
            <strong>${DIFFICULTY[difficulty].label}</strong>
          </label>`,
      )}
      <p id="difficulty-summary">${DIFFICULTY[chosen].summary}</p>
    </fieldset>`;
  }

  private renderProgress({ stars, interviews }: Save): TemplateResult {
    const done = countWon(stars);
    const earned = LEVELS.reduce((sum, level) => sum + (stars[level.id] ?? 0), 0);
    const passed = INTERVIEWS.filter(({ id }) => isPassed(interviews[id])).length;
    const fact = (label: string, value: number, of: number) =>
      html`<div>
        <dt>${label}</dt>
        <dd class="mono">${value}<small> / ${of}</small></dd>
      </div>`;
    return html`<div class="journey">
      <dl class="journey__facts">
        ${fact(t('Levels'), done, LEVELS.length)} ${fact(t('Stars'), earned, LEVELS.length * 3)}
        ${fact(t('Interviews'), passed, INTERVIEWS.length)}
      </dl>
      ${
        this.unlockAll || done >= LEVELS.length - 1
          ? nothing
          : html`<button class="btn" @click=${() => (this.unlockAll = true)}>
              ${t('Know the basics? Open every level')}
            </button>`
      }
      <div class="journey__backup">
        <span role="status">${this.imported || t('Progress is saved in this browser only.')}</span>
        <button class="btn btn--quiet" @click=${downloadProgress}>${t('Export')}</button>
        <button
          class="btn btn--quiet"
          @click=${() => this.querySelector<HTMLInputElement>('.journey__backup input')?.click()}
        >
          ${t('Import')}
        </button>
        <input
          type="file"
          accept=".json,application/json"
          aria-label=${t('Progress file')}
          hidden
          @change=${(e: Event) => void this.import(e)}
        />
      </div>
      <button
        class="btn btn--go campaign__close"
        popovertarget="campaign-settings"
        popovertargetaction="hide"
      >
        ${t('Back to the map')}
      </button>
    </div>`;
  }
}
