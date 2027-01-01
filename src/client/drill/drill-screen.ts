import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { CARDS, GOOD_AT } from '../../core/drill/cards';
import type { Card, Drawer } from '../../core/drill/cards';
import { DAILY, Drill, LIVES } from '../../core/drill/drill';
import { COMPONENTS } from '../../core/ops/components';
import { LEVELS } from '../../core/ops/levels';
import { decimal, t } from '../../core/shared/i18n';
import '../styles/drill.css';
import { chip } from '../ui/chip';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import { sound } from '../ui/sound';
import { dayName, loadSave, recordDaily, recordDrill } from '../ui/storage';

/** A right answer needs no button: the reason stays for a moment, then the next card comes. */
const GLANCE_MS = 1600;
/** A tab that was hidden does not lose the card. */
const LONGEST_FRAME_MS = 200;

/** Next to its cousins, “Database” says too little. */
const nameOf = (drawer: Drawer): string =>
  drawer === 'db' ? t('SQL database') : COMPONENTS[drawer].label;

/** Where the campaign teaches this store. */
const lessonOf = (drawer: Drawer) =>
  LEVELS.findIndex(({ introduces }) => introduces.includes(drawer));

/** Rapid fire: one need after another, and a drawer to put it in. */
@customElement('drill-screen')
export class DrillScreen extends LightElement {
  @state() private drill: Drill | null = null;
  private record = loadSave().drill;
  private isRecord = false;
  private frame = 0;
  private lastFrame = 0;
  private glance = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKey);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onKey);
    this.stop();
  }

  private stop(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.glance);
  }

  private readonly start = (): void => {
    this.deal(new Drill(Math.floor(Math.random() * 1_000_000)));
  };

  /** The date is the seed, so everybody gets the same ten. */
  private readonly startDaily = (): void => {
    this.day = dayName();
    this.deal(new Drill(Number(this.day.replaceAll('-', '')), true));
  };

  /** When the deck of the day was dealt: midnight may come before the last card. */
  private day = '';
  @state() private isCopied = false;

  private deal(drill: Drill): void {
    this.stop();
    this.drill = drill;
    this.isCopied = false;
    this.isRecord = false;
    sound.play('start');
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.onFrame);
  }

  private readonly onFrame = (now: number): void => {
    const { drill } = this;
    if (!drill || drill.isOver) return;
    const wasOpen = drill.verdict === null;
    drill.pass(Math.min(LONGEST_FRAME_MS, now - this.lastFrame));
    this.lastFrame = now;
    if (wasOpen && drill.verdict) this.afterAnswer();
    if (wasOpen) this.requestUpdate();
    this.frame = requestAnimationFrame(this.onFrame);
  };

  private choose(drawer: Drawer): void {
    const { drill } = this;
    if (!drill || drill.verdict || drill.isOver) return;
    drill.choose(drawer);
    if (drill.verdict) this.afterAnswer();
  }

  private afterAnswer(): void {
    const right = this.drill!.verdict!.right;
    sound.play(right ? 'squash' : 'denied');
    if (right) this.glance = window.setTimeout(this.next, GLANCE_MS);
    this.requestUpdate();
  }

  private readonly next = (): void => {
    const { drill } = this;
    clearTimeout(this.glance);
    if (!drill?.verdict) return;
    drill.next();
    if (drill.isOver && drill.isDaily) {
      recordDaily(this.day, dayName(1), drill.answers);
      sound.play('win');
    } else if (drill.isOver) {
      this.isRecord = drill.score > this.record;
      this.record = Math.max(this.record, drill.score);
      recordDrill(drill.score);
      sound.play(this.isRecord || drill.isCleared ? 'win' : 'lose');
    }
    this.requestUpdate();
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { drill } = this;
    const { key } = event;
    if (!drill || drill.isOver) return;
    if (drill.verdict && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      this.next();
      return;
    }
    const drawer = drill.drawers[Number(key) - 1];
    if (drawer) this.choose(drawer);
  };

  protected override render(): TemplateResult {
    const { drill } = this;
    return html`<main class="drill">
      <header class="drill__bar">
        <a class="btn-icon" href="#/" aria-label=${t('Home')}>${icon('back')}</a>
        <h1>${t('Rapid fire')}</h1>
        ${drill && !drill.isOver ? this.renderScore(drill) : nothing}
      </header>
      ${drill ? (drill.isOver ? this.renderEnd(drill) : this.renderCard(drill)) : this.renderStart()}
    </main>`;
  }

  private renderStart(): TemplateResult {
    return html`<section class="drill__start">
      <h2>${t('Where should this data live?')}</h2>
      <p>
        ${t('Interviewers ask it all the time, and want the reason. A need comes up, you choose the store. Three mistakes and it is over. What you miss comes back.')}
      </p>
      ${
        this.record > 0
          ? html`<p class="drill__record">
              ${t('Your record: {score}', { score: decimal(this.record) })}
            </p>`
          : nothing
      }
      <button class="btn btn--go btn--play" data-testid="drill-start" @click=${this.start}>
        ${icon('play', 20)} ${t('Start')}
      </button>
      ${this.renderToday()}
    </section>`;
  }

  private renderToday(): TemplateResult {
    const { daily } = loadSave();
    const isDone = daily?.day === dayName();
    const isAlive = isDone || daily?.day === dayName(1);
    return html`<div class="daily">
      <button class="btn" data-testid="daily" @click=${this.startDaily}>
        ${isDone ? t('Today’s ten again') : t('Today’s ten')}
      </button>
      <p class="quiet">
        ${
          isDone
            ? t('Done: {right} of {total}. New ones tomorrow.', {
                right: daily.answers.filter(Boolean).length,
                total: DAILY,
              })
            : t('The same ten needs for everybody, new every day.')
        }
        ${isAlive && daily && daily.streak > 1 ? html`<b>${t('{count} days in a row.', { count: daily.streak })}</b>` : nothing}
      </p>
    </div>`;
  }

  private renderDailyEnd({ answers, missed, score }: Drill): TemplateResult {
    const right = answers.filter(Boolean).length;
    const { daily } = loadSave();
    return html`<section class="drill__end" data-testid="daily-end">
      <h2>${t('Today’s ten: {right} right', { right })}</h2>
      <p
        class="daily__marks"
        role="img"
        aria-label=${t('{right} of {total}', { right, total: answers.length })}
      >
        ${answers.map((isRight) => html`<i class=${isRight ? 'is-right' : ''}></i>`)}
      </p>
      <p class="drill__total mono">${decimal(score)}</p>
      <p>
        ${daily && daily.streak > 1 ? html`<b>${t('{count} days in a row.', { count: daily.streak })}</b>` : nothing}
        ${t('Ten new ones tomorrow.')}
      </p>
      <div class="row">
        <button class="btn" data-testid="copy" @click=${() => void this.copy(answers)}>
          ${this.isCopied ? t('Copied') : t('Copy the result')}
        </button>
        <button class="btn btn--go" data-testid="drill-start" @click=${this.start}>
          ${icon('play', 18)} ${t('Rapid fire')}
        </button>
      </div>
      ${missed.length > 0 ? this.renderMissed(missed) : nothing}
    </section>`;
  }

  /** To show to a colleague: how it went, and nothing about the answers. */
  private async copy(answers: readonly boolean[]): Promise<void> {
    const marks = answers.map((isRight) => (isRight ? '🟩' : '🟥')).join('');
    const right = answers.filter(Boolean).length;
    const link = `${location.origin}${location.pathname}#/rapid`;
    await navigator.clipboard.writeText(
      `System Design Game ${this.day}\n${marks} ${right}/${answers.length}\n${link}`,
    );
    this.isCopied = true;
  }

  private renderScore({ score, multiplier, lives, isDaily, answers }: Drill): TemplateResult {
    return html`<div class="drill__score">
      <span
        class="drill__multiplier ${multiplier > 1 ? 'is-on' : ''}"
        title=${t('Three in a row raise it')}
        >×${multiplier}</span
      >
      <strong class="mono" data-testid="drill-score">${decimal(score)}</strong>
      ${
        isDaily
          ? html`<span class="mono">${Math.min(DAILY, answers.length + 1)}/${DAILY}</span>`
          : html`<span
              class="drill__lives"
              role="img"
              aria-label=${t('{lives} lives left', { lives })}
            >
              ${Array.from({ length: LIVES }, (_, i) => html`<i class=${i < lives ? 'is-left' : ''}></i>`)}
            </span>`
      }
    </div>`;
  }

  private renderCard(drill: Drill): TemplateResult {
    const { verdict, left, limit } = drill;
    const card = verdict?.card ?? drill.card!;
    const tone = verdict ? (verdict.right ? 'is-right' : 'is-wrong') : '';
    return html`<section class="drill__play">
      <article class="need ${tone}" data-testid="need" data-card=${card.id}>
        <div class="need__time" role="presentation">
          <i
            class=${left / limit < 0.3 ? 'is-short' : ''}
            style="width:${(left / limit) * 100}%"
          ></i>
        </div>
        <h2>${card.need}</h2>
        <div class="need__why" aria-live="polite">
          ${
            verdict
              ? html`<p>
                    <b
                      >${
                        verdict.right
                          ? t('+{points}', { points: verdict.points })
                          : verdict.chosen === null
                            ? t('Time is up: {part}.', { part: nameOf(card.answer) })
                            : t('{part}.', { part: nameOf(card.answer) })
                      }</b
                    >
                    ${card.why}
                  </p>
                  ${
                    verdict.right
                      ? nothing
                      : html`<button
                          class="btn btn--go"
                          data-testid="drill-next"
                          @click=${this.next}
                        >
                          ${t('Next')}
                        </button>`
                  }`
              : nothing
          }
        </div>
      </article>
      <div class="drawers" data-count=${drill.drawers.length}>
        ${drill.drawers.map((drawer, i) => this.renderDrawer(drawer, i, drill))}
      </div>
    </section>`;
  }

  private renderDrawer(drawer: Drawer, i: number, drill: Drill): TemplateResult {
    const { verdict } = drill;
    const look = !verdict
      ? ''
      : drawer === verdict.card.answer || (verdict.right && drawer === verdict.chosen)
        ? 'is-right'
        : drawer === verdict.chosen
          ? 'is-wrong'
          : 'is-out';
    return html`<button
      class="drawer ${look}"
      data-drawer=${drawer}
      ?disabled=${verdict !== null}
      @click=${() => this.choose(drawer)}
    >
      ${chip(drawer, 28)}
      <strong>${nameOf(drawer)}</strong>
      <span>${GOOD_AT[drawer]}</span>
      <kbd class="mono">${i + 1}</kbd>
      ${drill.isNew(drawer) ? html`<em class="tag">${t('New')}</em>` : nothing}
    </button>`;
  }

  private renderEnd(drill: Drill): TemplateResult {
    if (drill.isDaily) return this.renderDailyEnd(drill);
    const { score, sorted, bestStreak, missed } = drill;
    return html`<section class="drill__end" data-testid="drill-end">
      <h2>${drill.isCleared ? t('Every card found its drawer') : t('The interview is over')}</h2>
      <p class="drill__total mono">${decimal(score)}</p>
      <p>
        ${this.isRecord ? html`<span class="tag tag--record">${t('New record')}</span>` : t('Your record: {score}', { score: decimal(this.record) })}
      </p>
      <p class="quiet">
        ${t('{sorted} of {total} cards sorted, {streak} in a row at best.', { sorted, total: CARDS.length, streak: bestStreak })}
      </p>
      <button class="btn btn--go btn--play" data-testid="drill-start" @click=${this.start}>
        ${icon('retry', 20)} ${t('Again')}
      </button>
      ${missed.length > 0 ? this.renderMissed(missed) : nothing}
    </section>`;
  }

  private renderLesson(drawer: Drawer): TemplateResult | typeof nothing {
    const i = lessonOf(drawer);
    const level = LEVELS[i];
    return level
      ? html`<a href="#/level/${level.id}"
          >${t('Learn it in level {number}: {title}', { number: i + 1, title: level.title })}</a
        >`
      : nothing;
  }

  private renderMissed(missed: readonly Card[]): TemplateResult {
    return html`<div class="missed">
      <h3>${t('Worth another look')}</h3>
      <ul>
        ${missed.map(
          ({ need, answer, why }) =>
            html`<li>
              ${chip(answer, 24)}
              <p>
                ${need}<br /><strong>${nameOf(answer)}.</strong> ${why} ${this.renderLesson(answer)}
              </p>
            </li>`,
        )}
      </ul>
    </div>`;
  }
}
