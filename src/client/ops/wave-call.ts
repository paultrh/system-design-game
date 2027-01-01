import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { trafficMark } from './panels';
import { BANDS, helpersOf, limitsOf, peakOf } from '../../core/ops/call';
import type { Call } from '../../core/ops/call';
import { atFullSize } from '../../core/ops/capacity';
import { COMPONENTS, blockRateOf } from '../../core/ops/components';
import { CALL_WORTH } from '../../core/ops/reward';
import type { OpsSim } from '../../core/ops/sim';
import { TRAFFIC } from '../../core/ops/traffic';
import type { OpsNode } from '../../core/ops/types';
import { percentage, plain, t } from '../../core/shared/i18n';

/** To the nearest, not down: these numbers are divided by each other. */
const nearest = (value: number): number =>
  value < 10 ? Math.round(value * 10) / 10 : Math.round(value);

export interface Calling {
  /** Whose load may be guessed before this wave, if any. */
  part: OpsNode | null;
  call: Call | undefined;
  choose(band: number): void;
}

/** On the card of the wave: a guess before it, and the suspense while it runs. */
export function waveCall(sim: OpsSim, calling: Calling): TemplateResult | typeof nothing {
  const { part, call, choose } = calling;
  if (call?.outcome) return nothing;
  if (sim.phase === 'wave') return call ? suspense(sim, call) : nothing;
  if (!part) return nothing;
  const { twins, cache, guard } = helpersOf(sim, part);
  const servers = COMPONENTS[part.kind].instances ? atFullSize(part).instances : 1;
  return html`<fieldset class="panel call" data-testid="call">
    <legend>
      ${t('Call it: how full will {name} get?', { name: part.name })}
      <span class="tag">${t('+{share} value', { share: percentage(CALL_WORTH) })}</span>
    </legend>
    <table class="call__limits">
      <thead>
        <tr>
          <th scope="col">${t('Each second')}</th>
          <th scope="col">${t('Users send')}</th>
          <th scope="col" title=${t('If it did nothing else')}>${t('It can take')}</th>
        </tr>
      </thead>
      <tbody>
        ${limitsOf(sim, part).map(
          ({ kind, sent, most }) =>
            html`<tr>
              <th scope="row">${trafficMark(kind)} ${TRAFFIC[kind].label}</th>
              <td class="mono">${plain(nearest(sent))}</td>
              <td class="mono">${plain(nearest(most))}</td>
            </tr>`,
        )}
      </tbody>
    </table>
    <p class="quiet">
      ${t('Divide each line, then add them up.')}
      ${servers > 1 ? t('{name} counts with all {count} servers that it may start, and starting takes time.', { name: part.name, count: servers }) : nothing}
      ${twins > 1 ? t('{count} of them share it, and the table counts them all.', { count: twins }) : nothing}
      ${cache ? keptAway(cache) : nothing}
      ${guard ? t('{name} lets {share} of the bots through.', { name: guard.name, share: percentage(1 - blockRateOf(guard, 'flood')) }) : nothing}
    </p>
    <div class="call__bands">
      ${BANDS.map(
        ({ label }, band) =>
          html`<button class="btn" aria-pressed=${call?.band === band} @click=${() => choose(band)}>
            ${label}
          </button>`,
      )}
    </div>
  </fieldset>`;
}

/** Most of the traffic never comes this far. */
function keptAway({ name, kind }: OpsNode): string {
  const { get, static: files = 0 } = COMPONENTS[kind].hitRate ?? {};
  return get === undefined
    ? t('{name} answers about {share} of the files before they get here.', {
        name,
        share: percentage(files),
      })
    : t('{name} answers about {share} of the reads before they get here.', {
        name,
        share: percentage(get),
      });
}

function suspense(sim: OpsSim, call: Call): TemplateResult {
  const { from, to } = BANDS[call.band]!;
  const load = peakOf(sim, call);
  // The gauge ends at 125%, so that there is room for "too full".
  const place = (share: number) => `${Math.min(1, share / 1.25) * 100}%`;
  return html`<section class="panel call" data-testid="call-live">
    <p>
      ${t('Your call: {name}, {band}', { name: sim.topology.nodes.get(call.nodeId)?.name ?? '', band: BANDS[call.band]!.label })}
    </p>
    <div
      class="call__gauge ${load > to ? 'is-past' : ''}"
      style="--from:${place(from)}; --to:${place(to)}; --peak:${place(load)}"
    >
      <i></i>
    </div>
    <p class="quiet">${t('Peak so far: {load}', { load: percentage(load) })}</p>
  </section>`;
}
