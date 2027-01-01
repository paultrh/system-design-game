import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import type { Challenge } from '../../core/ops/level';
import { GEOGRAPHIES, LIMITS, PARTS, newWave } from '../../core/ops/stage';
import type { Rehearsal, Stage } from '../../core/ops/stage';
import { chip } from '../ui/chip';
import { percent } from '../ui/format';
import { icon } from '../ui/icons';
import { choice, numberField, textArea, textField, toggle } from './fields';
import { waveForm } from './wave-form';

/** The panels next to the board in the stage builder. */

export const TABS = {
  stage: t('Stage'),
  parts: t('Parts'),
  waves: t('Waves'),
  check: t('Check'),
};
export type Tab = keyof typeof TABS;
type Change = (part: Partial<Stage>) => void;

const CHALLENGES: readonly [Challenge['type'], string][] = [
  ['availability', t('Answer enough requests')],
  ['maxCost', t('Stay within a budget')],
  ['maxNodes', t('Use few components')],
  ['noCrash', t('No crash from overload')],
  ['noBreach', t('No data breach')],
];
const ZONES = [
  ['0', t('No zones')],
  ['2', t('Two zones')],
  ['3', t('Three zones')],
] as const;
const FIRST_CHALLENGE: Record<Challenge['type'], Challenge> = {
  availability: { type: 'availability', value: 0.99 },
  maxCost: { type: 'maxCost', value: 1500 },
  maxNodes: { type: 'maxNodes', value: 10 },
  noCrash: { type: 'noCrash' },
  noBreach: { type: 'noBreach' },
};

export function stageTab(stage: Stage, change: Change): TemplateResult {
  const { challenge } = stage;
  const zones = stage.zones === 3 ? '3' : stage.zones ? '2' : '0';
  const geography = GEOGRAPHIES.findIndex(
    ({ regions }) => JSON.stringify(regions) === JSON.stringify(stage.regions),
  );
  return html`<section class="panel form">
      <h2>${t('Story')}</h2>
      ${textField(t('Title'), stage.title, (title) => change({ title }), { required: true })}
      ${textField(t('Company'), stage.company, (company) => change({ company }))}
      ${textArea(t('Situation, shown before the game'), stage.story, (story) => change({ story }))}
      ${textArea(t('Your approach, shown on request'), stage.lesson, (lesson) => change({ lesson }))}
    </section>
    <section class="panel form">
      <h2>${t('Rules')}</h2>
      <div class="form__pair">
        ${numberField(
          t('Starting cash'),
          stage.cash,
          { min: 0, max: 1_000_000, step: 10, unit: '$' },
          (cash) => change({ cash }),
        )}
        ${numberField(
          t('Error budget'),
          stage.errorBudget,
          { min: 1, max: 100_000, unit: t('points') },
          (errorBudget) => change({ errorBudget }),
        )}
      </div>
      <p class="quiet">
        ${t('A failed read costs 1 point, a failed write 2. At zero, the player loses.')}
      </p>
      ${choice(t('Third star'), challenge.type, CHALLENGES, (type) =>
        change({ challenge: FIRST_CHALLENGE[type] }),
      )}
      ${challengeValue(challenge, change)}
      ${choice(
        t('Where users live'),
        String(geography),
        [
          ...GEOGRAPHIES.map(({ label }, i) => [String(i), label] as const),
          ...(geography === -1 ? [['-1', t('As in the file')] as const] : []),
        ],
        (i) => change({ regions: structuredClone(GEOGRAPHIES[Number(i)]?.regions) }),
      )}
      ${choice(t('Zones, which can fail apart'), zones, ZONES, (count) =>
        change({ zones: count === '3' ? 3 : count === '2' || undefined }),
      )}
      ${toggle(
        t('Copies lag behind: databases are Fast or Safe'),
        stage.copiesLag ?? false,
        (lag) => change({ copiesLag: lag || undefined }),
      )}
      ${toggle(t('Copies wait until the player promotes them'), stage.byHand ?? false, (byHand) =>
        change({ byHand: byHand || undefined }),
      )}
      ${toggle(t('Rate limiters have a ceiling'), stage.ceilings ?? false, (ceilings) =>
        change({ ceilings: ceilings || undefined }),
      )}
      ${toggle(
        t('Chaos monkey: breaks a random part in every wave'),
        stage.monkey ?? false,
        (monkey) => change({ monkey: monkey || undefined }),
      )}
      ${numberField(
        t('After a failure, people try again'),
        stage.retries ?? 0,
        { min: 0, max: 5, unit: t('times') },
        (retries) => change({ retries: retries || undefined }),
      )}
    </section>`;
}

function challengeValue(challenge: Challenge, change: Change): TemplateResult | typeof nothing {
  switch (challenge.type) {
    case 'availability':
      return numberField(
        t('Answered'),
        Number((challenge.value * 100).toFixed(1)),
        { min: 50, max: 100, step: 0.1, unit: '%' },
        (value) => change({ challenge: { ...challenge, value: value / 100 } }),
      );
    case 'maxCost':
      return numberField(
        t('At most'),
        challenge.value,
        { min: 50, max: 100_000, step: 50, unit: '$' },
        (value) => change({ challenge: { ...challenge, value } }),
      );
    case 'maxNodes':
      return numberField(
        t('At most'),
        challenge.value,
        { min: 1, max: 100, unit: t('parts') },
        (value) => change({ challenge: { ...challenge, value } }),
      );
    case 'noBreach':
    case 'noCrash':
      return nothing;
  }
}

export function partsTab(stage: Stage, change: Change): TemplateResult {
  const { unlocked } = stage;
  return html`<section class="panel form">
    <h2>${t('What players can buy')}</h2>
    <p class="quiet">
      ${t('You can put any part on the starting board, even one that players cannot buy.')}
    </p>
    <ul class="form__parts">
      ${PARTS.map((kind) => {
        const on = unlocked.includes(kind);
        return html`<li>
          <button
            class="form__part ${on ? 'is-on' : ''}"
            aria-pressed=${on}
            title=${COMPONENTS[kind].tagline}
            ?disabled=${on && unlocked.length === 1}
            @click=${() =>
              change({
                unlocked: on
                  ? unlocked.filter((other) => other !== kind)
                  : PARTS.filter((other) => other === kind || unlocked.includes(other)),
              })}
          >
            ${chip(kind, 18)} <span>${COMPONENTS[kind].label}</span>
            ${on ? icon('check', 16) : nothing}
          </button>
        </li>`;
      })}
    </ul>
    <button class="btn" @click=${() => change({ unlocked: [...PARTS] })}>
      ${t('Allow everything')}
    </button>
  </section>`;
}

export function wavesTab(stage: Stage, change: Change): TemplateResult {
  const { waves } = stage;
  const full = waves.length >= LIMITS.waves;
  return html`${waves.map((wave, i) =>
      waveForm(wave, i + 1, stage.zones, {
        change: (next) => change({ waves: waves.with(i, next) }),
        copy: () => {
          if (!full) change({ waves: waves.toSpliced(i + 1, 0, structuredClone(wave)) });
        },
        remove: waves.length > 1 ? () => change({ waves: waves.toSpliced(i, 1) }) : null,
        moveUp:
          i > 0 ? () => change({ waves: waves.toSpliced(i - 1, 2, wave, waves[i - 1]!) }) : null,
      }),
    )}
    <button
      class="btn"
      data-testid="add-wave"
      ?disabled=${full}
      @click=${() => change({ waves: [...waves, newWave(waves.length + 1)] })}
    >
      ${icon('plus', 16)} ${t('Add a wave')}
    </button>`;
}

/** What to fix, and how the starting board does when nobody touches it. */
export function reviewPanel(
  notes: readonly string[],
  rehearsal: Rehearsal | { problem: string } | null,
  onRehearse: () => void,
): TemplateResult {
  return html`<section class="panel advisor" aria-label=${t('Stage check')}>
    <h2>${t('Is it fair?')}</h2>
    ${
      notes.length === 0
        ? html`<p class="quiet">${t('Every kind of traffic can be answered.')}</p>`
        : html`<ul>
            ${notes.map((note) => html`<li class="insight insight--warning">${note}</li>`)}
          </ul>`
    }
    ${
      rehearsal
        ? html`<p role="status" data-testid="rehearsal"><b>${describeRehearsal(rehearsal)}</b></p>`
        : nothing
    }
    <button class="btn" @click=${onRehearse}>${t('Run it with nobody playing')}</button>
  </section>`;
}

function describeRehearsal(result: Rehearsal | { problem: string }): string {
  if ('problem' in result)
    return t('It cannot start as it is: {problem}', { problem: result.problem });
  const { won, wave, budget } = result;
  return won
    ? t('The starting board wins alone, with {budget} of the budget left. Make it harder.', {
        budget: percent(budget),
      })
    : t('Lost during “{wave}”. Players will have something to do.', { wave });
}
