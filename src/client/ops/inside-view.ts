import { html, nothing, svg } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import { COMPONENTS } from '../../core/ops/components';
import { INSIDES } from '../../core/ops/insides';
import type { Inside } from '../../core/ops/insides';
import { linksIn } from '../../core/ops/library/system';
import type { ComponentKind, Point } from '../../core/ops/types';
import { t } from '../../core/shared/i18n';
import { chip } from '../ui/chip';
import { cloudShape } from '../ui/cloud';
import { icon, ICONS } from '../ui/icons';
import { componentColor } from '../ui/theme';

const COLUMN = 116;
const ROW = 78;
const TILE = 40;
/** Letters on one line of a name. */
const LINE = 14;

/** Opens the inside of a component. Those that no provider sells have none. */
export function insideButton(
  kind: ComponentKind,
  onOpen: () => void,
): TemplateResult | typeof nothing {
  if (!INSIDES[kind]) return nothing;
  return html`<button
    class="btn inside-open"
    data-testid="how-it-is-done"
    aria-haspopup="dialog"
    @click=${onOpen}
  >
    ${icon('book', 16)} ${t('How it is done')}
  </button>`;
}

/** How a provider builds this component: a drawing, and what happens in it. */
export function insideView(kind: ComponentKind, onClose: () => void): TemplateResult | null {
  const inside = INSIDES[kind];
  if (!inside) return null;
  const row = (term: string, text: string) =>
    html`<div>
      <dt>${term}</dt>
      <dd>${text}</dd>
    </div>`;
  return html`<article class="brief inside" data-testid="inside">
    <header>
      ${chip(kind, 24)}
      <div>
        <span class="eyebrow">${t('How a cloud provider does it')}</span>
        <h1>${COMPONENTS[kind].label}</h1>
      </div>
    </header>
    <div class="inside__body">
      ${drawInside(inside)}
      <dl>
        ${row(t('How it works'), inside.works)} ${row(t('If a machine dies'), inside.fails)}
        ${row(t('Still your job'), inside.yours)}
        ${inside.details?.map(({ name, text }) => row(name, text))}
      </dl>
    </div>
    <footer>
      <button class="btn btn--go" @click=${onClose}>${t('Close')}</button>
    </footer>
  </article>`;
}

function drawInside({ columns, wires, copies = [] }: Inside): SVGTemplateResult {
  const rows = Math.max(...columns.map((column) => column.length));
  const width = columns.length * COLUMN;
  const height = rows * ROW;
  const places = new Map<string, Point>(
    columns.flatMap((column, i) =>
      column.map(({ id }, k): [string, Point] => [
        id,
        { x: (i + 0.5) * COLUMN, y: height / 2 + (k - (column.length - 1) / 2) * ROW - 13 },
      ]),
    ),
  );
  const between = (links: readonly string[]) =>
    linksIn(links).map(([from, to]) => [places.get(from)!, places.get(to)!] as const);
  const steps = columns.map((column) => column.map(({ label }) => label).join(', '));
  return svg`<svg class="inside__drawing" viewBox="0 0 ${width} ${height}" style="max-width:${width * 1.35}px"
    role="img" aria-label=${steps.join(' → ')}>
    ${between(copies).map(
      ([a, b]) =>
        svg`<path class="inside__copy" d="M${a.x + 9} ${a.y}C${a.x + 44} ${a.y + 12} ${b.x + 44} ${b.y - 12} ${b.x + 9} ${b.y}" />`,
    )}
    ${between(wires).map(([a, b]) => wire(a, b))}
    ${columns.flat().map((box) => tile(box, places.get(box.id)!))}
  </svg>`;
}

function wire(a: Point, b: Point): SVGTemplateResult {
  const [start, end] = [a.x + TILE / 2, b.x - TILE / 2 - 3];
  const middle = (start + end) / 2;
  return svg`<path class="inside__wire" d="M${start} ${a.y}C${middle} ${a.y} ${middle} ${b.y} ${end} ${b.y}M${end - 5} ${b.y - 4}L${end} ${b.y}L${end - 5} ${b.y + 4}" />`;
}

function tile({ look, label, outside }: Inside['columns'][number][number], { x, y }: Point) {
  const corner = -TILE / 2;
  return svg`<g class="inside__tile ${outside ? '' : 'is-rented'}" transform="translate(${x} ${y})">
    <rect x=${corner} y=${corner} width=${TILE} height=${TILE} rx="9" />
    <path transform="translate(-12 -12)" d=${ICONS[look]} stroke=${componentColor(look)} />
    ${outside ? nothing : svg`<g transform="translate(${corner - 6} ${corner - 7}) scale(0.62)">${cloudShape()}</g>`}
    ${linesOf(label).map((line, i) => svg`<text y=${TILE / 2 + 14 + i * 13}>${line}</text>`)}
  </g>`;
}

/** A name on one line, or on two of about the same length. */
export function linesOf(label: string): string[] {
  if (label.length <= LINE) return [label];
  const cuts = [...label.matchAll(/ /g)].map(({ index }) => index);
  const longest = (cut: number) => Math.max(cut, label.length - cut - 1);
  const [cut] = cuts.sort((a, b) => longest(a) - longest(b));
  return cut === undefined ? [label] : [label.slice(0, cut), label.slice(cut + 1)];
}
