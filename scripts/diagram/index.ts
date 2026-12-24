import { z } from 'zod';
import { COMPONENTS } from '../../src/core/ops/components';
import { FLOWS, FLOW_INFO } from '../../src/core/ops/flows';
import { linksIn } from '../../src/core/ops/library/system';
import { checkLinkKinds, mayCall } from '../../src/core/ops/routing';
import { PARTS } from '../../src/core/ops/stage';
import type { ComponentKind } from '../../src/core/ops/types';
import { ICONS } from '../../src/client/ui/icons';
import { FLOW_COLORS, FONT_SANS, THEME, componentColor } from '../../src/client/ui/theme';
import { layout } from './layout';
import type { Point } from './layout';

const kind = z.enum(PARTS as [ComponentKind, ...ComponentKind[]]);

/** An architecture as text. `AGENTS.md` explains it. */
const DiagramSchema = z.strictObject({
  title: z.string().trim().min(1).max(80),
  /** A kind of component, or that and what to write under it. */
  parts: z.record(
    z.string().regex(/^[a-z][a-z0-9-]*$/i, 'Use one word, without spaces'),
    z.union([kind, z.tuple([kind, z.string().trim().min(1).max(28)])]),
  ),
  wires: z.array(
    z.string().regex(/^[^>]*[^>\s]\s*>\s*[^>\s][^>]*$/, 'Write it as "web > cache db"'),
  ),
});

interface Box {
  kind: ComponentKind;
  label: string;
}

/** The users, once or by region: `www`, `www2`… */
const USERS = /^www\d*$/;

const COLUMN = 150;
const ROW = 104;
const TILE = 52;
const MARGIN = 56;
const HEADER = 44;
const FOOTER = 30;

type Outcome =
  /** `notes`: links that can make sense, but that the game does not have. */
  { svg: string; notes: string[] } | { problems: string[] };

/** Draws a diagram, or says all that is wrong with it. */
export function drawDiagram(source: unknown): Outcome {
  const read = DiagramSchema.safeParse(source);
  if (!read.success) {
    return {
      problems: read.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`),
    };
  }
  const { title, parts, wires } = read.data;
  const links = linksIn(wires);
  const boxes = new Map<string, Box>();
  for (const name of new Set(links.flat())) {
    if (USERS.test(name)) boxes.set(name, { kind: 'internet', label: 'Users' });
  }
  for (const [name, part] of Object.entries(parts)) {
    const [kind, label] = typeof part === 'string' ? [part, COMPONENTS[part].label] : part;
    boxes.set(name, { kind, label });
  }
  const problems = problemsOf(boxes, links);
  if (problems.length > 0) return { problems };
  const notes = links
    .filter(([from, to]) => !mayCall(boxes.get(from)!.kind, boxes.get(to)!.kind))
    .map(([from, to]) => `${from} > ${to}: drawn, but no level of the game links these two.`);
  return { svg: draw(title, boxes, links), notes };
}

/** Wrong in any system. The other links that the game refuses are only simplifications. */
const isMistake = (from: ComponentKind, to: ComponentKind): boolean =>
  !mayCall(from, to) &&
  (from === 'internet' ||
    from === 'lb' ||
    to === 'internet' ||
    from === 'monitor' ||
    to === 'monitor' ||
    mayCall(to, from));

function problemsOf(boxes: Map<string, Box>, links: readonly [string, string][]): string[] {
  const unknown = [...new Set(links.flat())].filter((name) => !boxes.has(name));
  if (unknown.length > 0) return unknown.map((name) => `${name}: no part has this name.`);
  const mistakes = links.flatMap(([from, to]) => {
    const [asks, answers] = [boxes.get(from)!.kind, boxes.get(to)!.kind];
    const allowed = checkLinkKinds(asks, answers);
    return !allowed.ok && isMistake(asks, answers) ? [`${from} > ${to}: ${allowed.reason}`] : [];
  });

  if (mistakes.length > 0) return mistakes;

  const problems: string[] = [];
  const seen = new Set<string>();
  const visit = (name: string, path: readonly string[]): void => {
    if (path.includes(name))
      problems.push(`${[...path, name].join(' > ')}: a loop. Draw only the way that requests go.`);
    else if (!seen.has(name)) {
      for (const [from, to] of links) if (from === name) visit(to, [...path, name]);
      seen.add(name);
    }
  };
  for (const name of boxes.keys()) if (USERS.test(name)) visit(name, []);
  for (const [name, { kind }] of boxes) {
    if (!seen.has(name) && kind !== 'monitor') problems.push(`${name}: no request can reach it.`);
  }
  return problems;
}

function draw(title: string, boxes: Map<string, Box>, links: readonly [string, string][]): string {
  // Monitoring has no wires: it stands apart, under the rest.
  const wired = [...boxes.keys()].filter((name) => boxes.get(name)!.kind !== 'monitor');
  const placed = layout(wired, links);
  const points = [...placed.boxes.values(), ...placed.routes.flat()];
  const top = Math.min(...points.map(({ y }) => y));
  const bottom = Math.max(...points.map(({ y }) => y));
  const last = Math.max(...points.map(({ x }) => x));
  const watching = [...boxes.keys()].filter((name) => boxes.get(name)!.kind === 'monitor');
  for (const [i, name] of watching.entries()) placed.boxes.set(name, { x: i, y: bottom + 1 });
  const rows = bottom - top + (watching.length > 0 ? 1 : 0);

  const width = Math.max(last, watching.length - 1) * COLUMN + TILE + 2 * MARGIN;
  const height = rows * ROW + TILE + 2 * MARGIN + HEADER + FOOTER;
  const at = ({ x, y }: Point): Point => ({
    x: Math.round(MARGIN + TILE / 2 + x * COLUMN),
    y: Math.round(HEADER + MARGIN + TILE / 2 + (y - top) * ROW),
  });
  const flows = FLOWS.filter((flow) =>
    [...boxes.values()].some(({ kind }) => COMPONENTS[kind].helps === flow),
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(title)}" font-family="${escape(FONT_SANS)}">
<rect width="${width}" height="${height}" rx="14" fill="${THEME.paper}"/>
<text x="${MARGIN / 2}" y="40" font-size="22" font-weight="700" fill="${THEME.ink}">${escape(title)}</text>
<g fill="none" stroke="${THEME.wire}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
${placed.routes.map((route) => wire(route.map(at))).join('\n')}
</g>
${[...boxes].map(([name, box]) => tile(box, at(placed.boxes.get(name)!))).join('\n')}
<g font-size="12" fill="${THEME.muted}">
${flows
  .map(
    (flow, i) =>
      `<circle cx="${MARGIN / 2 + 5 + i * 84}" cy="${height - 24}" r="5" fill="${FLOW_COLORS[flow]}"/><text x="${MARGIN / 2 + 16 + i * 84}" y="${height - 20}">${escape(FLOW_INFO[flow].label)}</text>`,
  )
  .join('\n')}
</g>
</svg>
`;
}

/** From the right of a box to the left of the next one, level where it passes between others. */
function wire(points: readonly Point[]): string {
  const start = { ...points[0]!, x: points[0]!.x + TILE / 2 };
  const end = { ...points.at(-1)!, x: points.at(-1)!.x - TILE / 2 - 3 };
  const stops = [start, ...points.slice(1, -1), end];
  const curves = stops.slice(1).map(({ x, y }, i) => {
    const from = stops[i]!;
    const middle = Math.round((from.x + x) / 2);
    return `C${middle} ${from.y} ${middle} ${y} ${x} ${y}`;
  });
  return `<path d="M${start.x} ${start.y}${curves.join('')}M${end.x - 7} ${end.y - 5}L${end.x} ${end.y}L${end.x - 7} ${end.y + 5}"/>`;
}

function tile({ kind, label }: Box, { x, y }: Point): string {
  const users = kind === 'internet';
  const corner = -TILE / 2;
  return `<g transform="translate(${x} ${y})"><rect x="${corner}" y="${corner}" width="${TILE}" height="${TILE}" rx="11" fill="${users ? THEME.ink : THEME.panel}" stroke="${THEME.ink}" stroke-width="2.5"/><path transform="translate(-15 -15) scale(1.25)" d="${ICONS[kind]}" fill="none" stroke="${users ? THEME.panel : componentColor(kind)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text y="${TILE / 2 + 17}" font-size="13" font-weight="600" text-anchor="middle" fill="${THEME.ink}" stroke="${THEME.paper}" stroke-width="4" paint-order="stroke">${escape(label)}</text></g>`;
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
