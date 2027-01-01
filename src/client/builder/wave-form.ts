import { inSentence, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import { FLOWS, FLOW_INFO, FLOW_OF } from '../../core/ops/flows';
import { LIMITS, PARTS, TRAFFIC_KINDS } from '../../core/ops/stage';
import type { StageIncident, StageSpawn, StageWave } from '../../core/ops/stage';
import { TRAFFIC } from '../../core/ops/traffic';
import type { ComponentKind, TrafficKind, Zones } from '../../core/ops/types';
import { sparkline, trafficMark } from '../ops/panels';
import { icon } from '../ui/icons';
import { choice, numberField, textArea, textField } from './fields';

/** One wave of the stage builder: its traffic, and what goes wrong in it. */

const SHAPES = [
  ['flat', t('Steady')],
  ['ramp', t('Climbs')],
  ['spike', t('Peaks')],
] as const;

const INCIDENTS: readonly [StageIncident['type'], string][] = [
  ['crash', t('A part breaks')],
  ['badDeploy', t('Bad deploy')],
  ['zoneOutage', t('A zone goes dark')],
  ['split', t('Zones are cut off')],
  ['stall', t('A service hangs')],
];

const ZONES = [
  ['A', t('Zone A')],
  ['B', t('Zone B')],
  ['C', t('Zone C')],
  ['busiest', t('The busiest')],
  ['other', t('Not the last one')],
] as const;

export interface WaveActions {
  change(wave: StageWave): void;
  copy(): void;
  remove: (() => void) | null;
  moveUp: (() => void) | null;
}

export function waveForm(
  wave: StageWave,
  number: number,
  zones: Zones | undefined,
  actions: WaveActions,
): TemplateResult {
  const change = (part: Partial<StageWave>) => actions.change({ ...wave, ...part });
  const incidents = wave.incidents ?? [];
  const tool = (label: string, name: 'up' | 'plus' | 'trash', act: (() => void) | null) =>
    html`<button
      class="btn-icon"
      aria-label=${t('{label} wave {number}', { label, number })}
      title=${label}
      ?disabled=${!act}
      @click=${act}
    >
      ${icon(name, 16)}
    </button>`;
  return html`<section
    class="panel form"
    data-testid="wave"
    aria-label=${t('Wave {number}', { number })}
  >
    <header class="form__head">
      <h2>${t('Wave {number}', { number })}</h2>
      ${tool(t('Move up'), 'up', actions.moveUp)} ${tool(t('Copy'), 'plus', actions.copy)}
      ${tool(t('Delete'), 'trash', actions.remove)}
    </header>
    ${textField(t('Name'), wave.name, (name) => change({ name }), { required: true })}
    ${textArea(t('Forecast, shown before it starts'), wave.forecast, (forecast) => change({ forecast }))}
    <div class="form__pair">
      ${numberField(
        t('Lasts'),
        wave.duration,
        { min: 5, max: 180, unit: 's' },
        // What was set to end with the wave, or later, ends with it still.
        (duration) => change({ duration, spawns: wave.spawns.map((s) => fit(s, duration)) }),
      )}
      ${numberField(
        t('Cash afterwards'),
        wave.bonus,
        { min: 0, max: 100_000, step: 10, unit: '$' },
        (bonus) => change({ bonus }),
      )}
    </div>
    <h3>${t('Traffic')}</h3>
    <ul class="form__rows">
      ${wave.spawns.map((spawn, i) =>
        spawnRow(spawn, wave, {
          change: (next) => change({ spawns: wave.spawns.with(i, next) }),
          remove:
            wave.spawns.length > 1 ? () => change({ spawns: wave.spawns.toSpliced(i, 1) }) : null,
        }),
      )}
    </ul>
    <button
      class="btn"
      ?disabled=${wave.spawns.length >= LIMITS.spawns}
      @click=${() => change({ spawns: [...wave.spawns, { kind: unused(wave), rate: 5 }] })}
    >
      ${icon('plus', 16)} ${t('Add traffic')}
    </button>
    <h3>${t('Incidents')}</h3>
    ${
      incidents.length === 0
        ? html`<p class="quiet">${t('Nothing goes wrong. How dull.')}</p>`
        : html`<ul class="form__rows">
            ${incidents.map((incident, i) =>
              incidentRow(incident, wave, zones, {
                change: (next) => change({ incidents: incidents.with(i, next) }),
                remove: () => change({ incidents: incidents.toSpliced(i, 1) }),
              }),
            )}
          </ul>`
    }
    <button
      class="btn"
      ?disabled=${incidents.length >= LIMITS.incidents}
      @click=${() =>
        change({ incidents: [...incidents, newIncident('crash', Math.round(wave.duration / 2))] })}
    >
      ${icon('plus', 16)} ${t('Add an incident')}
    </button>
  </section>`;
}

function fit(spawn: StageSpawn, duration: number): StageSpawn {
  return spawn.to !== undefined && spawn.to >= duration ? { ...spawn, to: undefined } : spawn;
}

function unused(wave: StageWave): TrafficKind {
  const used = new Set(wave.spawns.map(({ kind }) => kind));
  return TRAFFIC_KINDS.find((kind) => !used.has(kind)) ?? 'read';
}

interface RowActions<T> {
  change(next: T): void;
  remove: (() => void) | null;
}

const removeButton = (what: string, remove: (() => void) | null) =>
  html`<button
    class="btn-icon"
    aria-label=${t('Remove {what}', { what })}
    ?disabled=${!remove}
    @click=${remove}
  >
    ${icon('close', 16)}
  </button>`;

function spawnRow(
  spawn: StageSpawn,
  wave: StageWave,
  { change, remove }: RowActions<StageSpawn>,
): TemplateResult {
  const { label, description } = TRAFFIC[spawn.kind];
  return html`<li class="form__row" title=${description}>
    <div class="form__line">
      ${trafficMark(spawn.kind)}
      <select
        aria-label=${t('Kind of traffic')}
        @change=${(e: Event) =>
          change({ ...spawn, kind: (e.target as HTMLSelectElement).value as TrafficKind })}
      >
        ${FLOWS.map(
          (flow) =>
            html`<optgroup label=${FLOW_INFO[flow].label}>
              ${TRAFFIC_KINDS.filter((kind) => FLOW_OF[kind] === flow).map(
                (kind) =>
                  html`<option value=${kind} ?selected=${kind === spawn.kind}>
                    ${TRAFFIC[kind].label}
                  </option>`,
              )}
            </optgroup>`,
        )}
      </select>
      ${sparkline([spawn], wave)} ${removeButton(inSentence(label), remove)}
    </div>
    <div class="form__four">
      ${numberField(
        t('Per second'),
        spawn.rate,
        { min: 0.1, max: LIMITS.rate, step: 0.1 },
        (rate) => change({ ...spawn, rate }),
      )}
      ${choice(t('Shape'), spawn.shape ?? 'flat', SHAPES, (shape) => change({ ...spawn, shape }))}
      ${numberField(
        t('From'),
        spawn.from ?? 0,
        { min: 0, max: wave.duration - 1, unit: 's' },
        (from) => change({ ...spawn, from, to: until(spawn.to, from, wave) }),
      )}
      ${numberField(
        t('To'),
        spawn.to ?? wave.duration,
        { min: (spawn.from ?? 0) + 1, max: wave.duration, unit: 's' },
        (to) => change({ ...spawn, to: to < wave.duration ? to : undefined }),
      )}
    </div>
  </li>`;
}

/** Traffic must not stop before it starts. */
function until(to: number | undefined, from: number, wave: StageWave): number | undefined {
  return to === undefined || to > from ? to : Math.min(from + 1, wave.duration);
}

function newIncident(type: StageIncident['type'], at: number): StageIncident {
  switch (type) {
    case 'crash':
      return { type, at, target: 'db' };
    case 'badDeploy':
      return { type, at, bugs: 2 };
    case 'zoneOutage':
      return { type, at, zone: 'busiest', duration: 10 };
    case 'split':
      return { type, at, duration: 10 };
    case 'stall':
      return { type, at, who: t('The payment provider'), duration: 10 };
  }
}

function incidentRow(
  incident: StageIncident,
  wave: StageWave,
  zones: Zones | undefined,
  { change, remove }: RowActions<StageIncident>,
): TemplateResult {
  const lasts =
    'duration' in incident
      ? numberField(t('For'), incident.duration, { min: 1, max: 180, unit: 's' }, (duration) =>
          change({ ...incident, duration }),
        )
      : nothing;
  const details = () => {
    switch (incident.type) {
      case 'crash':
        return choice(
          t('Which part'),
          incident.target,
          PARTS.map((kind): [ComponentKind, string] => [kind, COMPONENTS[kind].label]),
          (target) => change({ ...incident, target }),
        );
      case 'badDeploy':
        return numberField(t('Bugs'), incident.bugs, { min: 1, max: LIMITS.bugs }, (bugs) =>
          change({ ...incident, bugs }),
        );
      case 'zoneOutage':
        return choice(
          t('Which zone'),
          incident.zone,
          ZONES.filter(([zone]) => zone !== 'C' || zones === 3),
          (zone) => change({ ...incident, zone }),
        );
      case 'stall':
        return textField(t('Who'), incident.who, (who) => change({ ...incident, who }), {
          required: true,
        });
      case 'split':
        return nothing;
    }
  };
  return html`<li class="form__row">
    <div class="form__line">
      ${icon('zeroday', 14)}
      <select
        aria-label=${t('Kind of incident')}
        @change=${(e: Event) =>
          change(
            newIncident(
              (e.target as HTMLSelectElement).value as StageIncident['type'],
              incident.at,
            ),
          )}
      >
        ${INCIDENTS.map(
          ([type, label]) =>
            html`<option value=${type} ?selected=${type === incident.type}>${label}</option>`,
        )}
      </select>
      ${removeButton(t('incident'), remove)}
    </div>
    <div class="form__three">
      ${numberField(t('At'), incident.at, { min: 0, max: wave.duration - 1, unit: 's' }, (at) =>
        change({ ...incident, at }),
      )}
      ${lasts} ${details()}
    </div>
  </li>`;
}
