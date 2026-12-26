import { nothing, svg } from 'lit';
import { C, at, box, dot, line, rect, shape, times, tint } from './ink';
import type { Art } from './ink';

const flicker = (flame: Art) => svg`<g class="flicker">${flame}</g>`;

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

export const bucket = (color: string = C.blue): Art => svg`
  ${shape('M-13-22H13L10 0H-10z', color)}${shape('M-13-22a13 4 0 1 0 26 0a13 4 0 1 0-26 0', C.glass)}
  ${line('M-13-20C-16-8 16-8 13-20', C.ink, 1.8)}`;

/** Water that falls from (0, 0) into a bucket. */
export const leak = (depth: number): Art => svg`
  ${shape('M-14-3Q-8 5-3 2Q0 9 4 2Q9 4 14-3z', '#8fc4dc')}
  <g class="drip" style="--fall: ${depth}px">${shape('M0 4C-5 11-3 15 0 15C3 15 5 11 0 4z', '#8fc4dc')}</g>`;

export const candle = (): Art => svg`${box(-4, -18, 8, 18, C.white)}${line('M-9 0H9', C.ink, 4)}
  ${flicker(shape('M0-19C-6-24-2-29 0-34C2-29 6-24 0-19z', C.yellow))}`;

export const fire = (scale = 1): Art =>
  at(
    0,
    0,
    flicker(
      svg`${shape('M-15 0C-24-14-14-20-14-32C-8-28-7-24-6-21C-5-32 2-36 2-46C12-38 9-30 10-24C12-27 13-29 13-32C22-20 22-8 15 0z', C.orange)}
        ${tint('M-7 0C-12-10-3-13-2-23C6-16 11-10 7 0z', C.yellow)}`,
    ),
    { scale },
  );

export const sparks = (): Art =>
  svg`<g class="blink">${shape('M0-16L4-5L15-9L7 0L15 8L4 5L0 16L-4 5L-15 8L-7 0L-15-9L-4-5z', C.yellow)}</g>`;

export const mug = (color: string = C.white): Art =>
  svg`${line('M6-3h5v-6h-5', C.ink, 2.5)}${box(-6, -12, 12, 12, color)}`;
