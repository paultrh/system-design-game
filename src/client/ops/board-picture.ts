import { t } from '../../core/shared/i18n';
import { html, nothing, svg } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import type { Scenario } from '../../core/ops/level';
import { isRentedIn } from '../../core/ops/flat';
import type { Build, Drawn, Part } from '../../core/ops/solution';
import { LANE, REGION_LEFT, zonesBesideLane } from '../../core/ops/regions';
import type { Point } from '../../core/ops/types';
import { cloudShape } from '../ui/cloud';
import { ICONS } from '../ui/icons';
import { componentColor } from '../ui/theme';
import { laneName, TAPE_STRIP } from './board-renderer';
import { wirePoints } from '../../core/ops/wires';

/** Pixels per square, and the size of a part. */
const CELL = 56;
const TILE = 34;
/** On a phone, a picture shrinks to this and then scrolls sideways. */
const READABLE = 0.55;
/** Free squares around the parts. */
const MARGIN = 0.75;
/** The lane between the zones, in squares. */
const LANE_TOP = LANE.top - 0.5;
const LANE_HEIGHT = LANE.bottom + 0.5 - LANE_TOP;

/**
 * The board before one wave, with what is new in yellow. `frame` is the last board, so that all
 * the pictures of a solution have the same scale.
 */
export function boardPicture(
  level: Scenario,
  before: Build,
  now: Build,
  frame: Build,
  label: string,
): TemplateResult {
  const xs = [...frame.parts, ...frame.tapes].map(({ x }) => x);
  const ys = [...frame.parts, ...frame.tapes].map(({ y }) => y);
  const left = Math.min(...xs) - MARGIN;
  const top = Math.min(...ys) - MARGIN;
  const width = Math.max(...xs) + MARGIN - left;
  // One more line for the last name.
  const height = Math.max(...ys) + MARGIN + 0.1 - top;
  const old = new Map(before.parts.map((part) => [part.id, part]));
  const known = new Set(before.links.map(String));
  const px = (cells: number) => cells * CELL;
  const isSplit = level.zones && top < LANE_TOP - 1 && top + height > LANE_TOP + LANE_HEIGHT + 1;
  // The users stand outside the region, and so outside its zones.
  const region = Math.max(left, REGION_LEFT - 0.5);
  return html`<div class="plan">
    <svg
      viewBox="${px(left)} ${px(top)} ${px(width)} ${px(height)}"
      style="min-width:${px(width) * READABLE}px;max-width:${px(width)}px"
      role="img"
      aria-label=${label}
    >
      ${
        isSplit
          ? svg`<path class="plan__zones" d="M${px(region)} ${px(top)}v${px(height)}" />
              <rect class="plan__lane" x=${px(region)} y=${px(LANE_TOP)} width=${px(left + width - region)} height=${px(LANE_HEIGHT)} />
              <text class="plan__zone is-both" x=${px(left + width) - 8} y=${px(LANE_TOP) + 16}>${laneName(level.zones)}</text>
              ${zonesBesideLane(level.zones).map(({ zone, from, to }) => {
                const y =
                  to <= LANE.top
                    ? px(Math.max(top, from - 0.5)) + 16
                    : px(Math.min(top + height, to - 0.5)) - 8;
                return svg`<text class="plan__zone" x=${px(region) + 8} y=${y}>${t('Zone {zone}', { zone })}</text>`;
              })}`
          : nothing
      }
      ${now.arrows.map((arrow) =>
        wire(
          arrow,
          arrow.links.some((link) => !known.has(link)),
        ),
      )}
      ${now.tapes.map(strip)}
      ${now.parts.map((part) => tile(part, old.get(part.id), isRentedIn(level, part.kind)))}
    </svg>
  </div>`;
}

function strip({ x, y }: Point): SVGTemplateResult {
  const [width, height] = [TAPE_STRIP.width * CELL, TAPE_STRIP.height * CELL];
  return svg`<rect class="plan__tape" x=${x * CELL - width / 2} y=${y * CELL - height / 2} width=${width} height=${height} rx="2" />`;
}

function wire({ from, to }: Drawn, isNew: boolean): SVGTemplateResult {
  const points = wirePoints(from, to).map(({ x, y }) => `${x * CELL} ${y * CELL}`);
  return svg`<path class="plan__wire ${isNew ? 'is-new' : ''}" d="M${points.join('L')}" />`;
}

function tile(part: Part, old: Part | undefined, cloud: boolean): SVGTemplateResult {
  const { kind, name, x, y, level, minimum } = part;
  const look = kind === 'internet' ? 'is-users' : old?.kind === kind ? '' : 'is-new';
  const grew = level > (old?.level ?? 1);
  const color = look ? 'currentColor' : componentColor(kind);
  const half = TILE / 2;
  return svg`<g class="blueprint__tile ${look}" transform="translate(${x * CELL} ${y * CELL})">
    <rect x=${-half} y=${-half} width=${TILE} height=${TILE} rx="8" />
    <path transform="translate(-10.5 -10.5) scale(0.875)" d=${ICONS[kind]} stroke=${color} />
    <text class="plan__name" y=${half + 12}>${name}</text>
    ${
      cloud
        ? svg`<g transform="translate(${-half - 7} ${-half - 8}) scale(0.7)">${cloudShape()}</g>`
        : nothing
    }
    ${
      level > 1
        ? svg`<g class="plan__size ${grew ? 'is-new' : ''}" transform="translate(${half} ${-half})">
            <circle r="9" /><text y="4">${level}</text>
          </g>`
        : nothing
    }
    ${
      minimum > 1
        ? svg`<text class="plan__minimum" x=${half - 12} y=${-half - 5}>${t('{count} or more', { count: minimum })}</text>`
        : nothing
    }
  </g>`;
}
