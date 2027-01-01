import { t } from '../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { INTERVIEWS } from '../core/interview';
import { DIFFICULTY } from '../core/ops/difficulty';
import { LEVELS } from '../core/ops/levels';
import { GRADES, stageOf, valueOf } from '../core/ops/reward';
import { DIFFICULTIES } from '../core/ops/types';
import type { Difficulty } from '../core/ops/types';
import './styles/campaign.css';
import { acts, atlas, cityWidth, route } from './campaign/atlas';
import { downloadProgress, restoreProgress } from './campaign/backup';
import { casesPanel } from './campaign/cases-panel';
import type { City } from './campaign/atlas';
import { bringToLife } from './campaign/life';
import { levelPanel } from './campaign/level-panel';
import { map, same } from './campaign/map';
import type { Choice } from './campaign/map';
import { countWon, currentStop, stateOf } from './campaign/progress';
import { feeling } from './campaign/scenes';
import { walk } from './campaign/walk';
import { isPassed } from './interview/case-card';
import { REDUCED_MOTION } from './ui/device';
import { money } from './ui/format';
import { icon } from './ui/icons';
import { LightElement } from './ui/light-element';
import { loadSave, updateSave } from './ui/storage';
import type { Save } from './ui/storage';

/** Next to the map stands a panel. On a phone on its side, a narrow one. On an upright phone, it lies at the bottom. */
const WIDE = matchMedia('(min-width: 1024px)');
const SIDEWAYS = matchMedia('(min-width: 560px) and (max-width: 1023px) and (max-height: 520px)');
/** As in `campaign.css`. */
const PANEL = { wide: 380, sideways: 250, most: 1560 };
/** Nobody wants to watch a longer walk than this, in stops. */
const LONGEST_WALK = 3;
/** What covers the top of the map on an upright phone. */
const BAR = 54;
/** A pointer that rests on a level wants to know more. One that only passes by does not. */
const REST_MS = 120;
/** Where the player is on the screen, from its top: there is more to see of the way ahead. */
const DEPTH = 0.62;

function spaceForMap(): number {
  const all = document.documentElement.clientWidth;
  if (WIDE.matches) return Math.min(all, PANEL.most) - PANEL.wide;
  return SIDEWAYS.matches ? all - PANEL.sideways : all;
}

/** Drawn once, and still there when the player comes back from a level. */
let city: City | undefined;
function cityForScreen(): City {
  const width = cityWidth(spaceForMap());
  if (city?.width !== width) city = atlas(width);
  return city;
}

@customElement('campaign-screen')
export class CampaignScreen extends LightElement {
  @state() private unlockAll = false;
  /** How the last import went. */
  @state() private imported = '';
  @state() private city = cityForScreen();
  @state() private chosen: Choice = { stop: currentStop(loadSave().stars) };

  private readonly acts = acts();
  private stopLife = (): void => {};
  private resting = 0;

  private readonly onResize = (): void => {
    this.city = cityForScreen();
    this.requestUpdate();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    addEventListener('resize', this.onResize);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    removeEventListener('resize', this.onResize);
    this.stopLife();
    clearTimeout(this.resting);
  }

  protected override firstUpdated(): void {
    this.show(this.here, 'instant', true);
    // A walk that begins out of sight is shown from there.
    const { start } = this;
    const leaving = start === undefined ? undefined : this.stops[start];
    const isFar = leaving && !this.isInSight(leaving);
    if (isFar) this.show(leaving, 'instant');
    const time = this.advance();
    if (isFar)
      setTimeout(() => this.isConnected && this.show(this.here, 'smooth', true), time * 0.4);
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('imported') && this.imported) this.advance();
    if (REDUCED_MOTION || !(changed.has('city') || changed.has('imported'))) return;
    this.stopLife();
    this.stopLife = bringToLife(this.querySelector<HTMLElement>('.city')!, this.city);
    // Another city has its stops elsewhere.
    if (changed.get('city')) this.show(this.here, 'instant', true);
  }

  private get founder(): HTMLElement {
    return this.querySelector<HTMLElement>('.founder')!;
  }
  private get stops(): NodeListOf<Element> {
    return this.querySelectorAll('.stop:not(.stop--cases)');
  }

  /** Where the player is, even while the founder is on the way there. */
  private get here(): Element {
    return this.stops[currentStop(loadSave().stars)]!;
  }

  /** The stop where the walk begins, if there is one to see. */
  private get start(): number | undefined {
    const { stars, stop } = loadSave();
    const here = currentStop(stars);
    if (stop === undefined || stop > here || REDUCED_MOTION) return undefined;
    return Math.max(stop - 1, here - LONGEST_WALK);
  }

  /** Walks from where the founder was last seen to where the player is now. Returns how long it takes. */
  private advance(): number {
    const { start, city } = this;
    const here = currentStop(loadSave().stars);
    updateSave({ stop: here + 1 });
    return start === undefined ? 0 : walk(this.founder, route(city, start, here));
  }

  /** The part of the screen where nothing covers the map. */
  private get clear(): { top: number; bottom: number } {
    if (WIDE.matches || SIDEWAYS.matches) return { top: 0, bottom: innerHeight };
    const panel = this.querySelector('.campaign__panel')!.getBoundingClientRect();
    return { top: BAR, bottom: panel.top };
  }

  /** A stop has no size of its own: its disc is around this point, and its name below. */
  private isInSight(stop: Element): boolean {
    const { top, bottom } = this.clear;
    const at = stop.getBoundingClientRect().top;
    return at - 60 > top && at + 90 < bottom;
  }

  /** Brings a stop into the part of the map that nothing covers, if it is not in plain sight. */
  private show(stop: Element | null, behavior: ScrollBehavior, always = false): void {
    if (!stop || (!always && this.isInSight(stop))) return;
    const { top, bottom } = this.clear;
    const goal = Math.min(top + (bottom - top) * DEPTH, bottom - 100);
    scrollBy({
      top: stop.getBoundingClientRect().top - goal,
      behavior: REDUCED_MOTION ? 'instant' : behavior,
    });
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

  private preview(choice: Choice | null): void {
    clearTimeout(this.resting);
    if (choice) this.resting = window.setTimeout(() => (this.chosen = choice), REST_MS);
  }

  private backToMap(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    this.querySelector<HTMLElement>('.stop.is-chosen :is(a, button)')?.focus({
      preventScroll: true,
    });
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
    const { acts, city, chosen, unlockAll } = this;
    return html`<main class="campaign">
      <div class="campaign__side">
        <header class="campaign__bar">
          <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
          <h1>${t('Campaign')}</h1>
          <button class="btn" popovertarget="campaign-settings">
            <i>${feeling(save.difficulty)}</i>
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
      <div class="map">
        ${map({
          acts,
          city,
          space: spaceForMap(),
          save,
          unlockAll,
          chosen,
          choose: (choice, byKeyboard) => void this.choose(choice, byKeyboard),
          preview: (choice) => this.preview(choice),
        })}
      </div>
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
    if ('casesOf' in chosen) return casesPanel(this.acts[chosen.casesOf - 1]!, save);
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
            <i>${feeling(difficulty)}</i>
            <strong>${DIFFICULTY[difficulty].label}</strong>
          </label>`,
      )}
      <p id="difficulty-summary">${DIFFICULTY[chosen].summary}</p>
    </fieldset>`;
  }

  /** What the company is worth by now, and the next stage on its way. */
  private renderCompany(save: Save): TemplateResult {
    const value = valueOf(
      LEVELS.map(({ id }) => id),
      save,
    );
    const { stage, next, progress } = stageOf(value);
    return html`<section class="company" data-testid="company">
      <p>
        <b>${stage.name}</b>
        <strong class="mono">${money(value)}</strong>
      </p>
      <div class="gauge" role="presentation"><i style="width:${progress * 100}%"></i></div>
      ${
        next
          ? html`<p class="quiet">
              ${t('{stage} at {money}. Cheaper boards and harder modes are worth more.', { stage: next.name, money: money(next.from) })}
            </p>`
          : nothing
      }
    </section>`;
  }

  private renderProgress(save: Save): TemplateResult {
    const { stars, grades, interviews } = save;
    const done = countWon(stars);
    const earned = LEVELS.reduce((sum, level) => sum + (stars[level.id] ?? 0), 0);
    const passed = INTERVIEWS.filter(({ id }) => isPassed(interviews[id])).length;
    const fact = (label: string, value: number, of: number) =>
      html`<div>
        <dt>${label}</dt>
        <dd class="mono">${value}<small> / ${of}</small></dd>
      </div>`;
    const best = LEVELS.filter(({ id }) => grades[id] === GRADES.indexOf('S')).length;
    return html`<div class="journey">
      ${done > 0 ? this.renderCompany(save) : nothing}
      <dl class="journey__facts">
        ${fact(t('Levels'), done, LEVELS.length)} ${fact(t('Stars'), earned, LEVELS.length * 3)}
        ${done > 0 ? fact(t('S grades'), best, LEVELS.length) : nothing}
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
