import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS, slotsOf } from '../../core/ops/components';
import {
  CALL_WORTH,
  GRADES,
  gradeOf,
  hasSpareServer,
  nextGrade,
  stageOf,
} from '../../core/ops/reward';
import type { Grade, Targets } from '../../core/ops/reward';
import type { Level } from '../../core/ops/level';
import type { OpsSim } from '../../core/ops/sim';
import { percentage, t } from '../../core/shared/i18n';
import { money } from '../ui/format';
import { icon } from '../ui/icons';
import '../ui/count-up';

/** What a win was worth: the price of the board, and what the company gained from it. */
export interface Reward {
  cost: number;
  targets: Targets;
  /** `null` when too much of the error budget was spent for the price to count. */
  grade: Grade | null;
  /** The least that this level had cost before, if it was won before. */
  record: number | undefined;
  /** Waves that the player made a call about, and how many of those were right. */
  /** `last`: what became of the call of the last wave, if there was one. */
  calls: { made: number; right: number; last: string };
  /** Value of the company, before and after. */
  before: number;
  after: number;
}

export const gradeBadge = (grade: Grade, look = ''): TemplateResult =>
  html`<b class="grade grade--${grade} ${look}">${grade}</b>`;

/** Below this load, a part had little to do, even in the last wave. */
const IDLE = 0.5;
/** So far under the price of an S, the player has found something that we did not. */
const BEATEN = 0.93;

export function rewardCard(sim: OpsSim, reward: Reward): TemplateResult {
  const { cost, targets, grade, record, calls, before, after } = reward;
  const hasSpare = hasSpareServer(sim);
  const next = nextGrade(cost, targets, hasSpare);
  const isBeaten = grade === 'S' && cost <= targets.S * BEATEN;
  const isRecord = grade !== null && record !== undefined && cost < record;
  return html`<section class="reward" data-testid="reward">
    ${
      grade
        ? isBeaten
          ? html`<b class="grade grade--S grade--stamp grade--beaten">S+</b>`
          : gradeBadge(grade, 'grade--stamp')
        : html`<b class="grade grade--stamp grade--none" aria-hidden="true">–</b>`
    }
    <div class="reward__price">
      <h2>
        ${t('Your board cost {money}', { money: money(cost) })}
        ${isRecord ? html`<span class="tag tag--record">${t('New record')}</span>` : nothing}
      </h2>
      ${scale(targets, gradeOf(cost, targets, hasSpare))}
      <p>
        ${
          grade === null
            ? t('Keep more of your error budget, and the price of your board earns a grade.')
            : cost <= targets.S && !hasSpare
              ? t(
                  'Cheap enough for an S, but it always keeps one server only. When that one dies, everything stops. An S keeps two.',
                )
              : next
                ? t('{grade} takes {money} or less: {rest} to save.', {
                    grade: next.grade,
                    money: money(next.upTo),
                    rest: money(cost - next.upTo),
                  })
                : isBeaten
                  ? t('{money} under the price of an S. Your design beats ours.', {
                      money: money(targets.S - cost),
                    })
                  : t(
                      'As cheap as the best designs we know. This is what good engineers are paid for.',
                    )
        }
        ${next && grade && hasSpare ? idlePart(sim) : nothing}
      </p>
      ${
        record !== undefined && !isRecord
          ? html`<p class="quiet">${t('Your record: {money}', { money: money(record) })}</p>`
          : nothing
      }
      ${
        calls.made > 0
          ? html`<p data-testid="calls">
              ${t('You called {right} of {made} waves right.', calls)}
              ${calls.right > 0 ? html`<b>+${percentage(calls.right * CALL_WORTH)}</b>` : nothing}
              ${calls.last ? html`<br /><span class="quiet">${calls.last}</span>` : nothing}
            </p>`
          : nothing
      }
    </div>
    ${companyValue(before, after)}
  </section>`;
}

/** A question rather than an order: a spare has little to do as well, and is worth its price. */
function idlePart({ nodes, diary, level }: OpsSim): string {
  const [idle] = [...nodes]
    // Load balancers and queues have always little to do, and are needed all the same. So is the lesson.
    .filter(
      (node) =>
        !['proxy', 'queue', 'origin'].includes(COMPONENTS[node.kind].role) &&
        !('introduces' in level && (level as Level).introduces.includes(node.kind)) &&
        // What came with the level cannot be done without.
        !level.given?.includes(node.kind) &&
        slotsOf(node) > 0,
    )
    .map(({ id, name }) => ({ name, load: diary.peaks.get(id) ?? 0 }))
    .sort((a, b) => a.load - b.load);
  if (!idle || idle.load > IDLE) return '';
  return t('{name} was never more than {load} busy in the last wave. A spare, or a waste?', {
    name: idle.name,
    load: percentage(idle.load),
  });
}

/** Where the price stands between the grades. The cheaper, the further to the right. */
function scale(targets: Targets, now: Grade): TemplateResult {
  return html`<ol class="reward__scale" aria-label=${t('Grades')}>
    ${GRADES.map(
      (grade) =>
        html`<li class="grade--${grade} ${grade === now ? 'is-now' : ''}">
          <b>${grade}</b>
          <span class="mono">${grade === 'C' ? t('more') : `≤ ${money(targets[grade])}`}</span>
        </li>`,
    )}
  </ol>`;
}

function companyValue(before: number, after: number): TemplateResult {
  const was = stageOf(before);
  const { stage, next, progress } = stageOf(after);
  const isPromoted = stage !== was.stage;
  const from = isPromoted ? 0 : was.progress;
  return html`<div class="reward__company" style="--from:${from * 100}%; --to:${progress * 100}%">
    <p>
      <span>${t('Your company is worth')}</span>
      <strong class="mono"><count-up .from=${before} .to=${after}></count-up></strong>
      ${after > before ? html`<em class="mono">+${money(after - before)}</em>` : nothing}
    </p>
    <div class="gauge" role="presentation"><i></i></div>
    <p class="reward__stage ${isPromoted ? 'is-new' : ''}">
      <b>${isPromoted ? icon('star', 16) : nothing} ${stage.name}</b>
      ${
        next
          ? html`<span
              >${t('{stage} at {money}', { stage: next.name, money: money(next.from) })}</span
            >`
          : nothing
      }
    </p>
    ${
      before === 0
        ? html`<p class="quiet">
            ${t('Young companies raise money in rounds: first a seed, then Series A, B and C. Cheaper boards and harder modes make yours grow faster.')}
          </p>`
        : nothing
    }
  </div>`;
}
