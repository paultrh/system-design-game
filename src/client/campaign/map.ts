import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { DIFFICULTY } from '../../core/ops/difficulty';
import { LEVELS } from '../../core/ops/levels';
import { GRADES } from '../../core/ops/reward';
import type { Grade } from '../../core/ops/reward';
import { DIFFICULTIES } from '../../core/ops/types';
import type { Difficulty } from '../../core/ops/types';
import { isPassed } from '../interview/case-card';
import { gradeBadge } from '../ops/reward-card';
import { cloudMark, lockedCloud } from '../ui/cloud';
import { icon } from '../ui/icons';
import type { Save } from '../ui/storage';
import { places, signText } from './atlas';
import type { Act, City } from './atlas';
import { NAME, linesOf } from './city/road';
import type { Stop } from './city/road';
import { crossing, picture, requests, sky } from './picture';
import type { Point } from './path';
import { countWon, currentStop, stateOf } from './progress';
import type { LevelState } from './progress';
import { founder, medal } from './scenes';

/** What the player looks at: a stop on the road, or the interview cases of an act. */
export type Choice = { stop: number } | { casesOf: number };

export interface Journey {
  acts: readonly Act[];
  city: City;
  /** The width that the map can have. */
  space: number;
  save: Save;
  unlockAll: boolean;
  chosen: Choice;
  /** `byKeyboard` when no pointer was involved. */
  choose: (choice: Choice, byKeyboard: boolean) => void;
  /** Shows a level that is pointed at, without moving the map. Null when the pointer leaves. */
  preview: (choice: Choice | null) => void;
}

/**
 * The city from the bottom up: the ground, what moves on it, the buildings, and the road above them all. Nothing moves
 * within a picture, so that the browser paints each of them only once.
 */
export function map(journey: Journey): TemplateResult {
  const { acts, city, save, unlockAll } = journey;
  const { stars, difficulty } = save;
  const here = currentStop(stars);
  const states = LEVELS.map((_, i) => stateOf(i, stars, unlockAll));
  const isOpen = (stop: number) =>
    (states[stop] ?? (here >= stop ? 'open' : 'locked')) !== 'locked';
  const stand = places(city)[here]!.at;
  const seen = [city, states.join()];
  return html`<div
    class="city"
    style="width: ${city.width}px; height: ${city.bottom - city.top}px; zoom: ${Math.min(1, journey.space / city.width)}"
  >
    <div class="city__plane" style="top: ${-city.top}px">
      ${guard(seen, () => {
        const { ground, stands, road } = picture(city, acts, isOpen, here);
        return html`${ground}${crossing(city)}${stands}${road}${requests(city, here)}`;
      })}
      ${acts.map((act) => district(act, journey, states))}
      <div class="founder" data-testid="founder" data-stop=${here + 1} style=${put(stand)}>
        <div>${founder(difficulty, countWon(stars) === LEVELS.length)}</div>
      </div>
      ${guard([city], () => sky(city))}
    </div>
  </div>`;
}

/** The name of an act, and what can be chosen in it. */
function district(
  { act, title, levels, cases, firstStop }: Act,
  journey: Journey,
  states: readonly LevelState[],
): TemplateResult {
  const { city, save } = journey;
  const here = currentStop(save.stars);
  const stops = city.stops.filter((stop) => stop.act === act - 1);
  const { number, name } = signText(title);
  const sign = city.signs[act - 1]!;
  const won = levels.filter((_, i) => states[firstStop + i] === 'done').length;

  const level = (stop: Stop, i: number) => {
    const index = firstStop + i;
    const { id, title, earns } = levels[i]!;
    const state = states[index]!;
    const earned = save.stars[id] ?? 0;
    const won = DIFFICULTIES[save.ranks[id] ?? 0]!;
    return button(journey, {
      stop,
      look: `is-${state}`,
      choice: { stop: index },
      label: t('Level {number}: {title}, {state}', {
        number: index + 1,
        title,
        state: spoken(state, earned, won),
      }),
      number: index + 1,
      ...(state !== 'locked' && { plays: id }),
      disc: html`${state !== 'locked' ? html`<i class="stop__play">${icon('play', 24)}</i>` : nothing}
      ${state === 'locked' ? html`<i class="stop__lock">${icon('lock', 14)}</i>` : nothing}
      ${earns ? html`<i class="stop__cloud">${state === 'done' ? cloudMark() : lockedCloud()}</i>` : nothing}
      ${
        state === 'done' && won !== 'normal'
          ? html`<i class="stop__medal">${medal(won)}</i>`
          : nothing
      }`,
      below:
        state === 'done'
          ? html`<span class="stop__won"
              >${starRow(earned, 16)}${id in save.grades ? gradeBadge(gradeIn(save, id)) : nothing}</span
            >`
          : nothing,
    });
  };

  const end = (stop: Stop) => {
    const there = here >= LEVELS.length;
    return button(journey, {
      stop,
      look: there ? 'is-next' : 'is-locked',
      choice: { stop: firstStop },
      label: there ? t('The end of the road, you are here') : t('The end of the road'),
      disc: icon('star', 26),
    });
  };

  const interviews = (at: Point) => {
    const passed = cases.filter(({ id }) => isPassed(save.interviews[id])).length;
    const count = `${passed}/${cases.length}`;
    const choice = { casesOf: act };
    const chosen = same(choice, journey.chosen);
    return html`<li
      class="stop stop--cases ${passed === cases.length ? 'is-done' : ''} ${chosen ? 'is-chosen' : ''}"
      style=${put(at)}
    >
      <button
        aria-label="${count} ${t('Interviews')}, ${title}"
        aria-pressed=${chosen}
        @click=${(e: MouseEvent) => journey.choose(choice, e.detail === 0)}
      >
        <span class="stop__disc">${icon('users', 24)}</span>
        <span class="stop__count mono">${count}</span>
      </button>
    </li>`;
  };

  return html`<section aria-label=${title}>
    <header class="sign" style="${put(sign)}; width: ${sign.width}px">
      <h2><span>${number}</span> ${name}</h2>
      ${
        levels.length > 0
          ? html`<p
              aria-label=${t('{won} of {levels} levels', { won, levels: levels.length })}
              role="img"
            >
              ${won}/${levels.length}
            </p>`
          : nothing
      }
    </header>
    <ol class="stops">
      ${stops.map(
        (stop, i) =>
          html`${stop.kind === 'level' ? level(stop, i) : nothing}
          ${stop.kind === 'end' ? end(stop) : nothing}
          ${stop.cases ? interviews(stop.cases.at) : nothing}`,
      )}
    </ol>
  </section>`;
}

interface Sight {
  stop: Stop;
  look: string;
  choice: { stop: number };
  /** The level that a click starts. Without one, a click only tells more about the stop. */
  plays?: string;
  /** For those who hear the map rather than see it. */
  label: string;
  number?: number;
  disc: unknown;
  below?: unknown;
}

function button(journey: Journey, sight: Sight): TemplateResult {
  const { stop, look, choice, plays, label, number, disc, below = nothing } = sight;
  const chosen = same(choice, journey.chosen);
  const isHere = choice.stop === currentStop(journey.save.stars);
  // The name goes outwards, away from the road that comes in.
  const side = stop.at.dx > 0 ? 'left' : 'right';
  const face = html`<span class="stop__disc mono" data-number=${number ?? nothing}>${disc}</span>
    <span class="stop__name" style="${side}: calc(50% - ${NAME.inward}px)"
      >${linesOf(stop.name, stop.room).map((words, i) => html`${i > 0 ? html` <br />` : nothing}${words}`)}${below}</span
    >`;
  return html`<li class="stop ${look} ${chosen ? 'is-chosen' : ''}" style=${put(stop.at)}>
    ${
      plays
        ? html`<a
            href="#/level/${plays}"
            aria-label=${label}
            aria-current=${isHere ? 'step' : nothing}
            @pointerenter=${(e: PointerEvent) => e.pointerType === 'mouse' && journey.preview(choice)}
            @pointerleave=${() => journey.preview(null)}
            @focus=${() => journey.preview(choice)}
            >${face}</a
          >`
        : html`<button
            aria-label=${label}
            aria-pressed=${chosen}
            aria-current=${isHere ? 'step' : nothing}
            @click=${(e: MouseEvent) => journey.choose(choice, e.detail === 0)}
          >
            ${face}
          </button>`
    }
  </li>`;
}

/** The best grade that a level has earned. */
export const gradeIn = ({ grades }: Save, id: string): Grade => GRADES[grades[id] ?? 0] ?? 'C';

const put = ({ x, y }: Point) => `left: ${x}px; top: ${y}px`;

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
