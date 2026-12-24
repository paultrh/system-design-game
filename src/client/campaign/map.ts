import { t } from '../../core/shared/i18n';
import { html, nothing, svg } from 'lit';
import type { TemplateResult } from 'lit';
import { DIFFICULTY } from '../../core/ops/difficulty';
import { LEVELS } from '../../core/ops/levels';
import { DIFFICULTIES } from '../../core/ops/types';
import type { Difficulty } from '../../core/ops/types';
import { isPassed } from '../interview/case-card';
import { icon } from '../ui/icons';
import type { Save } from '../ui/storage';
import type { World } from './atlas';
import { drawn } from './path';
import type { Point } from './path';
import { countWon, currentStop, stateOf } from './progress';
import type { LevelState } from './progress';
import type * as Scenes from './scenes';

/** What the player looks at: a stop on the road, or the interview cases of an act. */
export type Choice = { stop: number } | { casesOf: number };

export interface Journey {
  worlds: readonly World[];
  save: Save;
  unlockAll: boolean;
  chosen: Choice;
  /** `byKeyboard` when no pointer was involved. */
  choose: (choice: Choice, byKeyboard: boolean) => void;
  /** The pictures. They come after the page, which works without them. */
  scenes: typeof Scenes | undefined;
}

export const map = (journey: Journey): TemplateResult =>
  html`<div class="map">${journey.worlds.map((world) => worldOn(world, journey))}</div>`;

/** A picture of the company, and the ground in front of it with the road. */
function worldOn(world: World, journey: Journey): TemplateResult {
  const { act, title, levels, firstStop, layout } = world;
  const { save, scenes, unlockAll } = journey;
  const { stars, difficulty } = save;
  const here = currentStop(stars);
  const states = levels.map((_, i) => stateOf(firstStop + i, stars, unlockAll));
  // Nobody works there yet.
  const dark = levels.length > 0 ? states.every((state) => state === 'locked') : here < firstStop;
  const travelled = layout.road.slice(0, Math.max(0, here - firstStop + 1));
  const stops = levels.length > 0 ? states.map((state, i) => level(i, state)) : [finish()];

  function level(i: number, state: LevelState): TemplateResult {
    const index = firstStop + i;
    const { id, title } = levels[i]!;
    const earned = stars[id] ?? 0;
    const medal = DIFFICULTIES[save.ranks[id] ?? 0]!;
    return stop({
      at: layout.stops[i]!,
      look: `is-${state}`,
      choice: { stop: index },
      name: t('Level {number}: {title}, {state}', {
        number: index + 1,
        title,
        state: spoken(state, earned, medal),
      }),
      title,
      disc: html`${index + 1}${
        state === 'locked' ? html`<i class="stop__lock">${icon('lock', 15)}</i>` : nothing
      }${
        state === 'done' && medal !== 'normal'
          ? html`<i class="stop__medal">${scenes?.medal(medal)}</i>`
          : nothing
      }`,
      below: state === 'done' ? starRow(earned) : nothing,
    });
  }

  function finish(): TemplateResult {
    const there = here >= LEVELS.length;
    return stop({
      at: layout.stops[0]!,
      look: there ? 'is-next' : 'is-locked',
      choice: { stop: firstStop },
      name: there ? t('The end of the road, you are here') : t('The end of the road'),
      title: t('The end of the road'),
      disc: icon('star', 30),
    });
  }

  function cases(): TemplateResult | typeof nothing {
    if (!layout.cases) return nothing;
    const passed = world.cases.filter(({ id }) => isPassed(save.interviews[id])).length;
    const count = `${passed}/${world.cases.length}`;
    return stop({
      at: layout.cases,
      look: `stop--cases ${passed === world.cases.length ? 'is-done' : ''}`,
      choice: { casesOf: act },
      name: `${count} ${t('Interviews')}, ${title}`,
      title: t('Interviews'),
      disc: icon('users', 26),
      below: html`<span class="stop__count mono">${count}</span>`,
    });
  }

  function stop(sight: Sight): TemplateResult {
    const { at, look, choice, name, title, disc, below = nothing } = sight;
    const chosen = same(choice, journey.chosen);
    const isHere = 'stop' in choice && choice.stop === here;
    return html`<li class="stop ${look} ${chosen ? 'is-chosen' : ''}" style=${place(at)}>
      <button
        aria-label=${name}
        aria-pressed=${chosen}
        aria-current=${isHere ? 'step' : nothing}
        @click=${(e: MouseEvent) => journey.choose(choice, e.detail === 0)}
      >
        <span class="stop__disc mono">${disc}</span>
        ${below}
        <span class="stop__name">${title}</span>
      </button>
    </li>`;
  }

  return html`<section class="world world--${act} ${dark ? 'is-dark' : ''}" aria-label=${title}>
    <div class="world__scene">${scenes?.scene(act, difficulty)}</div>
    <header class="world__sign ${layout.road[0]![0].x > 50 ? '' : 'world__sign--right'}">
      <h2>${title}</h2>
      <span
        >${
          levels.length > 0
            ? t('{won} of {levels} levels', {
                won: states.filter((state) => state === 'done').length,
                levels: levels.length,
              })
            : t('Interview cases that use everything')
        }</span
      >
    </header>
    <div class="land" style="height: ${layout.height}px">
      ${svg`<svg class="road" viewBox="0 0 100 ${layout.height}" preserveAspectRatio="none" style="height: ${layout.height}px" aria-hidden="true">
        ${layout.sideRoad ? svg`<path class="road__side" d=${drawn([layout.sideRoad])} />` : nothing}
        <path class="road__edge" d=${drawn(layout.road)} />
        <path class="road__ahead" d=${drawn(layout.road)} />
        <path class="road__done" d=${drawn(travelled)} />
      </svg>`}
      ${layout.spots.map(
        (at, i) =>
          html`<i class="roadside" style=${place(at)}>${scenes?.roadside(act, i, difficulty)}</i>`,
      )}
      <ol class="stops">
        ${stops}${cases()}
      </ol>
      ${
        here >= firstStop && here < firstStop + layout.stops.length
          ? html`<div
              class="founder"
              data-testid="founder"
              data-stop=${here + 1}
              style=${place(layout.stops[here - firstStop]!)}
            >
              <div>${scenes?.founder(difficulty, countWon(stars) === LEVELS.length)}</div>
            </div>`
          : nothing
      }
    </div>
  </section>`;
}

interface Sight {
  at: Point;
  look: string;
  choice: Choice;
  /** For those who hear the map rather than see it. */
  name: string;
  title: string;
  disc: unknown;
  below?: unknown;
}

const place = ({ x, y }: Point) => `left: ${x}%; top: ${y}px`;

export const same = (a: Choice, b: Choice): boolean =>
  'stop' in a ? 'stop' in b && a.stop === b.stop : 'casesOf' in b && a.casesOf === b.casesOf;

export function spoken(state: LevelState, stars: number, medal: Difficulty): string {
  switch (state) {
    case 'done':
      return medal === 'normal'
        ? t('{count} of 3 stars', { count: stars })
        : t('{stars} of 3 stars, won on {difficulty}', {
            stars,
            difficulty: DIFFICULTY[medal].label,
          });
    case 'next':
      return t('you are here');
    case 'open':
      return t('not won yet');
    case 'locked':
      return t('locked');
  }
}

export const starRow = (earned: number, size = 18): TemplateResult =>
  html`<span class="star-row"
    >${[1, 2, 3].map((n) => html`<i class=${n <= earned ? 'is-earned' : ''}>${icon('star', size)}</i>`)}</span
  >`;
