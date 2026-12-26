import { inSentence, percentage, plain, t } from '../../core/shared/i18n';
import { html, nothing, svg } from 'lit';
import type { TemplateResult } from 'lit';
import { COMPLAINS } from '../../core/ops/advisor';
import type { Insight } from '../../core/ops/advisor';
import { atFullSize, mostPerSecond, oneSizeUp } from '../../core/ops/capacity';
import {
  blockRateOf,
  SCALING,
  COMPONENTS,
  KEPT_PRICE,
  refundValue,
  radiusOf,
  slotsOf,
  upgradeCost,
} from '../../core/ops/components';
import type { Challenge, Incident, Region, Scenario, Spawn, Wave } from '../../core/ops/level';
import { mayCall } from '../../core/ops/routing';
import { spawnRate } from '../../core/ops/arrivals';
import { inBothZones, isFar, NEAR_PING, REGION_LEFT } from '../../core/ops/regions';
import type { OpsSim } from '../../core/ops/sim';
import { FLOWS, FLOW_INFO, FLOW_OF } from '../../core/ops/flows';
import { TRAFFIC } from '../../core/ops/traffic';
import { TICKS_PER_SECOND } from '../../core/ops/types';
import type { ComponentKind, OpsNode, TrafficKind, Point } from '../../core/ops/types';
import { money } from '../ui/format';
import { cloudMark } from '../ui/cloud';
import { icon } from '../ui/icons';
import { chip } from '../ui/chip';
import { trafficColor } from '../ui/theme';
import { offeredParts } from '../../core/ops/offer';
import { insideButton } from './inside-view';
import { PALETTE_KEYS } from './palette';

/** Stateless pieces of the campaign screen. */

const SHAPES: Record<TrafficKind, TemplateResult> = {
  page: svg`<path d="M1 2.500h14L8 15z" />`,
  read: svg`<circle cx="8" cy="8" r="6" />`,
  write: svg`<rect x="3" y="3" width="10" height="10" />`,
  photo: svg`<path d="M5.500 1.500h5v4h4v5h-4v4h-5v-4h-4v-5h4z" />`,
  upload: svg`<path d="M8 1l7 12.5H1z" />`,
  stream: svg`<path d="M8 1l7 7-7 7-7-7z" />`,
  search: svg`<path d="M8 1l6 3.5v7L8 15l-6-3.500v-7z" />`,
  cart: svg`<path d="M1 2h14l-3 11H4z" />`,
  feed: svg`<path d="M2 3h12v3H2zM2 10h12v3H2z" />`,
  post: svg`<path d="M8 0.500l7.500 5.500-3 9h-9l-3-9z" />`,
  chat: svg`<path d="M8 2a6 6 0 1 0 0 12a6 6 0 1 0 0-12M8 6a2 2 0 1 1 0 4a2 2 0 1 1 0-4" fill-rule="evenodd" />`,
  sale: svg`<path d="M1 1h14v9.500H9L5.500 15v-4.500H1z" />`,
  report: svg`<path d="M1.500 9h3.500v6H1.500zM6.300 5h3.500v10H6.300zM11 1h3.500v14H11z" />`,
  flood: svg`<path d="M8 0l2 4.5 5-.5-3 4 3 4-5-.5L8 16l-2-4.5-5 .5 3-4-3-4 5 .5z" />`,
  inject: svg`<path d="M8 0l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />`,
};

export function trafficMark(kind: TrafficKind): TemplateResult {
  return html`<svg class="mark" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
    <g fill=${trafficColor(kind)}>${SHAPES[kind]}</g>
  </svg>`;
}

export function describeChallenge(challenge: Challenge): string {
  switch (challenge.type) {
    case 'maxCost':
      return t('Never let the board cost more than {limit}', { limit: money(challenge.value) });
    case 'maxNodes':
      return t('Finish with at most {count} components', { count: challenge.value });
    case 'noBreach':
      return t('No data breach');
    case 'noCrash':
      return t('No component crashes from overload');
    case 'availability':
      return t('Answer at least {share}% of requests', {
        share: plain(challenge.value * 100),
      });
  }
}

function describeIncident(incident: Incident): string {
  switch (incident.type) {
    case 'badDeploy':
      return incident.bugs === 1
        ? t('Bad deploy with 1 bug')
        : t('Bad deploy with {bugs} bugs', { bugs: incident.bugs });
    case 'zoneOutage': {
      const { zone, duration } = incident;
      return zone === 'A' || zone === 'B'
        ? t('Zone {zone} loses power for {duration} s', { zone, duration })
        : t('A zone loses power for {duration} s', { duration });
    }
    case 'crash':
      return t('{label} hardware failure', { label: COMPONENTS[incident.target].label });
    case 'stall':
      return t('{who} hangs for {duration} s', { who: incident.who, duration: incident.duration });
    case 'split':
      return t('The zones lose contact for {duration} s', { duration: incident.duration });
  }
}

/** Miniature traffic curve for one kind of request. */
export function sparkline(spawns: Spawn[], wave: Wave): TemplateResult {
  const samples = 40;
  const peak = Math.max(...spawns.map((s) => s.rate)) * 1.15;
  const points = Array.from({ length: samples + 1 }, (_, i) => {
    const second = (i / samples) * wave.duration * 0.999;
    const total = spawns.reduce((sum, s) => sum + spawnRate(s, wave, second), 0);
    return `${((i / samples) * 72).toFixed(1)},${(19 - Math.min(1, total / peak) * 17).toFixed(1)}`;
  });
  const color = trafficColor(spawns[0]!.kind);
  return html`<svg class="spark" width="72" height="20" viewBox="0 0 72 20" aria-hidden="true">
    <polygon points="0,20 ${points.join(' ')} 72,20" fill=${color} fill-opacity="0.18" />
    <polyline points=${points.join(' ')} fill="none" stroke=${color} stroke-width="1.8" />
  </svg>`;
}

/** Lights up the path of one kind of traffic: while pointed at, or until clicked again. */
export interface Tracing {
  traced: TrafficKind | null;
  point(kind: TrafficKind | null): void;
  pin(kind: TrafficKind): void;
}

export function forecastPanel(
  sim: OpsSim,
  tracing: Tracing,
  onStart: (() => void) | null,
): TemplateResult {
  const { wave, level, waveIndex } = sim;
  if (!wave) return html``;
  const live = sim.phase === 'wave';
  return html`<section class="panel forecast">
    <header class="forecast__head">
      <span class="eyebrow"
        >${t(live ? 'Live, wave {number} of {waves}' : 'Next, wave {number} of {waves}', { number: waveIndex + 1, waves: level.waves.length })}</span
      >
      <h2>${wave.name}</h2>
    </header>
    ${live ? waveProgress(sim, wave) : html`<p>${wave.forecast}</p>`}
    ${
      wave.hidden?.rates
        ? html`<p class="quiet">
            ${t('Rates unknown: you did not ask how much traffic to expect.')}
          </p>`
        : nothing
    }
    <ul class="board-list">
      ${wave.hidden?.rates ? nothing : trafficRows(wave, tracing)} ${troubleRows(sim, wave)}
    </ul>
    ${tracedRequest(sim, wave, tracing.traced)}
    ${
      live || !onStart
        ? nothing
        : html`<button class="btn btn--go" data-testid="start-wave" @click=${onStart}>
            ${icon('play', 18)} ${t('Go live')}
          </button>`
    }
  </section>`;
}

function waveProgress({ waveTick }: OpsSim, wave: Wave): TemplateResult {
  const progress = Math.min(1, waveTick / TICKS_PER_SECOND / wave.duration);
  return html`<div class="progress" role="progressbar" aria-label=${t('Wave progress')}>
      <i style="width:${progress * 100}%"></i>
      ${incidentsOf(wave).map(
        (i) =>
          html`<b style="left:${(i.at / wave.duration) * 100}%" title=${describeIncident(i)}></b>`,
      )}
    </div>
    ${progress >= 1 ? html`<p class="quiet">${t('Finishing the last requests…')}</p>` : nothing}`;
}

const incidentsOf = ({ hidden, incidents = [] }: Wave): readonly Incident[] =>
  hidden?.incidents ? [] : incidents;

function trafficRows(wave: Wave, tracing: Tracing): TemplateResult[] {
  return [...Map.groupBy(wave.spawns, (s) => s.kind)].map(
    ([kind, spawns]) =>
      html`<li class="traffic">
        <button
          class=${tracing.traced === kind ? 'is-on' : ''}
          data-traffic=${kind}
          title=${t('{description} Point here to see its path.', { description: TRAFFIC[kind].description })}
          aria-pressed=${tracing.traced === kind}
          @pointerenter=${(e: PointerEvent) => e.pointerType === 'mouse' && tracing.point(kind)}
          @pointerleave=${(e: PointerEvent) => e.pointerType === 'mouse' && tracing.point(null)}
          @click=${() => tracing.pin(kind)}
        >
          ${trafficMark(kind)}
          <span>${TRAFFIC[kind].label}</span>
          ${sparkline(spawns, wave)}
          <span class="num">${plain(Math.max(...spawns.map((s) => s.rate)))}/s</span>
        </button>
      </li>`,
  );
}

/** What will go wrong, as far as anybody knows. */
function troubleRows({ level, waveIndex }: OpsSim, wave: Wave): TemplateResult {
  const isLast = waveIndex === level.waves.length - 1;
  return html`${incidentsOf(wave).map(
    (incident) =>
      html`<li class="incident">
        ${icon('zeroday', 14)}<span>${describeIncident(incident)}</span>
        <span class="num">${incident.at} s</span>
      </li>`,
  )}
  ${
    level.monkey && (waveIndex > 0 || isLast)
      ? html`<li class="incident">
          ${icon('zeroday', 14)}<span
            >${isLast ? t('The monkey kills two random parts') : t('The monkey kills a random part')}</span
          >
          <span class="num">? s</span>
        </li>`
      : nothing
  }`;
}

/**
 * What the request that is lit up asks for, in the words of this level.
 * All the texts share one place, as high as the longest, so that the card never changes size under the mouse.
 */
function tracedRequest(
  { level }: OpsSim,
  { spawns, hidden }: Wave,
  traced: TrafficKind | null,
): TemplateResult | typeof nothing {
  if (hidden?.rates) return nothing;
  const stories = [...new Set(spawns.map(({ kind }) => kind))].flatMap((kind) => {
    const story = level.requests?.[kind];
    return story ? [{ kind, story }] : [];
  });
  const told = stories.find(({ kind }) => kind === traced);
  return html`<div class="one-of">
    <p class="quiet ${told ? '' : 'is-shown'}">${t('Select a kind of traffic to see its path.')}</p>
    ${stories.map(
      (each) =>
        html`<p
          class=${each === told ? 'is-shown' : ''}
          data-testid=${each === told ? 'request' : nothing}
        >
          ${each.story}
        </p>`,
    )}
  </div>`;
}

/** What the part in hand does, for screens without tooltips. */
export function partInfo(
  kind: ComponentKind,
  { roles, cloudless }: Scenario,
  onCancel: () => void,
): TemplateResult {
  const spec = COMPONENTS[kind];
  return html`<section class="panel part-info">
    <header class="row">
      <h2>${spec.label}</h2>
      <button class="btn-icon" aria-label=${t('Cancel')} @click=${onCancel}>
        ${icon('close')}
      </button>
    </header>
    <p>${roles?.[kind] ?? spec.tagline}</p>
    ${helps(kind)} ${cloudless ? nothing : cloudNote(kind)}
    <p class="quiet">${t('Choose a free square on the board.')}</p>
  </section>`;
}

/** What the provider takes off your hands, and what it does not. */
export function cloudNote(kind: ComponentKind): TemplateResult | typeof nothing {
  const { managed } = COMPONENTS[kind];
  if (!managed) return nothing;
  return html`<p class="cloud-note" data-testid="cloud-note">
    ${cloudMark()}
    <span><b>${t('Run by your provider.')}</b> ${managed}</span>
  </p>`;
}

/** Colour code of the board: only the traffic this level has shown so far. */
export function legend(sim: OpsSim): TemplateResult {
  const { waves } = sim.level;
  // In an interview, unknown rates must not be given away here.
  const secret = waves.some((w) => w.hidden?.rates);
  const met = waves.slice(0, sim.waveIndex + 1).flatMap((w) => w.spawns.map((s) => s.kind));
  const kinds = [...new Set(met)];
  const flows = FLOWS.filter((flow) => secret || kinds.some((kind) => FLOW_OF[kind] === flow));
  return html`<ul class="legend" aria-label=${t('Colour code')}>
    ${flows.map(
      (flow) =>
        html`<li class="flow--${flow}" title=${FLOW_INFO[flow].description}>
          ${secret ? html`<i></i>` : kinds.filter((kind) => FLOW_OF[kind] === flow).map(trafficMark)}
          <span>${FLOW_INFO[flow].label}</span>
        </li>`,
    )}
    <li title=${t('Every request comes back to the user')}>
      <i class="is-hollow"></i> ${t('Answers')}
    </li>
    ${
      hasClouds(sim)
        ? html`<li
            data-testid="cloud-legend"
            title=${t('Your cloud provider looks after these parts, day and night')}
          >
            ${cloudMark()} <span>${t('Run by your provider')}</span>
          </li>`
        : nothing
    }
  </ul>`;
}

/** Is there anything to explain about the cloud here? */
function hasClouds(sim: OpsSim): boolean {
  if (sim.level.cloudless) return false;
  const kinds = [...[...sim.nodes].map(({ kind }) => kind), ...offeredParts(sim)];
  return kinds.some((kind) => COMPONENTS[kind].managed);
}

export function advisorPanel(
  insights: Insight[],
  { live, unwarned }: { live: boolean; unwarned: boolean },
  onFocus: (nodeId: number) => void,
  onSolution: (() => void) | null,
): TemplateResult {
  const allClear = live
    ? t('All systems normal.')
    : unwarned
      ? t(
          'Every kind of traffic has a path. Will it hold? Read the forecast, and judge for yourself.',
        )
      : t('Every kind of traffic has a path. Ready when you are.');
  return html`<section class="panel advisor" aria-label=${t('Advisor')}>
    <span class="eyebrow">${t('On-call advisor')}</span>
    ${
      insights.length === 0
        ? html`<p class="quiet">${allClear}</p>`
        : html`<ul>
            ${insights.slice(0, 3).map(
              (insight) =>
                html`<li>
                  <button
                    class="insight insight--${insight.severity}"
                    ?disabled=${insight.nodeId === undefined}
                    @click=${() => insight.nodeId !== undefined && onFocus(insight.nodeId)}
                  >
                    <strong>${insight.title}</strong>
                    <span>${insight.advice}</span>
                  </button>
                </li>`,
            )}
          </ul>`
    }
    ${
      onSolution && !live
        ? html`<button class="btn btn--quiet" data-testid="see-solution" @click=${onSolution}>
            ${t('Stuck? See a solution')}
          </button>`
        : nothing
    }
  </section>`;
}

export interface InspectorActions {
  upgrade(): void;
  evolve(): void;
  setSafe(safe: boolean): void;
  setCeiling(ceiling: number): void;
  setScaling(minimum: number, scaleAt: number): void;
  sell(): void;
  move(): void;
  /** Shows how a provider builds this part. */
  explain(): void;
  close(): void;
}

function describeRegion({ name, ping }: Region): string {
  if (!isFar(ping))
    return t('They live near your servers, {ping} ms away, so a good design is all they need.', {
      ping: ping || NEAR_PING,
    });
  return t(
    'A trip to your servers and back takes {ping} ms. Only a CDN inside the {name} area can spare them that trip, and only for files.',
    { ping, name },
  );
}

export function inspectorPanel(
  sim: OpsSim,
  node: OpsNode,
  moving: boolean,
  actions: InspectorActions,
): TemplateResult {
  const spec = COMPONENTS[node.kind];
  const isInternet = node.kind === 'internet';
  const region = isInternet ? sim.regions[sim.sources.indexOf(node)] : undefined;
  const callable = offeredParts(sim)
    .filter((kind) => mayCall(node.kind, kind))
    .map((kind) => inSentence(COMPONENTS[kind].label));
  return html`<section class="panel inspector" aria-label=${t('Selected component')}>
    <header>
      ${chip(node.kind, 20)}
      <div>
        <h2>${region ? t('Users in {name}', { name: region.name }) : spec.label}</h2>
        ${isInternet ? nothing : html`<span class="quiet mono">${t('{name}, size {level}', { name: node.name, level: node.level })}</span>`}
      </div>
      <button class="btn-icon" aria-label=${t('Close')} @click=${actions.close}>
        ${icon('close', 18)}
      </button>
    </header>
    <p>${region ? describeRegion(region) : (sim.level.roles?.[node.kind] ?? spec.tagline)}</p>
    ${
      sim.topology.duty(node) === 'promoted'
        ? html`<p>
            <b>${t('Its primary is down, so it is the primary for now: it takes the writes.')}</b>
          </p>`
        : nothing
    }
    ${sim.level.copiesLag && node.kind === 'db' ? confirmSwitch(node, actions) : nothing}
    ${sim.level.ceilings && node.kind === 'limiter' ? ceilingControl(node, actions) : nothing}
    ${spec.instances ? scalingControl(node, spec.instances, actions) : nothing}
    <dl class="facts">
      ${[...placeOf(sim, node), ...facts(node, region), ...powers(sim, node)].map(
        ({ name, value, bad, gain }) =>
          html`<div class=${bad ? 'bad' : ''}>
            <dt>${name}</dt>
            <dd>${value} ${gained(gain)}</dd>
          </div>`,
      )}
    </dl>
    ${whoRunsIt(sim, node)}
    ${sim.level.cloudless ? nothing : html`${cloudNote(node.kind)} ${insideButton(node.kind, actions.explain)}`}
    ${isInternet ? nothing : abilities(sim, node)}
    ${
      callable.length > 0
        ? html`<p class="quiet">
            ${t('Can send to: {parts}. Drag its yellow dot to connect.', { parts: callable.join(', ') })}
          </p>`
        : nothing
    }
    ${isInternet ? nothing : html`${sizeAndPlace(sim, node, moving, actions)} ${evolveButton(sim, node, actions)}`}
  </section>`;
}

/** On a phone, a touched part shows what can be done with it. Its numbers are one more tap away. */
export function quickPanel(
  sim: OpsSim,
  node: OpsNode,
  actions: InspectorActions,
  onMore: () => void,
): TemplateResult {
  const { label, instances } = COMPONENTS[node.kind];
  const isInternet = node.kind === 'internet';
  const slots = slotsOf(node);
  const hasMore =
    sim.evolutionOf(node) !== null ||
    instances !== undefined ||
    (sim.level.copiesLag && node.kind === 'db') ||
    (sim.level.ceilings && node.kind === 'limiter');
  return html`<section class="panel quick" aria-label=${t('Selected component')}>
    <div class="quick__name">
      <strong>${isInternet ? t('Users') : label}</strong>
      ${!isInternet && slots > 0 ? html`<span class="mono">${node.busy} / ${slots}</span>` : nothing}
    </div>
    ${isInternet ? nothing : sizeAndPlace(sim, node, false, actions)}
    <button
      class="btn btn-icon ${hasMore ? 'is-on' : ''}"
      data-testid="details"
      aria-label=${t('Details')}
      @click=${onMore}
    >
      ${icon('more', 18)}
    </button>
  </section>`;
}

interface Fact {
  name: string;
  value: string | number;
  bad?: boolean;
  /** What one size up adds to it. */
  gain?: number | string;
}

/** In green, next to the number that an upgrade raises. */
const gained = (gain: number | string | undefined) =>
  gain
    ? html`<span class="gain" title=${t('With the upgrade')}
        >+${typeof gain === 'number' ? plain(gain) : gain}</span
      >`
    : nothing;

/** Big numbers without decimals: nobody counts them. */
const rounded = (value: number): number =>
  value < 10 ? Math.round(value * 10) / 10 : Math.floor(value);

/** Which building it stands in, on boards where one can lose power. */
function placeOf(sim: OpsSim, node: OpsNode): Fact[] {
  if (!sim.level.zones || (node.x < REGION_LEFT && !COMPONENTS[node.kind].zonal)) return [];
  if (inBothZones(node)) return [{ name: t('Zone'), value: 'A + B' }];
  const zone = node.kind === 'cdn' || node.kind === 'monitor' ? null : sim.zoneOf(node);
  return zone ? [{ name: t('Zone'), value: zone }] : [];
}

/** Why a power cut stops this part, or does not. */
function whoRunsIt(sim: OpsSim, node: OpsNode): TemplateResult | typeof nothing {
  if (placeOf(sim, node).length === 0) return nothing;
  const { instances, managed, failover } = COMPONENTS[node.kind];
  const isGroup = instances !== undefined;
  const text = isGroup
    ? inBothZones(node)
      ? t('Its servers are spread over both zones. A power cut takes half of them.')
      : t('A single server runs, in this zone. Keep at least two, and each zone has one.')
    : inBothZones(node)
      ? failover
        ? t(
            'Its active half is in zone {zone}. If that one goes dark, the other half takes over by itself.',
            { zone: node.activeZone },
          )
        : managed
          ? t('Your cloud provider runs it in both zones, so a power cut in one does not stop it.')
          : t('You run a copy of it in each zone, so a power cut in one does not stop it.')
      : t(
          'It runs on a machine in this zone, and stops when the zone loses power. Keep a spare in the other one.',
        );
  return html`<p class="quiet" data-testid="who-runs-it">${text}</p>`;
}

/** The numbers of a part, as far as they mean something. */
function facts(node: OpsNode, region: Region | undefined): Fact[] {
  const { role, hitRate, capacity } = COMPONENTS[node.kind];
  const { hits, misses, served, dropped } = node.stats;
  const slots = slotsOf(node);
  const next = oneSizeUp(node);
  const found: Fact[] = [];
  if (region) {
    found.push(
      { name: t('Traffic'), value: percentage(region.share) },
      { name: t('Late files'), value: percentage(node.slow), bad: node.slow > COMPLAINS },
    );
  }
  if (slots > 0 && node.kind !== 'internet') {
    found.push(
      {
        name: t('Slots in use'),
        value: `${node.busy} / ${slots}`,
        gain: next ? slotsOf(next) - slots : 0,
      },
      { name: t('Waiting'), value: node.waiting.length },
    );
  }
  if (served + dropped > 0) found.push({ name: t('Served'), value: served });
  if (dropped > 0) found.push({ name: t('Dropped'), value: dropped, bad: true });
  if (hitRate && hits + misses > 0)
    found.push({ name: t('Hit rate'), value: percentage(hits / (hits + misses)) });
  if (role === 'queue') {
    const room = capacity?.[node.level - 1] ?? 0;
    found.push({
      name: t('Jobs parked'),
      value: `${node.jobs.length} / ${room}`,
      gain: (capacity?.[node.level] ?? room) - room,
    });
  }
  return found;
}

/** What filters and monitoring do, which slots do not tell. */
function powers({ level }: OpsSim, node: OpsNode): Fact[] {
  const { blocks = {}, radius } = COMPONENTS[node.kind];
  const next = oneSizeUp(node);
  const percent = (part: OpsNode, kind: TrafficKind) =>
    Math.round(blockRateOf(part, kind) * 1000) / 10;
  const threats = new Set(level.waves.flatMap(({ spawns }) => spawns.map(({ kind }) => kind)));
  const found: Fact[] = (Object.keys(blocks) as TrafficKind[])
    .filter((kind) => threats.has(kind))
    .map((kind) => ({
      name: t('Stops: {traffic}', { traffic: TRAFFIC[kind].label }),
      value: `${plain(percent(node, kind))}%`,
      gain: next ? Math.round((percent(next, kind) - percent(node, kind)) * 10) / 10 : 0,
    }));
  if (radius !== undefined)
    found.push({
      name: t('Reach, in squares'),
      value: plain(rounded(radiusOf(node))),
      gain: next ? rounded(radiusOf(next) - radiusOf(node)) : 0,
    });
  return found;
}

/** The numbers to size it with. Those of a server depend on the parts behind it. */
function abilities(sim: OpsSim, node: OpsNode): TemplateResult | typeof nothing {
  const { role, instances } = COMPONENTS[node.kind];
  const met = sim.level.waves.slice(0, sim.waveIndex + 1);
  if (met.some(({ hidden }) => hidden?.rates)) return nothing;
  const waits = role === 'compute';
  if (!waits && role !== 'store' && node.kind !== 'cache') return nothing;
  const next = oneSizeUp(node);
  const most = (part: OpsNode, kind: TrafficKind) => mostPerSecond(sim, atFullSize(part), kind);
  const kinds = [...new Set(met.flatMap(({ spawns }) => spawns.map(({ kind }) => kind)))];
  const rows = kinds
    .filter((kind) => !TRAFFIC[kind].threat)
    .flatMap((kind) => {
      const now = most(node, kind);
      if (now === null) return [];
      const then = next ? most(next, kind)! : now;
      return [{ kind, now: rounded(now), gain: rounded(rounded(then) - rounded(now)) }];
    });
  if (rows.length === 0) return nothing;
  return html`<div data-testid="abilities">
    <p class="quiet">
      ${
        instances
          ? t('What it can do each second with all its servers, if it does nothing else:')
          : t('What it can do each second, if it does nothing else:')
      }
    </p>
    <ul class="board-list">
      ${rows.map(
        ({ kind, now, gain }) =>
          html`<li class="ability">
            ${trafficMark(kind)}<span>${TRAFFIC[kind].label}</span>
            <span class="num">${plain(now)}/s ${gained(gain)}</span>
          </li>`,
      )}
    </ul>
    ${
      waits
        ? html`<p class="quiet">
            ${t('It keeps a slot while it waits for the parts behind it. The faster they are, the more it can do.')}
          </p>`
        : nothing
    }
  </div>`;
}

/** Upgrade, move and sell. */
function sizeAndPlace(
  sim: OpsSim,
  node: OpsNode,
  moving: boolean,
  actions: InspectorActions,
): TemplateResult {
  const cost = upgradeCost(node.kind, node.level);
  return html`<div class="row">
    <button
      class="btn"
      ?disabled=${cost === null || sim.cash < cost}
      @click=${actions.upgrade}
      title=${t('Upgrade (U)')}
    >
      ${icon('up', 16)}
      ${cost === null ? t('Max size') : t('Upgrade {cost}', { cost: money(cost) })}
    </button>
    <button
      class="btn btn-icon ${moving ? 'is-on' : ''}"
      ?disabled=${sim.phase !== 'build'}
      title=${sim.phase === 'build' ? t('Move (M)') : t('Moving is only possible between waves')}
      aria-label=${t('Move')}
      @click=${actions.move}
    >
      ${icon('move', 16)}
    </button>
    <button
      class="btn btn-icon"
      title=${t('Sell for {price} (Delete)', { price: money(refundValue(node)) })}
      aria-label=${t('Sell')}
      @click=${actions.sell}
    >
      ${icon('trash', 16)}
    </button>
  </div>`;
}

function evolveButton(
  sim: OpsSim,
  node: OpsNode,
  actions: InspectorActions,
): TemplateResult | typeof nothing {
  const evolution = sim.evolutionOf(node);
  if (!evolution) return nothing;
  return html`<button
    class="btn"
    data-testid="evolve"
    ?disabled=${sim.cash < evolution.cost}
    title=${t('Same place, same links. You pay the difference.')}
    @click=${actions.evolve}
  >
    ${icon(evolution.into, 16)}
    ${t('Evolve to {label} {cost}', { label: inSentence(COMPONENTS[evolution.into].label), cost: money(evolution.cost) })}
  </button>`;
}

/** When does a database say “done”? */
function confirmSwitch(node: OpsNode, actions: InspectorActions): TemplateResult {
  const option = (safe: boolean, label: string) =>
    html`<button
      class="btn ${node.safe === safe ? 'is-on' : ''}"
      aria-pressed=${node.safe === safe}
      @click=${() => actions.setSafe(safe)}
    >
      ${label}
    </button>`;
  return html`<div class="confirm" role="group" aria-label=${t('When is a write confirmed?')}>
    <strong>${t('Confirm a write')}</strong>
    <div>${option(false, t('Fast'))}${option(true, t('Safe'))}</div>
    <p class="quiet">
      ${
        node.safe
          ? t('Once a copy has it too. Slower, and refused when no copy is up.')
          : t('At once. If this database dies, the last 3 seconds of writes are lost.')
      }
    </p>
  </div>`;
}

const CEILING_STEP = 5;
/** Where the control starts when there is no ceiling yet. */
const FIRST_CEILING = 60;

/** How many requests may be in progress before the rest are turned away politely? */
function ceilingControl({ ceiling }: OpsNode, actions: InspectorActions): TemplateResult {
  return html`<div class="confirm" role="group" aria-label=${t('Ceiling')}>
    <strong>${t('Ceiling')}</strong>
    ${
      ceiling === 0
        ? html`<button class="btn" @click=${() => actions.setCeiling(FIRST_CEILING)}>
            ${t('Set a ceiling')}
          </button>`
        : html`<div class="confirm__steps">
            <button
              class="btn"
              aria-label=${t('Lower')}
              ?disabled=${ceiling <= CEILING_STEP}
              @click=${() => actions.setCeiling(ceiling - CEILING_STEP)}
            >
              −
            </button>
            <output class="mono">${ceiling}</output>
            <button
              class="btn"
              aria-label=${t('Higher')}
              @click=${() => actions.setCeiling(ceiling + CEILING_STEP)}
            >
              +
            </button>
            <button class="btn" @click=${() => actions.setCeiling(0)}>${t('Off')}</button>
          </div>`
    }
    <p class="quiet">
      ${
        ceiling === 0
          ? t('Everybody gets in, even when nobody can be served.')
          : t(
              'At most {ceiling} requests in progress behind it. Everybody else is asked to come back later, at a tenth of the price of a failure.',
              { ceiling },
            )
      }
    </p>
  </div>`;
}

const SCALE_STEP = 5;

function scalingControl(
  node: OpsNode,
  sizes: readonly number[],
  actions: InspectorActions,
): TemplateResult {
  const { minimum, instances, level } = node;
  const max = sizes[level - 1]!;
  const percent = Math.round(node.scaleAt * 100);
  const steps = (
    label: string,
    value: string,
    less: (() => void) | null,
    more: (() => void) | null,
  ) =>
    html`<div class="confirm__steps" role="group" aria-label=${label}>
      <span>${label}</span>
      <button class="btn" aria-label=${t('Lower')} ?disabled=${!less} @click=${less}>−</button>
      <output class="mono">${value}</output>
      <button class="btn" aria-label=${t('Higher')} ?disabled=${!more} @click=${more}>+</button>
    </div>`;
  const keep = (count: number) => () => actions.setScaling(count, node.scaleAt);
  const addAt = (value: number) => () => actions.setScaling(minimum, value / 100);
  return html`<div class="confirm scaling" data-testid="scaling">
    <strong
      >${t('{instances} running, {max} at most', { instances, max })}
      ${gained((sizes[level] ?? max) - max)}</strong
    >
    ${steps(
      t('Always keep'),
      String(minimum),
      minimum > 1 ? keep(minimum - 1) : null,
      minimum < max ? keep(minimum + 1) : null,
    )}
    ${steps(
      t('Add more above'),
      percentage(node.scaleAt),
      percent > SCALING.lowest * 100 ? addAt(percent - SCALE_STEP) : null,
      percent < SCALING.highest * 100 ? addAt(percent + SCALE_STEP) : null,
    )}
    <p class="quiet">
      ${
        percent < 60
          ? t('Grows early: ready for a rush, and often half empty.')
          : percent > 80
            ? t('Grows late: cheap, and a rush will hurt.')
            : t(
                'New servers take a moment to start. The ones you keep are ready, and each costs ${price} after the first.',
                { price: KEPT_PRICE },
              )
      }
    </p>
  </div>`;
}

const helps = (kind: ComponentKind) => {
  const flow = COMPONENTS[kind].helps;
  return flow
    ? html`<span class="flow--${flow}"
        ><b>${t('For {label}', { label: inSentence(FLOW_INFO[flow].label) })}</b></span
      >`
    : nothing;
};

export function palette(
  sim: OpsSim,
  placing: ComponentKind | null,
  actions: {
    taping: boolean;
    tape: () => void;
    /** `from`: where on the screen the press began, if it was one. */
    pick: (kind: ComponentKind | null, from?: Point) => void;
  },
): TemplateResult {
  return html`<nav class="palette" aria-label=${t('Components')}>
    <button
      class="part part--tape ${actions.taping ? 'is-on' : ''}"
      aria-pressed=${actions.taping}
      data-testid="tape"
      @click=${actions.tape}
    >
      <span class="chip tape-chip">${icon('tape', 24)}</span>
      <span class="part__name">${t('Tape')}</span>
      <span class="part__price mono">${t('Free')}</span>
      <kbd>G</kbd>
      <span class="tip" role="tooltip">
        <strong>${t('Tape')}</strong>
        <span
          >${t('Pull it across arrows to bundle them. One more arrow then connects them all.')}</span
        >
        <span class="quiet">${t('Or select an arrow, add others with Shift, and press G.')}</span>
      </span>
    </button>
    ${offeredParts(sim).map((kind, i) => {
      const spec = COMPONENTS[kind];
      const affordable = sim.cash >= spec.price;
      const isNew = sim.level.introduces.includes(kind);
      return html`<button
        class="part ${placing === kind ? 'is-on' : ''}
          ${affordable ? '' : 'is-poor'}"
        data-kind=${kind}
        aria-pressed=${placing === kind}
        @pointerdown=${(e: PointerEvent) => actions.pick(kind, { x: e.clientX, y: e.clientY })}
        @pointercancel=${() => actions.pick(null) /* The finger scrolls the list. */}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') actions.pick(kind);
        }}
      >
        ${isNew ? html`<span class="part__new">${t('New')}</span>` : nothing} ${chip(kind, 24)}
        ${spec.managed && !sim.level.cloudless ? cloudMark() : nothing}
        <span class="part__name">${spec.label}</span>
        <span class="part__price mono">${money(spec.price)}</span>
        <kbd>${PALETTE_KEYS[i]?.toUpperCase()}</kbd>
        <span class="tip" role="tooltip">
          <strong>${spec.label}</strong>
          <span>${spec.tagline}</span>
          ${helps(kind)}
          <span class="quiet"
            >${t('In the wild: {realWorld}.', { realWorld: spec.realWorld })}</span
          >
        </span>
      </button>`;
    })}
  </nav>`;
}
