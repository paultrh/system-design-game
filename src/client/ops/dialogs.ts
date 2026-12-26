import { decimal, inSentence, percentage, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { postMortem } from '../../core/ops/post-mortem';
import { COMPONENTS } from '../../core/ops/components';
import { interviewsOf } from '../../core/interview';
import { budgetToKeep } from '../../core/ops/outcome';
import { DIFFICULTY } from '../../core/ops/difficulty';
import type { Difficulty } from '../../core/ops/types';
import type { Lesson, Quiz, Scenario } from '../../core/ops/level';
import { ACTS } from '../../core/ops/levels';
import type { OpsSim } from '../../core/ops/sim';
import { TRAFFIC } from '../../core/ops/traffic';
import { shuffled } from '../../core/shared/rng';
import type { FailReason } from '../../core/ops/types';
import { money, percent } from '../ui/format';
import { icon } from '../ui/icons';
import { chip } from '../ui/chip';
import { cloudMark } from '../ui/cloud';
import { cloudNote, describeChallenge, trafficMark } from './panels';

/** Early levels explain the solution up front. Later ones let the player look for it. */
const GUIDED_ACTS = ACTS.slice(0, 2);
const guided = (level: Lesson) => GUIDED_ACTS.includes(level.act);

/** Just enough to start playing. The rest waits behind one line, for those who like to read first. */
export function briefing(
  level: Lesson,
  played: Scenario,
  difficulty: Difficulty,
  sizing: Pick<Asked, 'answered' | 'answer'>,
  onStart: () => void,
  /** Set when this level was left before its end. */
  onResume: (() => void) | null,
): TemplateResult {
  const { clue, story } = level;
  return html`<article class="brief brief--start">
    <header>
      <span class="eyebrow">${level.company}</span>
      <h1>${level.title}</h1>
    </header>
    ${story ? html`<p>${story}</p>` : nothing} ${newParts(level)}
    ${clue && !guided(level) ? html`<p class="brief__clue">${clue}</p>` : nothing}
    ${
      difficulty === 'normal'
        ? nothing
        : html`<p class="brief__rules">
            <strong>${DIFFICULTY[difficulty].label}.</strong> ${DIFFICULTY[difficulty].summary}
          </p>`
    }
    <ol class="goals" aria-label=${t('Goals')}>
      <li>${icon('star', 16)} ${t('Survive {waves} waves', { waves: level.waves.length })}</li>
      <li>
        ${icon('star', 16)}
        ${t('Keep {share}% of your error budget', { share: budgetToKeep(played) * 100 })}
      </li>
      <li>${icon('star', 16)} ${describeChallenge(played.challenge)}</li>
    </ol>
    ${background(level, sizing)}
    <footer>
      ${
        onResume
          ? html`<button class="btn" data-testid="begin" @click=${onStart}>
                ${t('Start over')}
              </button>
              <button
                class="btn btn--go btn--play"
                data-testid="resume"
                autofocus
                @click=${onResume}
              >
                ${icon('play', 20)} ${t('Continue')}
              </button>`
          : html`<button
              class="btn btn--go btn--play"
              data-testid="begin"
              autofocus
              @click=${onStart}
            >
              ${icon('play', 20)} ${t('Play')}
            </button>`
      }
    </footer>
  </article>`;
}

/** What the level teaches, one line each. */
function newParts({ introduces, revisits = [], roles }: Lesson): TemplateResult | typeof nothing {
  // Next to a new part, an old one with a new use can wait for “Learn more”.
  const taught = introduces.length > 0 ? introduces : revisits;
  if (taught.length === 0) return nothing;
  return html`<ul class="cast" data-testid="new-parts">
    ${taught.map(
      (kind) =>
        html`<li>
          ${chip(kind, 24)}
          <p>
            <strong>${COMPONENTS[kind].label}</strong>
            <span class="tag">${introduces.includes(kind) ? t('New') : t('New use')}</span><br />
            ${roles?.[kind] ?? COMPONENTS[kind].tagline}
          </p>
        </li>`,
    )}
  </ul>`;
}

/** The lesson, the parts, the traffic and the numbers. */
function background(
  level: Lesson,
  sizing: Pick<Asked, 'answered' | 'answer'>,
): TemplateResult | typeof nothing {
  const { bargain, concept, estimate, lesson, requests: asked } = level;
  if (!lesson && !estimate && !asked && !bargain) return nothing;
  return html`<details class="brief__more" data-testid="learn-more">
    <summary>
      ${guided(level) ? t('Learn more') : t('Learn more (it gives the approach away)')}
    </summary>
    ${
      lesson
        ? html`<section class="lesson">
            <h2>${concept}</h2>
            ${paragraphs(lesson)}
          </section>`
        : nothing
    }
    ${cast(level)} ${deal(level)} ${requests(level)}
    ${
      estimate
        ? quiz(estimate, {
            title: t('Do the numbers'),
            order: [...estimate.options.keys()],
            ...sizing,
          })
        : nothing
    }
  </details>`;
}

const paragraphs = (text: string): TemplateResult[] =>
  text.split('\n\n').map((part) => html`<p>${part}</p>`);

/** The parts of this story: the new ones first, then those on the board already. */
function cast(level: Lesson): TemplateResult | typeof nothing {
  const taught = [...level.introduces, ...(level.revisits ?? [])];
  const onBoard = (level.prebuilt?.nodes ?? []).map(({ kind }) => kind);
  const kinds = [...new Set([...taught, ...onBoard])];
  if (kinds.length === 0) return nothing;
  return html`<section>
    <h2>${t('Who does what')}</h2>
    <ul class="cast" data-testid="cast">
      ${kinds.map(
        (kind) =>
          html`<li>
            ${chip(kind, 24)}
            <div>
              <strong>${COMPONENTS[kind].label}</strong>
              ${
                level.introduces.includes(kind)
                  ? html`<span class="tag">${t('New')}</span>`
                  : taught.includes(kind)
                    ? html`<span class="tag">${t('New use')}</span>`
                    : nothing
              }
              <p>${level.roles?.[kind] ?? COMPONENTS[kind].tagline}</p>
              ${level.cloudless || !taught.includes(kind) ? nothing : cloudNote(kind)}
            </div>
          </li>`,
      )}
    </ul>
  </section>`;
}

/** What you hand over, and what you do not. */
function deal({ bargain }: Lesson): TemplateResult | typeof nothing {
  if (!bargain) return nothing;
  const side = (title: string, jobs: readonly string[]) =>
    html`<div>
      <h3>${title}</h3>
      <ul>
        ${jobs.map((job) => html`<li>${job}</li>`)}
      </ul>
    </div>`;
  return html`<section data-testid="bargain">
    <h2>${cloudMark()} ${t('What the cloud does for you')}</h2>
    <div class="bargain">
      ${side(t('Your provider'), bargain.theirs)} ${side(t('Still you'), bargain.yours)}
    </div>
  </section>`;
}

/** What people ask of the system, in the order in which they start. */
function requests({ requests, waves }: Lesson): TemplateResult | typeof nothing {
  if (!requests) return nothing;
  const kinds = [...new Set(waves.flatMap(({ spawns }) => spawns.map(({ kind }) => kind)))];
  return html`<section>
    <h2>${t('What they ask for')}</h2>
    <ul class="cast" data-testid="requests">
      ${kinds.map(
        (kind) =>
          html`<li>
            ${trafficMark(kind)}
            <div>
              <strong>${TRAFFIC[kind].label}</strong>
              <p>${requests[kind] ?? TRAFFIC[kind].description}</p>
            </div>
          </li>`,
      )}
    </ul>
  </section>`;
}

/** Why the other idea on sale would not have worked. */
function whyNot({ tempting }: Lesson): TemplateResult | typeof nothing {
  if (!tempting) return nothing;
  const part = inSentence(COMPONENTS[tempting.kind].label);
  return html`<section class="lesson">
    <h2>${t('And why not: {part}?', { part })}</h2>
    <p>${tempting.why}</p>
  </section>`;
}

const FAILURE_TEXT: Record<FailReason, string> = {
  timeout: t('gave up waiting (504)'),
  overload: t('were refused by a full component (503)'),
  down: t('hit a component that was down (502)'),
  noroute: t('had nowhere to go (404)'),
  crash: t('were lost in a crash (500)'),
  unfinished: t('were accepted, and still waited in a queue at the end'),
  lost: t('were confirmed, then lost with the database that held them'),
  refused: t('were asked to come back later (503)'),
};

export interface DebriefActions {
  retry(): void;
  /** Plays the lost wave again, with the same board. */
  rewind(): void;
  /** The next difficulty, for those who won. */
  harder: { label: string; play(): void } | null;
  next: (() => void) | null;
  menu(): void;
  menuLabel: string;
  answer(option: number): void;
  /** Opens the solution, for levels that have one. */
  solution: (() => void) | null;
  /** The solution was playing, not the player. */
  isShow: boolean;
  /** No other level follows in this act. */
  endOfAct: boolean;
}

export function debrief(
  level: Lesson,
  sim: OpsSim,
  answered: number | null,
  actions: DebriefActions,
): TemplateResult {
  const won = sim.phase === 'won';
  return html`<article class="brief">
    <header>
      <span class="eyebrow"
        >${actions.isShow ? t('The solution, played for you: no stars') : t('Post-mortem: {title}', { title: level.title })}</span
      >
      <h1>${won ? t('Still standing') : defeat(sim).title}</h1>
      ${won ? starsWon(sim) : explained(level, sim)}
    </header>
    <dl class="facts facts--wide">
      ${figures(sim).map(
        ([name, value]) =>
          html`<div>
            <dt>${name}</dt>
            <dd>${value}</dd>
          </div>`,
      )}
    </dl>
    ${
      actions.solution
        ? html`<button class="btn" data-testid="see-solution" @click=${actions.solution}>
            ${icon('help', 16)} ${won ? t('Compare with our solution') : t('See a solution')}
          </button>`
        : nothing
    }
    ${won ? learnt(level, sim, answered, actions) : nothing} ${wayOn(won, actions)}
  </article>`;
}

/** Why the wave was lost, in a title and a sentence. */
function defeat({ totals, errorBudget, level, diary }: OpsSim): { title: string; reason: string } {
  // There was budget left, but some requests could not reach their data.
  if (errorBudget > 0)
    return {
      title: t('Data out of reach'),
      reason: t('Most requests were answered, but some had no way at all to the data they needed.'),
    };
  const title = totals.breaches * 6 > level.errorBudget ? t('Breached') : t('Error budget spent');
  if (diary.late > diary.failed)
    return {
      title,
      reason: t('What cost most was faraway users who waited too long for files.'),
    };
  const [worst] = (Object.entries(totals.failures) as [FailReason, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  return {
    title,
    reason: worst
      ? t('Most failed requests {reason}.', { reason: FAILURE_TEXT[worst[0]] })
      : t('Attackers reached your data.'),
  };
}

function explained(level: Lesson, sim: OpsSim): TemplateResult {
  return html`<p>${defeat(sim).reason}</p>
    ${whatBroke(sim)}
    ${
      level.lesson
        ? html`<details class="lesson">
            <summary>${t('Show me the approach')}</summary>
            ${paragraphs(level.lesson)}
          </details>`
        : nothing
    }`;
}

function starsWon(sim: OpsSim): TemplateResult {
  const stars = sim.stars();
  return html`<div class="stars" aria-label=${t('{count} of 3 stars', { count: stars.count })}>
    ${[
      [t('Survived'), stars.survived],
      [t('{share}% of budget left', { share: budgetToKeep(sim.level) * 100 }), stars.healthy],
      [describeChallenge(sim.level.challenge), stars.challenge],
    ].map(
      ([label, earned]) =>
        html`<div class=${earned ? 'is-earned' : ''}>
          ${icon('star', 34)}<span>${label}</span>
        </div>`,
    )}
  </div>`;
}

function figures({ totals, availability, sources }: OpsSim): [name: string, value: string][] {
  const { refused } = totals.failures;
  const found: [string, string][] = [
    [t('Availability'), percent(availability)],
    [t('Answered'), decimal(totals.success)],
    [t('Failed'), decimal(totals.failed - refused)],
  ];
  if (refused > 0) found.push([t('Asked to return'), decimal(refused)]);
  if (sources.length > 1) found.push([t('Late files'), decimal(totals.slow)]);
  found.push(
    [t('Attacks stopped'), decimal(totals.blocked)],
    [t('Breaches'), decimal(totals.breaches)],
    [t('Board cost'), money(totals.peakCost)],
  );
  return found;
}

/** For those who won: the idea behind the level, and a question about it. */
function learnt(
  level: Lesson,
  sim: OpsSim,
  answered: number | null,
  actions: DebriefActions,
): TemplateResult {
  return html`${
    guided(level) || !level.lesson
      ? nothing
      : html`<section class="lesson">
          <h2>${level.concept}</h2>
          ${paragraphs(level.lesson)}
        </section>`
  }
  ${whyNot(level)}
  ${
    level.debrief.length > 0
      ? html`<section class="lesson">
          <h2>${t('In the real world')}</h2>
          <ul>
            ${level.debrief.map((line) => html`<li>${line}</li>`)}
          </ul>
        </section>`
      : nothing
  }
  ${
    level.quiz
      ? quiz(level.quiz, {
          title: t('Design review'),
          order: shuffled([...level.quiz.options.keys()], sim.seed),
          answered,
          answer: actions.answer,
        })
      : nothing
  }
  ${actions.endOfAct ? newCases(level) : nothing}`;
}

function wayOn(won: boolean, actions: DebriefActions): TemplateResult {
  return html`<footer>
    <button class="btn" @click=${actions.menu}>${actions.menuLabel}</button>
    <button class="btn" @click=${actions.retry}>
      ${actions.isShow ? t('My turn') : won ? html`${icon('retry', 16)} ${t('Replay')}` : t('Start over')}
    </button>
    ${
      won
        ? nothing
        : html`<button class="btn btn--go" autofocus data-testid="rewind" @click=${actions.rewind}>
            ${icon('retry', 16)} ${t('Fix it and retry this wave')}
          </button>`
    }
    ${
      won && actions.harder
        ? html`<button class="btn" data-testid="harder" @click=${actions.harder.play}>
            ${t('Again on {label}', { label: actions.harder.label })}
          </button>`
        : nothing
    }
    ${
      won && actions.next && !actions.isShow
        ? html`<button class="btn btn--go" data-testid="next-level" @click=${actions.next}>
            ${t('Next level')}
          </button>`
        : nothing
    }
  </footer>`;
}

/** The state of the board at the end: what an engineer would read off the dashboards. */
function whatBroke(sim: OpsSim): TemplateResult {
  const { wave, cause, loads } = postMortem(sim);
  return html`<section class="lesson" data-testid="post-mortem">
    <h2>${t('What broke during “{wave}”', { wave })}</h2>
    ${cause ? html`<p><strong>${cause.title}.</strong> ${cause.advice}</p>` : nothing}
    <p class="quiet">
      ${t('At their fullest: {loads}.', { loads: loads.map(({ name, load }) => t('{name} at {load}', { name, load: percentage(load) })).join(', ') })}
    </p>
  </section>`;
}

/** After the last level of an act: the questions the player is now ready for. */
function newCases(level: Lesson): TemplateResult | typeof nothing {
  const cases = interviewsOf(ACTS.indexOf(level.act) + 1);
  if (cases.length === 0) return nothing;
  return html`<section class="quiz" data-testid="new-cases">
    <h2>${t('You are ready for these interviews')}</h2>
    <p>${t('They use the parts you met in this act.')}</p>
    <div class="quiz__options">
      ${cases.map((c) => html`<a class="btn" href="#/interview/${c.id}">${c.title}</a>`)}
    </div>
  </section>`;
}

interface Asked {
  title: string;
  /** Where each option stands. */
  order: readonly number[];
  answered: number | null;
  answer(option: number): void;
}

function quiz(q: Quiz, { title, order, answered, answer }: Asked): TemplateResult {
  return html`<section class="quiz">
    <h2>${title}</h2>
    <p>${q.question}</p>
    <div class="quiz__options">
      ${order.map((i) => {
        const state =
          answered === null ? '' : i === q.answer ? 'is-right' : i === answered ? 'is-wrong' : '';
        return html`<button
          class="btn ${state}"
          ?disabled=${answered !== null}
          @click=${() => answer(i)}
        >
          ${q.options[i]}
        </button>`;
      })}
    </div>
    ${
      answered === null
        ? nothing
        : html`<p class="quiz__why" role="status">
            <strong>${answered === q.answer ? t('Right.') : t('Not quite.')}</strong>
            ${q.explanation}
          </p>`
    }
  </section>`;
}
