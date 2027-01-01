import { decimal, inSentence, listOf, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { INTERVIEWS } from '../../core/interview';
import { consequences, scenarioFor } from '../../core/interview/load-test';
import {
  MAX_POINTS,
  askedOf,
  departure,
  followUpsFor,
  rateEstimate,
  nextSteps,
  rateTrace,
  rematch,
  reportOf,
  score,
} from '../../core/interview/scoring';
import type { Scorecard } from '../../core/interview/scoring';
import type { Decision, Interview, Option, RunReport } from '../../core/interview/types';
import { postMortem } from '../../core/ops/post-mortem';
import { peaks } from '../ops/dialogs';
import { describeIncident } from '../ops/panels';
import { TICKS_PER_SECOND } from '../../core/ops/types';
import { COMPONENTS } from '../../core/ops/components';
import type { Scenario } from '../../core/ops/level';
import { levelById } from '../../core/ops/levels';
import { shuffled } from '../../core/shared/rng';
import type { OpsSim } from '../../core/ops/sim';
import type { ComponentKind } from '../../core/ops/types';
import '../ops/ops-screen';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import { sound } from '../ui/sound';
import { recordInterview } from '../ui/storage';
import { chip } from '../ui/chip';
import { forgetUnfinished, isKept, keepUnfinished, unfinishedOf } from './unfinished';
import type { Unfinished } from './unfinished';

type Stage =
  | 'intro'
  | 'clarify'
  | 'estimate'
  | 'decide'
  | 'sketch'
  | 'consequences'
  | 'build'
  | 'defend'
  | 'repair'
  | 'score';

/** What the progress bar shows. The repair belongs to the defence. */
const STEPS: readonly [Stage, string][] = [
  ['clarify', t('Clarify')],
  ['estimate', t('Maths')],
  ['decide', t('Decide')],
  ['sketch', t('Sketch')],
  ['build', t('Build')],
  ['defend', t('Defend')],
  ['score', t('Score')],
];
const CLOCK_MINUTES = 15;

@customElement('interview-screen')
export class InterviewScreen extends LightElement {
  @property({ attribute: false }) interview!: Interview;

  @state() private stage: Stage = 'intro';
  @state() private asked: string[] = [];
  @state() private estimates: Record<string, number> = {};
  /** Estimates and decisions are answered one at a time. */
  @state() private position = 0;
  @state() private choices: Record<string, string> = {};
  /** Tracing a request: steps found so far, and wrong ones tried. */
  @state() private traced: string[] = [];
  @state() private slips = 0;
  @state() private wrong: string | null = null;
  /** Strict mode: write an answer before the options are shown. */
  @state() private strict = false;
  @state() private drafts: Record<string, string> = {};
  @state() private timed = false;
  @state() private secondsLeft = CLOCK_MINUTES * 60;
  @state() private pitchShown = false;
  private seed = newSeed();

  private scenario: Scenario | null = null;
  private lastRun: OpsSim | null = null;
  private first: RunReport | null = null;
  private rerun: RunReport | null = null;
  private clock = 0;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.clock);
  }

  /** A phone may reload the page at any time, so every answer is kept at once. */
  protected override updated(): void {
    if (!isKept(this.stage)) return;
    const { stage, position, asked, estimates, choices, traced, slips } = this;
    const { strict, drafts, timed, secondsLeft, seed } = this;
    keepUnfinished(this.interview, {
      ...{ stage, position, asked, estimates, choices, traced, slips },
      ...{ strict, drafts, timed, secondsLeft, seed },
    });
  }

  private get answers() {
    return {
      asked: this.asked,
      estimates: this.estimates,
      choices: this.choices,
      slips: this.slips,
      attempt: this.seed,
    };
  }

  private go(stage: Stage): void {
    this.stage = stage;
    this.position = 0;
    window.scrollTo(0, 0);
    if (stage === 'score') this.finish();
  }

  private begin(): void {
    this.startClock();
    this.go('clarify');
  }

  private startClock(): void {
    if (this.timed) this.clock = window.setInterval(() => this.secondsLeft--, 1000);
  }

  private resume(unfinished: Unfinished): void {
    Object.assign(this, unfinished);
    this.startClock();
  }

  private finish(): void {
    clearInterval(this.clock);
    forgetUnfinished();
    const { total } = score(this.interview, this.answers, this.first!, this.rerun);
    recordInterview(this.interview.id, total);
  }

  private startBuild(): void {
    this.scenario = scenarioFor(this.interview, this.answers);
    this.go('build');
  }

  private startRepair(): void {
    this.scenario = rematch(this.lastRun!);
    this.go('repair');
  }

  private readonly onResult = (sim: OpsSim): void => {
    this.lastRun = sim;
    if (this.stage === 'build') {
      this.first = reportOf(sim);
      this.go('defend');
    } else {
      this.rerun = reportOf(sim);
      this.go('score');
    }
  };

  // -------------------------------------------------------------- rendering

  protected override render(): TemplateResult {
    if ((this.stage === 'build' || this.stage === 'repair') && this.scenario) {
      return html`${keyed(
          this.stage,
          html`<ops-screen
            .level=${this.scenario}
            .onResult=${this.onResult}
            exit="#/campaign"
          ></ops-screen>`,
        )}
        <div class="iv-clock--board">${this.renderClock()}</div>`;
    }
    return html`<main class="page iv">
      <header class="page__head">
        <a class="btn-icon" href="#/campaign" aria-label=${t('Leave')}>${icon('back')}</a>
        <h1>${this.interview.title}</h1>
        ${this.renderClock()}
      </header>
      ${this.stage === 'intro' ? nothing : this.renderSteps()} ${this.renderStage()}
    </main>`;
  }

  private renderClock(): TemplateResult | typeof nothing {
    if (!this.timed || this.stage === 'intro') return nothing;
    const late = this.secondsLeft < 0;
    const seconds = Math.abs(this.secondsLeft);
    return html`<span class="iv-clock mono ${late ? 'bad' : ''}" role="timer">
      ${late ? '+' : ''}${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}
    </span>`;
  }

  private renderSteps(): TemplateResult {
    const shown = this.stage === 'consequences' ? 'build' : this.stage;
    const current = STEPS.findIndex(([stage]) => stage === shown);
    return html`<ol class="iv-steps">
      ${STEPS.map(
        ([, label], i) =>
          html`<li
            class=${i < current ? 'is-done' : i === current ? 'is-on' : ''}
            aria-current=${i === current ? 'step' : 'false'}
          >
            ${label}
          </li>`,
      )}
    </ol>`;
  }

  private renderStage(): TemplateResult {
    switch (this.stage) {
      case 'clarify':
        return this.renderClarify();
      case 'estimate':
        return this.renderEstimate();
      case 'decide':
        return this.renderQuestions(this.interview.decisions, t('Sketch the API'), () =>
          this.go('sketch'),
        );
      case 'sketch':
        return this.position === 0
          ? this.renderQuestions(
              [this.interview.api],
              t('Trace a request'),
              () => (this.position = 1),
            )
          : this.renderTrace();
      case 'consequences':
        return this.renderConsequences();
      case 'defend':
        return this.renderDefend();
      case 'score':
        return this.renderScore();
      default:
        return this.renderIntro();
    }
  }

  private renderIntro(): TemplateResult {
    const unfinished = unfinishedOf(this.interview);
    return html`<section class="panel iv-card">
      <blockquote class="iv-say">${this.interview.prompt}</blockquote>
      <p>
        ${t('First you ask questions and do the maths. Your decisions then shape the traffic, the budget and the board you get. There is no advisor, and the load test ends with a surprise.')}
      </p>
      <label class="iv-toggle">
        <input
          type="checkbox"
          .checked=${this.timed}
          @change=${(e: Event) => (this.timed = (e.target as HTMLInputElement).checked)}
        />
        ${t('Show a {minutes}-minute clock', { minutes: CLOCK_MINUTES })}
      </label>
      <label class="iv-toggle">
        <input
          type="checkbox"
          data-testid="iv-strict"
          .checked=${this.strict}
          @change=${(e: Event) => (this.strict = (e.target as HTMLInputElement).checked)}
        />
        ${t('Make me write my own answer before I see the options, as in a real interview')}
      </label>
      <footer>
        <button
          class="btn ${unfinished ? '' : 'btn--go'}"
          data-testid="iv-begin"
          @click=${() => this.begin()}
        >
          ${unfinished ? t('Start over') : t('Start the interview')}
        </button>
        ${
          unfinished
            ? html`<button
                class="btn btn--go"
                data-testid="iv-resume"
                @click=${() => this.resume(unfinished)}
              >
                ${t('Continue where you stopped')}
              </button>`
            : nothing
        }
      </footer>
    </section>`;
  }

  private renderClarify(): TemplateResult {
    const { questions, picks } = this.interview;
    const left = picks - this.asked.length;
    if (this.mustWrite('clarify')) {
      return html`<section class="panel iv-card">
        <blockquote class="iv-say">${this.interview.prompt}</blockquote>
        <h2>${t('What do you ask first?')}</h2>
        ${this.renderDraft('clarify')}
      </section>`;
    }
    return html`<section class="panel iv-card">
      <blockquote class="iv-say">${this.interview.prompt}</blockquote>
      <h2>${t('What do you ask first?')}</h2>
      ${this.renderWritten('clarify')}
      <p>${t('You have time for {picks} questions. {left} left.', { picks, left })}</p>
      <div class="iv-questions">
        ${shuffled(questions, this.seed).map((q) => {
          const asked = this.asked.includes(q.id);
          return html`<button
            class="btn ${asked ? 'is-asked' : ''}"
            data-id=${q.id}
            ?disabled=${asked || left === 0}
            @click=${() => {
              this.asked = [...this.asked, q.id];
              sound.play('link');
            }}
          >
            <span>${q.ask}</span>
            ${asked ? html`<em role="status">${q.reply}</em>` : nothing}
          </button>`;
        })}
      </div>
      <footer>
        <button
          class="btn btn--go"
          data-testid="iv-next"
          ?disabled=${left > 0}
          @click=${() => this.go('estimate')}
        >
          ${t('Do the maths')}
        </button>
      </footer>
    </section>`;
  }

  private renderEstimate(): TemplateResult {
    const { estimates } = this.interview;
    const estimate = estimates[this.position]!;
    const guess = this.estimates[estimate.id];
    const blind = estimate.blindPrompt;
    const prompt = blind && !this.asked.includes(blind.without) ? blind.prompt : estimate.prompt;
    const rating = guess === undefined ? null : rateEstimate(guess, estimate);
    const last = this.position === estimates.length - 1;
    return html`<section class="panel iv-card">
      <span class="eyebrow"
        >${t('Estimate {position} of {estimates}', { position: this.position + 1, estimates: estimates.length })}</span
      >
      <h2>${prompt}</h2>
      <p class="quiet">${t('Round freely. Only the order of magnitude matters.')}</p>
      <form
        class="iv-estimate"
        @submit=${(e: SubmitEvent) => {
          e.preventDefault();
          const value = Number(new FormData(e.target as HTMLFormElement).get('guess'));
          if (value > 0) this.estimates = { ...this.estimates, [estimate.id]: value };
        }}
      >
        ${keyed(
          estimate.id,
          html`<input
            name="guess"
            type="number"
            min="0"
            step="any"
            required
            autocomplete="off"
            aria-label=${t(estimate.unit)}
            ?disabled=${guess !== undefined}
          />`,
        )}
        <span>${t(estimate.unit)}</span>
        ${guess === undefined ? html`<button class="btn">${t('Answer')}</button>` : nothing}
      </form>
      ${
        rating
          ? html`<p class="iv-reply iv-reply--${rating}" role="status">
              <strong
                >${guess === estimate.answer ? t('Exactly.') : { strong: t('Close enough.'), fair: t('Off, but usable.'), weak: t('Too far off.') }[rating]}</strong
              >
              ${estimate.working}
            </p>`
          : nothing
      }
      <footer>
        <button
          class="btn btn--go"
          data-testid="iv-next"
          ?disabled=${guess === undefined}
          @click=${() => (last ? this.go('decide') : this.position++)}
        >
          ${last ? t('Make the big decisions') : t('Next estimate')}
        </button>
      </footer>
    </section>`;
  }

  /** One question at a time; the reaction explains the trade-off just made. */
  private renderQuestions(
    items: readonly (Decision & { context?: string })[],
    finish: string,
    onFinish: () => void,
  ): TemplateResult {
    const item = items[this.position]!;
    const choice = this.choices[item.id];
    const last = this.position === items.length - 1;
    return html`<section class="panel iv-card">
      <span class="eyebrow"
        >${t('Question {position} of {items}', { position: this.position + 1, items: items.length })}</span
      >
      ${item.context ? html`<p>${item.context}</p>` : nothing}
      <h2>${item.question}</h2>
      ${
        this.mustWrite(item.id)
          ? this.renderDraft(item.id)
          : html`${this.renderWritten(item.id)}
              <div class="iv-questions">
                ${shuffled(item.options, this.seed + this.position).map((option) => this.renderOption(item.id, option, choice))}
              </div>`
      }
      <footer>
        <button
          class="btn btn--go"
          data-testid="iv-next"
          ?disabled=${choice === undefined}
          @click=${() => (last ? onFinish() : this.position++)}
        >
          ${last ? finish : t('Next question')}
        </button>
      </footer>
    </section>`;
  }

  private mustWrite(id: string): boolean {
    return this.strict && this.drafts[id] === undefined;
  }

  private renderDraft(id: string): TemplateResult {
    return html`<form
      class="iv-draft"
      @submit=${(e: SubmitEvent) => {
        e.preventDefault();
        const text = String(new FormData(e.target as HTMLFormElement).get('draft')).trim();
        if (text) this.drafts = { ...this.drafts, [id]: text };
      }}
    >
      ${keyed(id, html`<textarea name="draft" rows="3" required aria-label=${t('Your answer')}></textarea>`)}
      <button class="btn">${t('Show the options')}</button>
    </form>`;
  }

  /** The player's own words stay in view, to compare with the options. */
  private renderWritten(id: string): TemplateResult | typeof nothing {
    return this.strict
      ? html`<p class="quiet">${t('You wrote: {words}', { words: this.drafts[id] ?? '' })}</p>`
      : nothing;
  }

  /** On a small screen, what we answer may be below what they touched. */
  private async showReply(): Promise<void> {
    await this.updateComplete;
    this.querySelector('.iv-reply')?.scrollIntoView({ block: 'nearest' });
  }

  /** The steps of one request, to be put in order. A wrong one is refused at once. */
  private renderTrace(): TemplateResult {
    const { trace } = this.interview;
    const { prompt } = trace;
    const steps = trace.steps.flat();
    const done = this.traced.length === steps.length;
    const left = shuffled(steps, this.seed).filter((step) => !this.traced.includes(step));
    const rating = rateTrace(this.slips);
    return html`<section class="panel iv-card">
      <span class="eyebrow">${t('Trace a request')}</span>
      <h2>${prompt}</h2>
      <p>
        ${this.traced.length === 0 ? t('What happens, in which order? Choose the first step.') : t('What happens, in which order? Choose the next step.')}
      </p>
      <ol class="iv-trace">
        ${this.traced.map((step) => html`<li>${step}</li>`)}
      </ol>
      <div class="iv-questions">
        ${left.map(
          (step) =>
            html`<button
              class="btn"
              data-step=${steps.indexOf(step)}
              @click=${() => {
                const right = nextSteps(trace, this.traced.length).includes(step);
                if (right) this.traced = [...this.traced, step];
                else this.slips++;
                this.wrong = right ? null : step;
                sound.play(right ? 'link' : 'denied');
                void this.showReply();
              }}
            >
              ${step}
            </button>`,
        )}
      </div>
      ${
        this.wrong
          ? html`<p class="iv-reply iv-reply--weak" role="status">
              ${t('Not yet. Something else has to happen before “{wrong}”.', { wrong: this.wrong })}
            </p>`
          : nothing
      }
      ${
        done
          ? html`<p class="iv-reply iv-reply--${rating}" role="status">
              <strong
                >${{ strong: t('You know this path.'), fair: t('Nearly.'), weak: t('Go through it once more.') }[rating]}</strong
              >
              ${t('Say it aloud as one story: interviewers often ask for exactly this.')}
            </p>`
          : nothing
      }
      <footer>
        <button
          class="btn btn--go"
          data-testid="iv-next"
          ?disabled=${!done}
          @click=${() => this.go('consequences')}
        >
          ${t('See what follows')}
        </button>
      </footer>
    </section>`;
  }

  private renderOption(question: string, option: Option, choice: string | undefined) {
    const picked = choice === option.id;
    return html`<button
      class="btn ${picked ? `is-asked iv-reply--${option.verdict}` : ''}"
      data-id=${option.id}
      ?disabled=${choice !== undefined}
      @click=${() => {
        this.choices = { ...this.choices, [question]: option.id };
        sound.play('link');
      }}
    >
      <span>${option.label}</span>
      ${picked ? html`<em role="status">${option.reply}</em>` : nothing}
    </button>`;
  }

  /** Links each answer to what the load test will do because of it. */
  private renderConsequences(): TemplateResult {
    const changes = consequences(this.interview, this.answers);
    const { waves } = this.interview.loadTest;
    return html`<section class="panel iv-card">
      <h2>${t('What your answers changed')}</h2>
      ${
        changes.length > 0
          ? html`<ul class="iv-changes">
              ${changes.map((change) => html`<li>${change}</li>`)}
            </ul>`
          : html`<p>
              ${t('No bad surprise: nothing you said costs you money, or brings more traffic.')}
            </p>`
      }
      <p>
        ${t('Next, a load test in {waves} phases, on a small board: each dot stands for many requests. Your region has two zones, A and B. One of them may fail, and by Murphy’s law it will be the one you rely on most.', { waves: waves.length })}
      </p>
      <footer>
        <button class="btn btn--go" data-testid="iv-board" @click=${() => this.startBuild()}>
          ${t('Go to the whiteboard')}
        </button>
      </footer>
    </section>`;
  }

  private renderDefend(): TemplateResult {
    const report = this.first!;
    const questions = followUpsFor(this.interview, report, this.answers);
    const answered = questions.every((q) => this.choices[q.id] !== undefined);
    if (answered && this.position >= questions.length) return this.renderRepairOffer(report);
    return html`${this.renderVerdict(report)}
    ${this.renderQuestions(questions, t('Continue'), () => (this.position = questions.length))}`;
  }

  private renderVerdict(report: RunReport): TemplateResult {
    const waves = this.lastRun!.level.waves;
    return html`<p class="notice ${report.survived ? 'notice--ok' : ''}" role="status">
        <strong>${report.survived ? t('Your design held.') : t('Your design went down.')}</strong>
        ${t('{availability}% of requests answered, {wavesCleared} of {waves} phases survived.', { availability: decimal(report.availability * 100, 2), wavesCleared: report.wavesCleared, waves: waves.length })}
        ${this.renderSurprises()}
      </p>
      ${report.survived || this.position > 0 ? nothing : this.renderPeaks()}`;
  }

  /** What nobody had announced. It was over in seconds, so it is told again here. */
  private renderSurprises(): string {
    const { level, waveIndex, waveTick, phase } = this.lastRun!;
    const met = level.waves.flatMap(({ incidents = [] }, index) =>
      incidents.filter(
        ({ at }) =>
          index < waveIndex ||
          phase === 'won' ||
          (index === waveIndex && at * TICKS_PER_SECOND <= waveTick),
      ),
    );
    const names = [...new Set(met.map(describeIncident))];
    return names.length === 0
      ? ''
      : t('What nobody had told you: {surprises}.', { surprises: names.join(', ') });
  }

  /** The figures of the test. What they mean is for the candidate to say. */
  private renderPeaks(): TemplateResult {
    const { wave, loads } = postMortem(this.lastRun!);
    return html`<section class="panel iv-card" data-testid="iv-peaks">
      <h2>${t('It stopped in “{wave}”', { wave })}</h2>
      ${peaks(loads)}
    </section>`;
  }

  private renderRepairOffer(report: RunReport): TemplateResult {
    const { cause, loads } = postMortem(this.lastRun!);
    // After a defeat, what broke first. What to do about it is the question of this page.
    const diagnosis = report.survived
      ? report.bottleneck &&
        t('The main bottleneck was the {label}.', {
          label: inSentence(COMPONENTS[report.bottleneck].label),
        })
      : cause?.title;
    return html`<section class="panel iv-card">
      <h2>${report.survived ? t('Would you change anything?') : t('Now fix it')}</h2>
      ${diagnosis ? html`<p><b data-testid="iv-diagnosis">${diagnosis}</b></p>` : nothing}
      ${report.survived ? nothing : peaks(loads)}
      <p>
        ${t('You get your board back and some extra money, and the test goes on from the phase that stopped it, or from the last one. In a real interview, improving your own design is often worth more than getting it right first time.')}
      </p>
      <footer>
        <button
          class="btn ${report.survived ? 'btn--go' : ''}"
          data-testid="iv-skip"
          @click=${() => this.go('score')}
        >
          ${t('Go to the scorecard')}
        </button>
        <button
          class="btn ${report.survived ? '' : 'btn--go'}"
          data-testid="iv-repair"
          @click=${() => this.startRepair()}
        >
          ${t('Back to the board')}
        </button>
      </footer>
    </section>`;
  }

  private renderScore(): TemplateResult {
    const card = score(this.interview, this.answers, this.first!, this.rerun);
    const { covered, act, id } = this.interview;
    const following = INTERVIEWS[INTERVIEWS.findIndex((other) => other.id === id) + 1];
    // On the campaign road, the cases of the next act wait for its levels.
    const next = covered && following?.act !== act ? undefined : following;
    const road = covered ? '/campaign' : '';
    return html`<section class="panel iv-card">
        <span class="eyebrow">${t('Scorecard')}</span>
        <h2 class="iv-verdict" data-testid="iv-verdict">
          ${card.verdict} <span class="mono">${card.total} / ${card.outOf}</span>
        </h2>
        ${card.blank ? html`<p>${t('Enough points for a pass, but none for “{area}”. Interviewers worry more about one blank area than about several average ones.', { area: card.blank })}</p>` : nothing}
        ${
          this.timed
            ? html`<p class="quiet">
                ${this.secondsLeft >= 0 ? t('Finished within the time.') : t('You ran over time.')}
              </p>`
            : nothing
        }
        <ul class="iv-scores">
          ${card.scores.map(
            (s) =>
              html`<li>
                <strong>${s.area}</strong>
                <span
                  class="iv-pips"
                  aria-label=${t('{points} of {max}', { points: s.points, max: MAX_POINTS })}
                >
                  ${Array.from({ length: MAX_POINTS }, (_, i) => html`<i class=${i < s.points ? 'is-on' : ''}></i>`)}
                </span>
                <div>
                  ${s.notes.length > 0 ? s.notes.map((note) => html`<p>${note}</p>`) : html`<p class="quiet">${t('Nothing important missed.')}</p>`}
                </div>
              </li>`,
          )}
        </ul>
      </section>
      ${this.renderReview(card)} ${this.renderDrafts()} ${this.renderPitch()}
      ${this.renderPractice(card)}
      <section class="iv-refs">
        <h2>${t('Designs that would pass')}</h2>
        ${this.interview.references.map((r) => {
          const other = departure(this.interview, this.answers, r);
          return html`<article class="panel">
            <h3>${r.name}</h3>
            ${chain(r.path)} ${r.background ? chain(r.background, t('On the side')) : nothing}
            <p>${r.text}</p>
            <p><strong>${t('Choose it when')}</strong> ${r.when}</p>
            ${
              other
                ? html`<p class="quiet">
                    ${t('Another road than yours: you said “{said}”, and this one has no {parts}.', { said: other.said, parts: listOf(other.parts, 'or') })}
                  </p>`
                : nothing
            }
          </article>`;
        })}
      </section>
      <footer class="iv-end">
        <a class="btn" href="#/campaign">${t('Campaign map')}</a>
        <button class="btn" @click=${() => this.restart()}>
          ${icon('retry', 16)} ${t('Try again')}
        </button>
        ${
          next
            ? html`<a class="btn btn--go" href="#/interview/${next.id}${road}"
                >${t('Next: {title}', { title: next.title })}</a
              >`
            : nothing
        }
      </footer>`;
  }

  /** Strict mode: the player's own words beside a strong answer, for them to judge. */
  private renderDrafts(): TemplateResult | typeof nothing {
    const items = [
      this.interview.api,
      ...askedOf(this.interview, this.answers, this.first!),
    ].filter(({ id }) => this.drafts[id]);
    if (items.length === 0) return nothing;
    return html`<section class="panel iv-card" data-testid="iv-drafts">
      <h2>${t('In your own words')}</h2>
      <p class="quiet">
        ${t('Nobody grades these but you. Would an interviewer hear the same idea?')}
      </p>
      <ul class="iv-review">
        ${items.map(({ id, question, options }) => {
          const best = options.find((o) => o.verdict === 'strong')!;
          return html`<li>
            <strong>${question}</strong>
            <p>${t('You wrote: {words}', { words: this.drafts[id] ?? '' })}</p>
            <p class="iv-better"><b>${t('Strong:')}</b> ${best.label}. ${best.reply}</p>
          </li>`;
        })}
      </ul>
    </section>`;
  }

  private renderReview({ review }: Scorecard): TemplateResult | typeof nothing {
    if (review.length === 0) return nothing;
    return html`<section class="panel iv-card">
      <h2>${t('Answers to revisit')}</h2>
      <ul class="iv-review">
        ${review.map(
          (r) =>
            html`<li>
              <strong>${r.question}</strong>
              <p>${t('You said: {said}.', { said: r.said })}</p>
              <p>${r.reply}</p>
              <p class="iv-better"><b>${t('Stronger:')}</b> ${r.better}.</p>
            </li>`,
        )}
      </ul>
    </section>`;
  }

  /** Where to go next: levels that teach what cost points, then the next case. */
  private renderPractice(card: Scorecard): TemplateResult {
    const share = card.total / card.outOf;
    return html`<section class="panel iv-card">
      <h2>${share >= 0.8 ? t('Keep it fresh') : t('Practise before you try again')}</h2>
      <p>${t('These levels cover what this case is about.')}</p>
      <ul class="iv-practice">
        ${this.interview.practice
          .map((id) => levelById(id)!)
          .map(
            (level) =>
              html`<li>
                <a class="btn" href="#/level/${level.id}">
                  <strong>${level.title}</strong> ${level.concept}
                </a>
              </li>`,
          )}
      </ul>
    </section>`;
  }

  private renderPitch(): TemplateResult {
    return html`<section class="panel iv-card">
      <h2>${t('Say it out loud')}</h2>
      <p>
        ${t('Justify your design in three or four sentences, as you would to an interviewer. Then compare with a strong answer. This part is not scored.')}
      </p>
      <textarea rows="4" aria-label=${t('Your justification')}></textarea>
      ${
        this.pitchShown
          ? html`<blockquote class="iv-say">${this.interview.pitch}</blockquote>`
          : html`<button class="btn" @click=${() => (this.pitchShown = true)}>
              ${t('Show a strong answer')}
            </button>`
      }
    </section>`;
  }

  private restart(): void {
    this.asked = [];
    this.estimates = {};
    this.choices = {};
    this.traced = [];
    this.slips = 0;
    this.wrong = null;
    this.drafts = {};
    this.first = this.rerun = this.lastRun = null;
    this.pitchShown = false;
    this.seed = newSeed();
    this.secondsLeft = CLOCK_MINUTES * 60;
    this.go('intro');
  }
}

const newSeed = () => 1 + Math.floor(Math.random() * 1e6);

function chain(kinds: readonly ComponentKind[], label?: string): TemplateResult {
  return html`<ol class="iv-chain">
    ${label ? html`<li class="quiet">${label}</li>` : nothing}
    ${kinds.map((kind) => html`<li>${chip(kind, 18)} ${COMPONENTS[kind].label}</li>`)}
  </ol>`;
}
