import { svg } from 'lit';
import type { SVGTemplateResult } from 'lit';
import type { ComponentKind } from '../../core/ops/types';

/**
 * 24×24 stroke icons, drawn for this project. Stored as path data so the same
 * drawing works in the DOM and on canvas (through Path2D).
 */
const COMPONENT_ICONS = {
  internet: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
  server: 'M5 4h14v6H5zM5 14h14v6H5zM8.5 7h.01M8.5 17h.01M12 7h4M12 17h4',
  asg: 'M4 9h10v5H4zM4 17h10v4H4zM7 6h10v5M10 3h10v5M17 21v-6M14.5 17.5l2.5-2.5l2.5 2.5',
  lb: 'M4 12h5M9 12l6-7h5M9 12h11M9 12l6 7h5M17.5 2.5L20 5l-2.5 2.5M17.5 9.5L20 12l-2.5 2.5M17.5 16.5L20 19l-2.5 2.5',
  cache: 'M13 3L5 13.5h6L10 21l9-11h-6.5z',
  managedcache: 'M8.500 3L2.500 12.500h5L5.500 20l7-9.500H8zM17.500 4l-5 8h4L15 20l6.500-9.500h-4z',
  cdn: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 9V3M12 15v6M9.5 13.5L4 17M14.5 13.5L20 17M9.5 10.5L4 7M14.5 10.5L20 7',
  storage: 'M4 6h16l-2 14H6zM4 6c0-3 16-3 16 0M8.5 12h7',
  db: 'M5 6c0-4 14-4 14 0v12c0 4-14 4-14 0zM5 6c0 4 14 4 14 0M5 12c0 4 14 4 14 0',
  manageddb:
    'M2.500 6c0-3 8-3 8 0v12c0 3-8 3-8 0zM2.500 6c0 3 8 3 8 0M13.500 6c0-3 8-3 8 0v12c0 3-8 3-8 0zM13.500 6c0 3 8 3 8 0M10.500 12h3',
  replica:
    'M3 6c0-3 10-3 10 0v8c0 3-10 3-10 0zM3 6c0 3 10 3 10 0M16 9.5c3 .2 5 1 5 2.5v7c0 3-10 3-10 0',
  shard:
    'M4 5c0-2.5 6-2.5 6 0v14c0 2.5-6 2.5-6 0zM14 5c0-2.5 6-2.5 6 0v14c0 2.5-6 2.5-6 0zM12 3v18',
  waf: 'M12 3l8 3v6c0 5-4 8-8 9c-4-1-8-4-8-9V6zM8.5 12l2.5 2.5l4.5-5',
  limiter: 'M4 18a9 9 0 1 1 16 0M12 14l4-5M12 14h.01M4 18h2M18 18h2M12 5v1.5',
  queue: 'M3 8h4v8H3zM10 8h4v8h-4zM17 8h4v8h-4z',
  worker:
    'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
  functions:
    'M8 4c-3 0-3 2-3 4s0 4-2.500 4c2.500 0 2.500 2 2.500 4s0 4 3 4M16 4c3 0 3 2 3 4s0 4 2.500 4c-2.500 0-2.500 2-2.500 4s0 4-3 4M12.500 7.500L10 12.500h4l-2.500 4.500',
  transcoder: 'M3 6h18v12H3zM7 6v12M17 6v12M3 10h4M3 14h4M17 10h4M17 14h4',
  gateway: 'M3 16c5-8 13-8 18 0M6.5 18.5c3-4.500 8-4.500 11 0M12 3v4M9 5h6M12 20.5h.01',
  feeds: 'M4 4h16v16H4zM7.5 8.5h.01M7.5 12h.01M7.5 15.5h.01M11 8.5h6M11 12h6M11 15.5h6',
  log: 'M3 8h18v8H3zM7.500 8v8M12 8v8M16.500 8v8M5 4.500h10M12.500 2l2.500 2.500-2.500 2.500',
  keyval:
    'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7zM5.500 7h2M16.500 7h2M5.500 17h2M16.500 17h2',
  warehouse: 'M3 20V9l9-5 9 5v11zM8 20v-5M12 20v-8M16 20v-6',
  document: 'M6 3h8l4 4v14H6zM14 3v4h4M9 11h6M9 14h4M9 17h6',
  graph:
    'M6 4a2 2 0 1 0 0 4a2 2 0 1 0 0-4M18 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4M8 16a2 2 0 1 0 0 4a2 2 0 1 0 0-4M18 16.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3M8 6.300l8 1.300M6.300 8l1.400 8M16.700 9.500L9.300 16.500M18 10v6.500M10 18h6.500',
  timeseries: 'M4 4v16h17M7 15l3-5l3 3l3-7l4 5',
  index: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12M14.500 14.500L21 21M7.500 10h5',
  monitor: 'M3 13h4l2.5-7l4 13l2.5-6h5',
} satisfies Record<ComponentKind, string>;

/** Every icon of the game. */
export const ICONS = {
  ...COMPONENT_ICONS,
  // Interface
  plus: 'M12 5v14M5 12h14',
  zeroday: 'M12 3l2.5 5.5L20 11l-5.5 2.5L12 21l-2.5-7.5L4 11l5.5-2.5z',
  users:
    'M9 5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M2.5 20c0-7 13-7 13 0M16 5.5a3 3 0 0 1 0 6M18 14.5c2.5.8 3.5 2.5 3.5 5.5',
  play: 'M7 4l12 8l-12 8z',
  pause: 'M8 5v14M16 5v14',
  star: 'M12 3l2.700 5.900l6.300.7l-4.700 4.300l1.300 6.300L12 17l-5.600 3.200l1.300-6.300L3 9.600l6.300-.7z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  check: 'M5 12.5l4.5 4.5L19 7',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14 5l-7 7l7 7',
  book: 'M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1c3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.5 9c1.5 2 1.5 4 0 6M19 6.5c3 3.5 3 7.5 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  undo: 'M9 14L4 9l5-5M4 9h10a5.5 5.5 0 0 1 0 11h-3',
  up: 'M12 20V5M6 11l6-6l6 6',
  twin: 'M9 9h11v11H9zM5 15H4V4h11v1',
  move: 'M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5',
  link: 'M6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6M18 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6M8.500 15.500l7-7',
  share: 'M12 15V3M8 7l4-4l4 4M7 11H5v10h14V11h-2',
  add: 'M4 4h16v16H4zM12 8v8M8 12h8',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
  save: 'M12 4v11M7 10.5l5 5l5-5M4 19.500h16',
  pencil: 'M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z',
  layers: 'M12 3l9 4.500l-9 4.500l-9-4.500zM3 12l9 4.500l9-4.500M3 16.500l9 4.500l9-4.500',
  tape: 'M11 4a7 7 0 1 0 0 14h10v-3.500h-4.500A7 7 0 0 0 11 4M11 8.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5',
  more: 'M6 5v14M12 5v14M18 5v14M4 9h4M10 15h4M16 8h4',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5M9 14.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5',
  wave: 'M2 14c3 0 3-6 6.500-6s3.500 9 7 9s3.500-6 6.500-6',
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  turn: 'M8 3h8v18H8zM3 9a10 10 0 0 0 1 9M2 15.500l2 2.500l2.500-1.500M11 18h2',
  hand: 'M8 13.500V4.200a1.700 1.700 0 0 1 3.400 0V11v-.800a1.600 1.600 0 0 1 3.200 0V11.500v-.500a1.500 1.500 0 0 1 3 0V12.500a1.300 1.300 0 0 1 2.600 0V15.500c0 4-2.500 6-6.200 6c-3.400 0-4.900-1.400-6.300-3.700L4.700 14.300c-1-1.800 1.200-3.200 2.400-1.800z',
  retry: 'M4 12a8 8 0 1 0 2.5-5.800M4 4v5h5',
  bug: 'M8 9h8v6c0 6-8 6-8 0zM9 9c0-4 6-4 6 0M12 12v7M4 8l4 3M20 8l-4 3M3 14h5M21 14h-5M5 20l3.5-3M19 20l-3.5-3',
  help: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9.5 9.5c0-3.5 5.5-3 5 0c-.3 1.800-2.5 2-2.5 4M12 16.5h.01',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 20): SVGTemplateResult {
  return svg`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true"><path d=${ICONS[name]} /></svg>`;
}

const pathCache = new Map<IconName, Path2D>();

/** Draws an icon centred on (x, y), in the current stroke style. */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  name: IconName,
  x: number,
  y: number,
  size: number,
): void {
  let path = pathCache.get(name);
  if (!path) {
    path = new Path2D(ICONS[name]);
    pathCache.set(name, path);
  }
  const scale = size / 24;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(scale, scale);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.restore();
}
