import { plain, t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import { peakRate } from '../../core/ops/arrivals';
import type { TemplateResult } from 'lit';
import { TICKS_PER_SECOND } from '../../core/ops/types';
import type { Targets } from '../../core/ops/reward';
import type { OpsSim } from '../../core/ops/sim';
import { canTurn, fillScreen } from '../ui/device';
import '../ui/install-game';
import { icon } from '../ui/icons';
import type { IconName } from '../ui/icons';
import { incidentsOf, trafficMark } from './panels';
import { meters, speedGauge } from './top-bar';

/** What lies over the board on a phone. Only one at a time. */
export type Sheet = 'wave' | 'settings' | 'part' | null;

interface HudState {
  paused: boolean;
  /** Power of two: 0 is normal speed. */
  speed: number;
  sheet: Sheet;
  canUndo: boolean;
  /** The advisor has something to say. */
  alerts: number;
  /** The player may still say how full a part will be. */
  mayCall: boolean;
  /** What the board may cost for each grade. */
  targets: Targets | undefined;
  knowsGrades: boolean;
}

interface HudActions {
  playOrPause(): void;
  setSpeed(speed: number): void;
  open(sheet: Sheet): void;
  undo(): void;
}

/** What a tap on the speed goes through: normal, double, four times, half. */
const NEXT_SPEED = new Map([
  [0, 1],
  [1, 2],
  [2, -1],
]);

/** A phone on its side: the board fills the screen, and the thumbs have what they need on its edges. */
export function phoneHud(sim: OpsSim, state: HudState, actions: HudActions): TemplateResult {
  const { sheet, canUndo, alerts } = state;
  const toggle = (which: Sheet) => () => actions.open(sheet === which ? null : which);
  const waiting = sim.phase === 'build' || state.paused;
  return html`<div class="hud__top">${meters(sim, state)}</div>
    <div class="hud__rail">
      ${round('gear', t('Settings'), toggle('settings'), { on: sheet === 'settings' })}
      ${round('wave', t('The wave and advice'), toggle('wave'), { on: sheet === 'wave', badge: alerts })}
      ${canUndo ? round('undo', t('Undo'), actions.undo, { testId: 'undo' }) : nothing}
      <button
        class="hud__speed mono"
        aria-label=${t('Game speed')}
        @click=${() => actions.setSpeed(NEXT_SPEED.get(state.speed) ?? 0)}
      >
        ×${plain(Number((2 ** state.speed).toFixed(2)))}
      </button>
      <button
        class="hud__play ${waiting ? 'is-waiting' : ''}"
        data-testid=${sim.phase === 'build' ? 'start-wave' : 'pause'}
        aria-label=${sim.phase === 'build' ? t('Start the wave') : state.paused ? t('Resume') : t('Pause')}
        ?disabled=${sim.finished}
        @click=${actions.playOrPause}
      >
        ${icon(waiting ? 'play' : 'pause', 34)}
      </button>
    </div>
    ${sheet ? nothing : wavePill(sim, state.mayCall, toggle('wave'))}`;
}

function round(
  name: IconName,
  label: string,
  press: () => void,
  { on = false, badge = 0, testId = `hud-${name}` } = {},
): TemplateResult {
  return html`<button
    class="hud__button ${on ? 'is-on' : ''}"
    data-testid=${testId}
    aria-label=${label}
    @click=${press}
  >
    ${icon(name, 22)}${badge > 0 ? html`<b>${badge}</b>` : nothing}
  </button>`;
}

/** What comes next, next to the users it comes from. While it runs, how far it is. */
function wavePill(
  sim: OpsSim,
  mayCall: boolean,
  open: () => void,
): TemplateResult | typeof nothing {
  const { wave, waveIndex, level, phase, waveTick } = sim;
  if (!wave) return nothing;
  const live = phase === 'wave';
  const trouble = incidentsOf(wave).length;
  const progress = live ? Math.min(1, waveTick / TICKS_PER_SECOND / wave.duration) : 0;
  const peaks = [...Map.groupBy(wave.spawns, ({ kind }) => kind)].map(
    ([kind, spawns]) => [kind, peakRate(spawns, wave)] as const,
  );
  return html`<button
    class="hud__wave ${live ? 'is-live' : ''}"
    data-testid="wave-pill"
    aria-label=${t('The wave and advice')}
    style="--done:${progress * 100}%"
    @click=${open}
  >
    <b class="mono">${waveIndex + 1}/${level.waves.length}</b>
    ${
      live
        ? nothing
        : wave.hidden?.rates
          ? html`<span>?</span>`
          : peaks.map(([kind, rate]) => html`<span>${trafficMark(kind)}${plain(rate)}</span>`)
    }
    ${!live && trouble > 0 ? html`<span class="is-trouble" title=${t('Trouble announced')}>${icon('zeroday', 15)}${trouble}</span>` : nothing}
    ${mayCall ? html`<em class="tag">${t('Call it')}</em>` : nothing}
  </button>`;
}

interface Settings {
  title: string;
  company: string;
  speed: number;
  muted: boolean;
  /** Null when the lane holds nothing to take apart. */
  flat: boolean | null;
  legend: TemplateResult;
}

interface SettingsActions {
  setSpeed(speed: number): void;
  toggleSound(): void;
  toggleFlat(): void;
  brief: (() => void) | null;
  leave(): void;
  close(): void;
}

/** Everything that nobody needs in the middle of a wave. */
export function settingsSheet(settings: Settings, actions: SettingsActions): TemplateResult {
  const { title, company, muted, flat, speed, legend } = settings;
  const row = (name: IconName, label: string, press: () => void, testId?: string) =>
    html`<button class="btn" data-testid=${testId ?? nothing} @click=${press}>
      ${icon(name, 18)} ${label}
    </button>`;
  return html`<section class="panel settings" data-testid="settings">
    <header class="row">
      <div>
        <h1>${title}</h1>
        <span class="quiet">${company}</span>
      </div>
      <button class="btn-icon" aria-label=${t('Close')} @click=${actions.close}>
        ${icon('close')}
      </button>
    </header>
    ${row(muted ? 'mute' : 'sound', muted ? t('Unmute') : t('Mute'), actions.toggleSound)}
    ${actions.brief ? row('help', t('Briefing'), actions.brief) : nothing}
    ${
      flat === null
        ? nothing
        : row(
            'layers',
            flat ? t('Simple view') : t('Under the hood'),
            actions.toggleFlat,
            'under-the-hood',
          )
    }
    ${canTurn() ? row('expand', t('Full screen'), () => void fillScreen()) : nothing}
    ${canTurn() ? nothing : html`<install-game></install-game>`}
    ${row('back', t('Leave'), actions.leave)}
    <div class="settings__speed">${t('Game speed')} ${speedGauge(speed, actions.setSpeed)}</div>
    <p class="quiet">${t('Drag the board to move it. Pinch to zoom.')}</p>
    ${legend}
  </section>`;
}

/** Upright, there is no room for a board. Those who insist may go on. */
export function turnPhone(onStay: () => void): TemplateResult {
  return html`<div class="turn" role="dialog" aria-label=${t('Turn your phone')} data-testid="turn">
    <span class="turn__phone">${icon('turn', 92)}</span>
    <h2>${t('Turn your phone')}</h2>
    <p>${t('The whiteboard is wide. Hold your phone on its side to see all of it.')}</p>
    ${
      canTurn()
        ? html`<button class="btn btn--go" @click=${() => void fillScreen()}>
            ${t('Turn it for me')}
          </button>`
        : nothing
    }
    <button class="btn btn--quiet" data-testid="stay-upright" @click=${onStay}>
      ${t('Stay upright')}
    </button>
  </div>`;
}
