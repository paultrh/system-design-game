import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import type { Level } from '../../core/ops/level';
import { ACTS, LEVELS } from '../../core/ops/levels';
import { DIFFICULTIES } from '../../core/ops/types';
import type { ComponentKind } from '../../core/ops/types';
import { cloudMark, lockedCloud } from '../ui/cloud';
import { icon } from '../ui/icons';
import type { Save } from '../ui/storage';
import { blueprint } from './blueprint';
import { GRADES, targetsOf } from '../../core/ops/reward';
import { gradeBadge } from '../ops/reward-card';
import { money } from '../ui/format';
import { gradeIn, spoken, starRow } from './map';
import type { LevelState } from './progress';

/** The chosen level: what it is about, what it adds, how it went. */
export function levelPanel(level: Level, state: LevelState, save: Save): TemplateResult {
  const number = LEVELS.indexOf(level) + 1;
  const stars = save.stars[level.id] ?? 0;
  const medal = DIFFICULTIES[save.ranks[level.id] ?? 0]!;
  return html`
    <div class="panel__picture">${blueprint(level)}</div>
    <header>
      <span class="panel__number mono">${number}</span>
      <h2>${level.title}</h2>
      ${
        state === 'done'
          ? html`<span class="panel__stars" role="img" aria-label=${spoken(state, stars, medal)}
              >${starRow(stars, 20)}</span
            >`
          : nothing
      }
    </header>
    <p class="quiet">${level.company}</p>
    <p class="panel__concept" id="concept">${level.concept}</p>
    <div class="panel__facts">
      <ul class="tags" aria-label=${t('New in this level')}>
        ${novelties(level).map((name) => html`<li>${name}</li>`)}
      </ul>
      ${
        level.earns
          ? html`<span class="panel__prize" data-testid="panel-prize">
              ${state === 'done' ? cloudMark() : lockedCloud()}
              ${t(state === 'done' ? 'Earned: {part}' : 'To earn: {part}', { part: COMPONENTS[level.earns].label })}
            </span>`
          : nothing
      }
      ${difficulty(ACTS.indexOf(level.act) + 1)}
      <span>${t('{waves} waves', { waves: level.waves.length })}</span>
      ${state === 'done' ? html`<span>${spoken(state, stars, medal)}</span>` : nothing}
    </div>
    ${state === 'done' ? bargain(level, save) : nothing}
    ${
      state === 'locked'
        ? html`<p class="panel__locked">
            ${icon('lock', 18)} ${t('Finish level {number} first', { number: number - 1 })}
          </p>`
        : html`<a
            class="btn btn--go"
            data-testid="play"
            aria-describedby="concept"
            href="#/level/${level.id}"
          >
            ${icon('play', 18)}
            <span
              >${t(state === 'done' ? 'Play level {number} again' : 'Play level {number}', { number })}</span
            >
          </a>`
    }
  `;
}

/** The best price so far, and the one to beat. */
function bargain({ id }: Level, save: Save): TemplateResult | typeof nothing {
  const targets = targetsOf(id, save.difficulty);
  if (!targets) return nothing;
  const best = save.costs[id];
  const grade = gradeIn(save, id);
  const isBest = best !== undefined && grade === GRADES.at(-1);
  return html`<p class="panel__price" data-testid="panel-price">
    ${best === undefined ? nothing : gradeBadge(grade)}
    <span
      >${best === undefined ? t('No grade yet.') : t('Your record: {money}', { money: money(best) })}
      ${isBest ? nothing : t('S takes {money} or less.', { money: money(targets.S) })}</span
    >
  </p>`;
}

/** The parts that a level adds to the toolbox, and what is special about its board. */
function novelties(level: Level): string[] {
  const label = (kind: ComponentKind) => COMPONENTS[kind].label;
  const parts = [
    ...level.introduces.map(label),
    ...(level.revisits ?? []).map((kind) => t('{label}, a new use', { label: label(kind) })),
  ];
  return [
    ...(parts.length > 0 ? parts : [t('Every part so far')]),
    ...(level.regions ? [t('{regions} world regions', { regions: level.regions.length })] : []),
    ...(level.zones ? [t('2 zones')] : []),
  ];
}

function difficulty(value: number): TemplateResult {
  const hardest = ACTS.length;
  const label = t('Difficulty {value} of {hardest}', { value, hardest });
  return html`<span class="bars" role="img" aria-label=${label} title=${label}>
    ${ACTS.map((_, i) => html`<i class=${i < value ? 'is-on' : ''}></i>`)}
  </span>`;
}
