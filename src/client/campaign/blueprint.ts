import { svg } from 'lit';
import type { SVGTemplateResult } from 'lit';
import { blueprintOf } from '../../core/ops/blueprint';
import type { Tile } from '../../core/ops/blueprint';
import type { Lesson } from '../../core/ops/level';
import { ICONS } from '../ui/icons';
import { componentColor } from '../ui/theme';

const WIDTH = 320;
const HEIGHT = 128;
const TILE = 30;
const COLUMN = 62;
const ROW = 38;
/** Room kept free around the drawing. */
const MARGIN = 26;

/** The architecture of a level as a thumbnail. What the level teaches is highlighted. */
export function blueprint(level: Lesson): SVGTemplateResult {
  const { tiles, wires, columns, rows } = blueprintOf(level);
  const width = (columns - 1) * COLUMN + TILE;
  const height = (rows - 1) * ROW + TILE;
  const scale = Math.min(1, (WIDTH - MARGIN) / width, (HEIGHT - MARGIN) / height);
  const at = (tile: Tile) => ({
    x: (tile.column - (columns - 1) / 2) * COLUMN,
    y: tile.row * ROW,
  });
  return svg`<svg class="blueprint" viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true">
    <g transform="translate(${WIDTH / 2} ${HEIGHT / 2}) scale(${scale})">
      <g class="blueprint__wires">
        ${wires.map(([from, to]) => wire(at(tiles[from]!), at(tiles[to]!)))}
      </g>
      ${tiles.map((tile) => drawTile(tile, at(tile)))}
    </g>
  </svg>`;
}

function wire(a: { x: number; y: number }, b: { x: number; y: number }): SVGTemplateResult {
  const middle = (a.x + b.x) / 2;
  return svg`<path d="M${a.x} ${a.y}C${middle} ${a.y} ${middle} ${b.y} ${b.x} ${b.y}" />`;
}

function drawTile({ kind, isNew }: Tile, { x, y }: { x: number; y: number }): SVGTemplateResult {
  const look = kind === 'internet' ? 'is-users' : isNew ? 'is-new' : '';
  const color = look ? 'currentColor' : componentColor(kind);
  return svg`<g class="blueprint__tile ${look}" transform="translate(${x} ${y})">
    <rect x=${-TILE / 2} y=${-TILE / 2} width=${TILE} height=${TILE} rx="7" />
    <path transform="translate(-9 -9) scale(0.75)" d=${ICONS[kind]} stroke=${color} />
  </g>`;
}
