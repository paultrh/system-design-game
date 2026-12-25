import { inSentence, listOf, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import type { Level } from '../../core/ops/level';
import { buildsOf } from '../../core/ops/solution';
import type { Change, Solution } from '../../core/ops/solution';
import { money } from '../ui/format';
import { icon } from '../ui/icons';
import { boardPicture } from './board-picture';

export interface SolutionActions {
  /** Plays it on the board. */
  watch(): void;
  close(): void;
}

/** The answer to the question of a level, and the board that puts it to work, wave by wave. */
export function solutionView(
  level: Level,
  solution: Solution,
  actions: SolutionActions,
): TemplateResult {
  const builds = buildsOf(level, solution);
  const last = builds.at(-1)!;
  return html`<article class="brief" data-testid="solution">
    <header>
      <span class="eyebrow">${t('Solution: {title}', { title: level.title })}</span>
      <h1 class="solution__question">${level.clue}</h1>
    </header>
    <p class="brief__story">${solution.answer}</p>
    <p class="quiet">
      ${t('This is one good design, not the only one. It fits the money of the level, and our tests play it many times. What is new before each wave is in yellow.')}
    </p>
    ${level.waves.map(({ name }, i) => {
      const build = builds[i + 1]!;
      const title = t('Before wave {number}: {name}', { number: i + 1, name });
      return html`<section class="solution__wave">
        <h2>${title}</h2>
        ${
          build.changes.length > 0
            ? html`${boardPicture(level, builds[i]!, build, last, title)}
                <ul class="solution__steps">
                  ${build.changes.map((change) => html`<li>${describe(change)}</li>`)}
                </ul>`
            : nothing
        }
        <p>${solution.why[i]}</p>
        ${
          build.changes.length > 0
            ? html`<p class="quiet">${t('Board cost: {cost}', { cost: money(build.cost) })}</p>`
            : nothing
        }
      </section>`;
    })}
    <footer>
      <button class="btn" @click=${actions.close}>${t('Back')}</button>
      <button class="btn btn--go" data-testid="watch" @click=${actions.watch}>
        ${icon('play', 16)} ${t('Watch it work')}
      </button>
    </footer>
  </article>`;
}

function describe(change: Change): string {
  const all = (names: string[]) => listOf(names, 'and');
  switch (change.type) {
    case 'place': {
      const { part, from, to } = change;
      const values = {
        part: inSentence(COMPONENTS[part.kind].label),
        name: part.name,
        from: all(from),
        to: all(to),
      };
      if (from.length > 0 && to.length > 0)
        return t('Add {name} ({part}). Connect {from} to it, then connect it to {to}.', values);
      if (from.length > 0) return t('Add {name} ({part}). Connect {from} to it.', values);
      if (to.length > 0) return t('Add {name} ({part}). Connect it to {to}.', values);
      return t('Add {name} ({part}). It needs no connection.', values);
    }
    case 'link':
      return t('Connect {from} to {to}.', { from: change.from, to: all(change.to) });
    case 'unlink':
      return t('Remove the link from {from} to {to}.', { from: all(change.from), to: change.to });
    case 'upgrade':
      return t('Upgrade {names} to size {size}.', { names: all(change.names), size: change.size });
    case 'scale':
      return t('Let {name} always keep {count} servers.', {
        name: change.part.name,
        count: change.part.minimum,
      });
    case 'evolve':
      return t('Evolve {before} into {name} ({part}).', {
        before: change.before,
        name: change.part.name,
        part: inSentence(COMPONENTS[change.part.kind].label),
      });
    case 'ceiling':
      return t('Set the ceiling of {name} to {count} requests.', {
        name: change.part.name,
        count: change.part.ceiling,
      });
    case 'tape':
      return t('Put tape where the picture shows it. It is free, and far fewer arrows cross.');
    case 'safe':
      return t('Set {name} to Safe.', { name: change.part.name });
  }
}
