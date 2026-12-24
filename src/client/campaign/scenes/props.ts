import { nothing, svg } from 'lit';
import { C, at, box, dot, limb, line, moving, rect, shape, times, tint } from './ink';
import type { Art } from './ink';

/** The logo of the company: two nodes and a wire. It starts as a sticker on a laptop. */
export const logo = (size = 1, color: string = C.yellow): Art =>
  at(
    0,
    0,
    svg`${line('M-8 5h4.500L3-5h5', color, 4)}<g stroke="none">${[-8.5, 8.5].map((x) => dot(x, x < 0 ? 5 : -5, 3, color === C.yellow ? C.white : color))}</g>`,
    { scale: size },
  );

/** The first laptop, seen from behind. It never went out of service. */
export const laptop = (worn = false): Art => svg`
  ${shape('M-25-33Q-25-37-21-37H21Q25-37 25-33V-4H-25z', C.slate)}
  ${at(0, -21, logo(0.95))}
  ${worn ? at(14, -32, tape(26), { tilt: 38 }) : nothing}
  ${shape('M-30-5H30L28 0H-28z', C.shade)}
  <g stroke="none" class="blink">${dot(-22, -8, 2, '#5fe0b2')}</g>`;

export const tape = (length: number): Art =>
  svg`${shape(rect(-length / 2, -4.5, length, 9), '#b7c3cc')}${line(`M${-length / 2 + 5}-4v8M${length / 2 - 5}-4v8`, C.steel, 1.4)}`;

/** Standing on (0, 0). Lights blink on every second machine. */
export function rack(units: number, width = 44): Art {
  const height = units * 12 + 8;
  return svg`${box(-width / 2, -height - 3, width, height, C.slate, 3)}
    ${times(units, (i) => {
      const y = -height + 1 + i * 12;
      return svg`${box(-width / 2 + 4, y, width - 8, 9, i % 3 === 1 ? C.shade : C.steel, 1)}
        <g stroke="none" class=${i % 2 ? 'blink' : 'blink blink--late'}>${dot(-width / 2 + 10, y + 4.5, 2, i % 4 === 2 ? C.yellow : '#5fe0b2')}</g>
        ${line(`M${width / 2 - 17} ${y + 4.5}h8`, C.ink, 1.8)}`;
    })}
    ${line(`M${-width / 2 + 5}-1v2M${width / 2 - 5}-1v2`, C.ink, 4)}`;
}

export const table = (width: number, height = 46, top: string = C.wood): Art => svg`
  ${line(`M${-width / 2 + 8} ${-height}V0M${width / 2 - 8} ${-height}V0`, C.ink, 4.5)}
  ${box(-width / 2, -height - 4, width, 8, top)}`;

/** On trestles, or on whatever could be found. */
export const trestle = (width: number, height = 46): Art => svg`
  ${[-1, 1].map((side) => line(`M${side * (width / 2 - 20)} ${-height}l-10 ${height}M${side * (width / 2 - 20)} ${-height}l10 ${height}M${side * (width / 2 - 20) - 5}-22h10`, C.bark, 4))}
  ${box(-width / 2, -height - 4, width, 8, C.wood)}`;

export const chair = (color: string = C.slate): Art =>
  svg`${line('M0-16V-4M-9 0L0-5L9 0', C.ink, 3.5)}${limb('M-9-19H8', color, 5)}${limb('M-13-30V-46', color, 5)}`;

/** Seen from the side, with its screen to the left. */
export const screen = (glow: string = C.glass): Art =>
  svg`${line('M4 0h12M10 0V-12', C.ink, 3.5)}${box(5, -34, 8, 26, C.slate)}${line('M3.500-31V-11', glow, 2.5)}`;

export const armchair = (color: string = C.teal): Art => svg`
  ${line('M-24 0v-5M24 0v-5', C.ink, 5)}
  ${shape('M-26-60Q-26-72-14-72H12Q22-72 22-60V-20H-26z', color)}
  ${shape('M-34-34Q-34-42-26-42Q-19-42-19-34V-24H19V-34Q19-42 26-42Q34-42 34-34V-4H-34z', color)}
  ${line('M-19-24V-14H19V-24', C.ink, 2)}`;

export const bucket = (color: string = C.blue): Art => svg`
  ${shape('M-13-22H13L10 0H-10z', color)}${shape('M-13-22a13 4 0 1 0 26 0a13 4 0 1 0-26 0', C.glass)}
  ${line('M-13-20C-16-8 16-8 13-20', C.ink, 1.8)}`;

/** Water that falls from (0, 0) into a bucket. */
export const leak = (depth: number): Art => svg`
  ${shape('M-14-3Q-8 5-3 2Q0 9 4 2Q9 4 14-3z', '#8fc4dc')}
  <g class="drip" style="--fall: ${depth}px">${shape('M0 4C-5 11-3 15 0 15C3 15 5 11 0 4z', '#8fc4dc')}</g>`;

export const candle = (): Art => svg`${box(-4, -18, 8, 18, C.white)}${line('M-9 0H9', C.ink, 4)}
  ${moving('flicker', shape('M0-19C-6-24-2-29 0-34C2-29 6-24 0-19z', C.yellow))}`;

export const fire = (scale = 1): Art =>
  at(
    0,
    0,
    moving(
      'flicker',
      svg`${shape('M-15 0C-24-14-14-20-14-32C-8-28-7-24-6-21C-5-32 2-36 2-46C12-38 9-30 10-24C12-27 13-29 13-32C22-20 22-8 15 0z', C.orange)}
        ${tint('M-7 0C-12-10-3-13-2-23C6-16 11-10 7 0z', C.yellow)}`,
    ),
    { scale },
  );

export const sparks = (): Art =>
  svg`<g class="blink">${shape('M0-16L4-5L15-9L7 0L15 8L4 5L0 16L-4 5L-15 8L-7 0L-15-9L-4-5z', C.yellow)}</g>`;

/** For sale, in any language. Hangs from (0, 0). */
export const priceTag = (scale = 1): Art =>
  at(
    0,
    0,
    svg`${line('M0 0L6 10', C.ink, 2)}
      ${shape('M4 8L14 6L36 22L22 42L0 26z', C.yellow)}${dot(9, 13, 2.4, C.white)}
      ${line('M26 20c-4-4-9 0-6 4s1 8-4 5M24.500 16.500L15 32', C.ink, 2.2)}`,
    { scale },
  );

export const mug = (color: string = C.white): Art =>
  svg`${line('M6-3h5v-6h-5', C.ink, 2.5)}${box(-6, -12, 12, 12, color)}`;

export const pizzaBoxes = (count: number): Art =>
  svg`${times(count, (i) =>
    box(-23 + (i % 3) * 2, -8 * (i + 1), 44, 8, i % 2 ? C.card : C.white, 1),
  )}`;

export const cloud = (color: string = C.white): Art =>
  tint('M-46 12C-60 12-58-6-42-6C-40-24-14-28-6-14C4-24 26-18 26-4C44-8 50 12 34 12z', color);

/** A round tree for streets and parks. */
export const tree = (height = 70, color: string = C.green): Art => svg`
  ${limb(`M0 0V${-height * 0.5}`, C.bark, 4)}
  ${shape(`M0 ${-height * 0.3}C${-height * 0.45} ${-height * 0.28} ${-height * 0.42} ${-height * 0.72} ${-height * 0.2} ${-height * 0.75}C${-height * 0.15} ${-height * 1.05} ${height * 0.2} ${-height * 1.05} ${height * 0.2} ${-height * 0.75}C${height * 0.44} ${-height * 0.7} ${height * 0.42} ${-height * 0.28} 0 ${-height * 0.3}z`, color)}`;

/** A home trainer. Someone in the pose `pedal` fits on it. */
export const homeTrainer = (): Art => svg`
  ${line('M-14 0H44M0-2L4-46M32-2L38-62M12-22L36-42M-6-47H12', C.ink, 4.5)}
  ${line('M36-62h-8', C.ink, 5)}
  ${dot(34, -18, 16, C.shade)}${moving('spin', svg`${line('M34-32V-4M20-18H48', C.ink, 2)}${dot(34, -18, 14, 'none')}`)}
  ${dot(12, -22, 6, C.yellow)}`;

/** Pushed out of a garage, and never quite forgotten. */
export const car = (color: string, wheels = true) => svg`
  ${shape('M-106-22Q-108-42-84-46L-62-50L-36-78Q-32-82-26-82H34Q42-82 48-76L68-50L92-46Q106-44 106-28V-18Q106-12 98-12H-98Q-106-12-106-22z', color)}
  ${shape('M-50-50L-29-73H0V-50z', C.glass)}${shape('M8-50V-73H34Q38-73 42-69L56-50z', C.glass)}
  ${line('M4-50V-14M14-40h10M-104-30h206', C.ink, 2)}${shape('M-106-38h12v9h-12z', C.cream)}
  ${wheels ? [-64, 64].map((x) => svg`${dot(x, -14, 17, C.ink)}${dot(x, -14, 7, C.shade)}`) : nothing}`;
