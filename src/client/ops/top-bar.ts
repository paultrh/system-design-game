import { percentage, plain, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { DIFFICULTY } from '../../core/ops/difficulty';
import type { OpsSim } from '../../core/ops/sim';
import type { Difficulty } from '../../core/ops/types';
import { money, percent } from '../ui/format';
import { gradeOf, hasSpareServer, nextGrade } from '../../core/ops/reward';
import { shownBudget } from '../../core/ops/outcome';
import type { Targets } from '../../core/ops/reward';
import { SPEED_RANGE } from '../ui/storage';
import { icon } from '../ui/icons';
import { describeChallenge } from './panels';
import { gradeBadge } from './reward-card';

/** Speeds are powers of two, from ×0.25 to ×4. Slow motion helps to follow one request. */

interface BarState {
  paused: boolean;
  muted: boolean;
  /** Power of two: 0 is normal speed. */
  speed: number;
  difficulty: Difficulty;
  /** What the board may cost for each grade. Interviews and stages have none. */
  targets: Targets | undefined;
  /** Has the player won a level, and seen what grades are? */
  knowsGrades: boolean;
}

interface BarActions {
  leave(): void;
  playOrPause(): void;
  setSpeed(speed: number): void;
  toggleSound(): void;
  /** Opens the briefing, for levels that have one. */
  brief: (() => void) | null;
}

export function topBar(sim: OpsSim, state: BarState, actions: BarActions): TemplateResult {
  const { title, company } = sim.level;
  const { difficulty } = state;
  return html`<header class="bar">
    <button class="btn-icon" aria-label=${t('Leave')} @click=${actions.leave}>
      ${icon('back')}
    </button>
    <div class="bar__title">
      <h1>${title}</h1>
      <span class="quiet"
        >${difficulty === 'normal' ? company : `${company} (${DIFFICULTY[difficulty].label})`}</span
      >
    </div>
    ${meters(sim, state)} ${controls(sim, state, actions)}
  </header>`;
}

export function meters(
  sim: OpsSim,
  { targets, knowsGrades }: Pick<BarState, 'targets' | 'knowsGrades'>,
): TemplateResult {
  const { challenge, errorBudget } = sim.level;
  const budget = sim.errorBudget / errorBudget;
  const tone = budget > 0.6 ? 'ok' : budget > 0.3 ? 'busy' : 'danger';
  return html`<div class="meters">
    ${
      // With a price to beat, endless money is not worth a line.
      targets && sim.cash === Infinity
        ? nothing
        : html`<div class="meter ${sim.cash === Infinity ? 'meter--endless' : ''}">
            <span>${t('Cash')}</span>
            <strong class="mono" data-testid="cash">${money(sim.cash)}</strong>
          </div>`
    }
    ${targets ? priceTag(sim, targets, knowsGrades) : nothing}
    ${
      challenge.type === 'maxCost' && !targets
        ? html`<div class="meter" title=${describeChallenge(challenge)}>
            <span>${t('Board cost')}</span>
            <strong class="mono ${sim.cost > challenge.value ? 'bad' : ''}" data-testid="cost"
              >${money(sim.cost)}<small> / ${money(challenge.value)}</small></strong
            >
          </div>`
        : nothing
    }
    <div class="meter" title=${t('Share of requests answered so far')}>
      <span>${t('Availability')}</span>
      <strong class="mono" data-testid="availability">${percent(sim.availability)}</strong>
    </div>
    <div
      class="meter meter--budget"
      title=${t('How much failure you can still afford. At zero, you lose.')}
    >
      <span>${t('Error budget')} <b class="mono">${percentage(shownBudget(budget))}</b></span>
      <div class="gauge gauge--${tone}">
        <i style="width:${Math.max(0, budget) * 100}%"></i>
      </div>
    </div>
  </div>`;
}

/** What the board has cost at its most expensive, and the grade that this would earn. */
function priceTag(sim: OpsSim, targets: Targets, knowsGrades: boolean): TemplateResult {
  const { challenge } = sim.level;
  const cost = Math.max(sim.cost, sim.totals.peakCost);
  const hasSpare = hasSpareServer(sim);
  const next = nextGrade(cost, targets, hasSpare);
  const limit = challenge.type === 'maxCost' ? challenge.value : undefined;
  const goal = [
    !hasSpare && t('An S also needs a second server at all times.'),
    next && t('{grade} takes {money} or less.', { grade: next.grade, money: money(next.upTo) }),
    limit !== undefined && describeChallenge(challenge),
  ].filter(Boolean);
  return html`<div
    class="meter meter--price"
    title=${knowsGrades ? [t('Survive with a cheaper board for a better grade.'), ...goal].join(' ') : nothing}
  >
    <span>${t('Board cost')}</span>
    <strong class="mono ${limit !== undefined && cost > limit ? 'bad' : ''}" data-testid="cost"
      >${money(cost)}${limit === undefined ? nothing : html`<small> / ${money(limit)}</small>`}
      ${knowsGrades ? gradeBadge(gradeOf(cost, targets, hasSpare)) : nothing}
      ${knowsGrades && !hasSpare && cost <= targets.S ? html`<small class="meter__hint">${t('S: keep 2 servers')}</small>` : nothing}</strong
    >
  </div>`;
}

function controls(sim: OpsSim, state: BarState, actions: BarActions): TemplateResult {
  const waiting = sim.phase === 'build' || state.paused;
  return html`<div class="controls">
    <button
      class="btn-icon ${waiting ? 'is-on' : ''}"
      aria-label=${sim.phase === 'build' ? t('Start the wave') : state.paused ? t('Resume') : t('Pause')}
      title=${t('Go live, or pause: you can still build (Space)')}
      ?disabled=${sim.finished}
      @click=${actions.playOrPause}
    >
      ${icon(waiting ? 'play' : 'pause')}
    </button>
    ${speedGauge(state.speed, actions.setSpeed)}
    <button
      class="btn-icon"
      aria-label=${state.muted ? t('Unmute') : t('Mute')}
      @click=${actions.toggleSound}
    >
      ${icon(state.muted ? 'mute' : 'sound')}
    </button>
    ${
      actions.brief
        ? html`<button class="btn-icon" aria-label=${t('Briefing')} @click=${actions.brief}>
            ${icon('help')}
          </button>`
        : nothing
    }
  </div>`;
}

export function speedGauge(speed: number, onChange: (speed: number) => void): TemplateResult {
  const shown = `×${plain(Number((2 ** speed).toFixed(2)))}`;
  return html`<label
    class="speed"
    title=${t('Game speed, from ×0.25 to ×4 (− and + keys). Double-click for ×1.')}
  >
    <input
      type="range"
      min=${-SPEED_RANGE}
      max=${SPEED_RANGE}
      step="0.25"
      .value=${String(speed)}
      style="--at:${((speed + SPEED_RANGE) / (2 * SPEED_RANGE)) * 100}%"
      aria-label=${t('Game speed')}
      aria-valuetext=${shown}
      data-testid="speed"
      @input=${(event: Event) => onChange((event.target as HTMLInputElement).valueAsNumber)}
      @dblclick=${() => onChange(0)}
    />
    <output class="mono">${shown}</output>
  </label>`;
}
