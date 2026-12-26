import { C, INK, block, disc, place, rect, shape, stroke } from './brushes';
import type { Drawing, Mark } from './brushes';

const flat = (...paint: readonly Mark[]): Drawing => ({ paint, reach: [] });

/** All of them look to the right, and stand on (0, 0). */
export const ferry = flat(
  shape('M-24 -8h48l-7 10h-34z', C.red),
  rect(-15, -16, 26, 8, C.white),
  stroke('M-11 -12h18', C.sky, 3),
  rect(-9, -22, 12, 6, C.white),
  rect(5, -24, 5, 8, C.yellow),
  stroke('M-34 2q5 -3 9 0M-30 6q8 -3 16 0t16 0t16 0', C.white, 1.8),
);
export const barge = flat(
  shape('M-26 -7h52l-6 9h-40z', C.slate),
  rect(-18, -16, 11, 9, C.orange),
  rect(-7, -16, 11, 9, C.teal),
  rect(-12, -25, 11, 9, C.yellow),
  rect(9, -18, 9, 11, C.white),
  stroke('M-36 2q5 -3 9 0M-30 6q8 -3 16 0t16 0t16 0', C.white, 1.8),
);
export const sailboat = flat(
  shape('M-15 -6h30l-5 8h-20z', C.white),
  stroke('M0 -6v-32'),
  shape('M2 -36v26h14z', C.yellow),
  shape('M-2 -30v20h-11z', C.white),
  stroke('M-24 3q6 -3 12 0t12 0t12 0', C.white, 1.8),
);

/** It comes down towards us, to the left. */
export const plane = flat(
  shape('M2 -11l16 -13h8l-10 15z', C.sky),
  shape('M30 -20l10 -14h-8l-11 10z', C.red),
  shape('M-30 2q2 -7 14 -11l38 -15q10 -3 12 1q1 4 -7 8l-38 17q-14 6 -19 0z', C.white),
  shape('M-3 -4l-1 17h8l12 -23z', C.sky),
  stroke('M-24 -2l5 -2', INK, 3),
  stroke('M-12 -6l30 -12', C.slate, 2),
);
export const helicopter = flat(
  shape('M-12 -14h-26v-8l5 0 3 4h20z', C.red),
  shape('M-14 -8q0 -14 16 -14q17 0 19 13q-1 6 -9 6h-18q-8 0 -8 -5z', C.red),
  shape('M5 -19q12 1 13 10h-13z', C.glass),
  stroke('M-10 3h28M-4 -3v6M11 -3v6M2 -22v-5'),
  disc(-36, -20, 5, C.stone),
);

/** A car on one of the two directions of the streets. */
export const car = (along: 'x' | 'y', color: string): Drawing => {
  const [w, d] = along === 'x' ? [0.8, 0.42] : [0.42, 0.8];
  const base = block([-w / 2, -d / 2], [w, d], [2, 6], color);
  const cabin = block([-w / 4, -d / 4], [w / 2, d / 2], [8, 5], C.glass);
  return { paint: [...base.paint, ...cabin.paint], reach: [] };
};
export const street = (along: 'x' | 'y') => (along === 'x' ? place(1, 0) : place(0, 1));

/** A request, on its way to a level that was won. */
export const request = (color: string): Drawing =>
  flat({ ...rect(-7, -4.5, 14, 9, color), stroke: INK });
