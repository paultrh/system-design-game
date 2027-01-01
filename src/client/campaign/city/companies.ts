import {
  C,
  INK,
  all,
  block,
  disc,
  door,
  each,
  field,
  gable,
  mix,
  onLeft,
  onRight,
  rect,
  shape,
  stroke,
  tower,
  tube,
  upright,
  wedge,
  windows,
} from './brushes';
import type { Drawing } from './brushes';

/**
 * The company of each level, by the id of the level. A building stands on 3 by 3 tiles, and shows what the level is
 * about. A level without a drawing gets an office, so a new level needs none.
 */
const COMPANIES: Readonly<Record<string, () => Drawing>> = {
  // A blog in a small house, with its ink bottle.
  'hello-world': () =>
    all(
      block([0, 0.4], [2.6, 2.4], [0, 34], C.cream),
      onLeft(0, 2.8, 34, rect(6, 9, 12, 11, C.sky), rect(42, 9, 12, 11, C.sky)),
      onRight(2.6, 2.8, 34, rect(6, 9, 14, 11, C.yellow), rect(34, 9, 14, 11, C.sky)),
      onLeft(1.3, 2.8, 0, door(C.teal, 12, 19)),
      gable([-0.1, 0.3], [2.8, 2.6], [34, 26], C.blue, C.cream),
      upright(
        [1.3, 1.6, 60],
        [24, 30],
        shape('M-9 0h18v-14l-4-5h-10l-4 5z', C.slate),
        rect(-4, -25, 8, 6, C.yellow),
        rect(-6, -11, 12, 7, C.white),
      ),
    ),
  // The same house three times, to share the crowd.
  'hug-of-death': () =>
    all(
      each([C.pink, C.sky, C.leaf], (color, i) =>
        all(
          block([i * 1.02, 0.7], [0.96, 2], [0, 30], color),
          onLeft(i * 1.02 + 0.48, 2.7, 0, door(C.slate, 9, 15)),
          onLeft(i * 1.02, 2.7, 30, rect(7, 4, 10, 7, C.white)),
          gable([i * 1.02 - 0.02, 0.6], [1, 2.2], [30, 16], C.red, C.cream),
        ),
      ),
      upright(
        [1.5, 1.1, 42],
        [30, 30],
        stroke('M0 0v-8'),
        shape('M0 -8C-20 -20 -11 -32 0 -23C11 -32 20 -20 0 -8z', C.red),
      ),
    ),
  // A news site, under a pile of the same paper.
  'read-heavy': () =>
    all(
      block([0.2, 0.2], [2.5, 2.5], [0, 42], C.stone),
      onLeft(
        0.2,
        2.7,
        38,
        rect(5, 0, 50, 12, C.white),
        stroke('M9 4h42M9 8h34', INK, 1.6),
        rect(5, 17, 22, 14, C.glass),
      ),
      onLeft(2, 2.7, 0, door(C.red, 14, 20)),
      onRight(2.7, 2.7, 36, windows([60, 24], [3, 1], C.cream)),
      block([0, 0], [2.9, 2.9], [42, 5], C.red),
      each([0, 1, 2, 3, 4], (i) =>
        block([0.8, 0.8], [1.3, 1.1], [47 + i * 5, 5], i % 2 ? C.stone : C.white),
      ),
    ),
  // The bank with two buildings. One has no power.
  'lights-out': () =>
    all(
      each([0, 1.65], (x, i) =>
        all(
          block([x, 0.6], [1.4, 2.2], [0, 36], i ? C.stone : C.white),
          onLeft(
            x,
            2.8,
            34,
            ...[3, 11, 19, 27].map((u) => rect(u, 3, 4, 29, C.white)),
            rect(13, 14, 8, 18, C.slate),
          ),
          onRight(x + 1.4, 2.8, 36, windows([52, 34], [3, 2], i ? C.slate : C.yellow)),
          gable([x - 0.05, 0.5], [1.5, 2.4], [36, 15], C.pink, C.pink),
          upright(
            [x + 0.7, 2.9, 17],
            [16, 20],
            shape('M-7 0a7 7 0 1 1 14 0z', C.pink),
            shape('M-7 -4l1 -7 5 4zM7 -4l-1 -7 -5 4z', C.pink),
          ),
        ),
      ),
      upright([1.55, 1, 58], [16, 26], shape('M2 -26L-8 -11h7L-3 0L8 -16H1z', C.yellow)),
    ),
  // A camera as big as a house, with its pictures.
  'pretty-pictures': () =>
    all(
      block([0, 0.6], [2.8, 2.1], [0, 46], C.slate),
      block([0.2, 0.8], [0.8, 0.8], [46, 8], C.red),
      onLeft(
        0.1,
        2.7,
        42,
        rect(2, 2, 60, 8, C.stone),
        disc(33, 24, 15, C.stone),
        disc(33, 24, 10, C.sky),
        disc(30, 21, 3, C.white),
        rect(6, 16, 7, 5, C.yellow),
      ),
      onRight(
        2.8,
        2.7,
        42,
        rect(6, 4, 16, 13, C.white),
        shape('M8 15l5 -6 6 6z', C.green),
        rect(27, 4, 16, 13, C.white),
        shape('M29 15l5 -6 6 6z', C.orange),
        rect(6, 21, 16, 13, C.white),
        disc(14, 27, 4, C.pink),
        rect(27, 21, 16, 13, C.white),
        disc(35, 27, 4, C.yellow),
      ),
      block([1.5, 1.2], [1, 0.9], [46, 12], C.steel),
    ),
  // An office that watches its own heartbeat.
  'works-on-my-machine': () =>
    all(
      tower([0, 0.6], [1.9, 2.2], [0, 54], C.sky, 3),
      block([2, 1], [0.9, 1.8], [0, 26], C.teal),
      onLeft(2, 2.8, 26, windows([21, 24], [1, 2], C.cream)),
      block([0.3, 2], [1.4, 0.2], [56, 30], C.slate),
      onLeft(
        0.3,
        2.2,
        84,
        rect(3, 3, 28, 20, INK),
        stroke('M5 14h6l3 -7 5 12 3 -5h7', C.leaf, 2.4),
      ),
      upright([0.95, 0.9, 54], [14, 26], stroke('M0 0v-22'), disc(0, -22, 4, C.red)),
    ),
  // A warehouse, and parcels in a line.
  'black-friday': () =>
    all(
      block([0, 0.2], [2.9, 1.7], [0, 40], C.orange),
      onLeft(
        0,
        1.9,
        34,
        rect(5, 2, 60, 9, C.white),
        ...[6, 26, 46].map((u) => rect(u, 17, 14, 17, C.slate)),
      ),
      onRight(2.9, 1.9, 38, windows([40, 20], [2, 1])),
      block([-0.1, 0.1], [3.1, 1.9], [40, 4], C.slate),
      block([0, 2.3], [3, 0.5], [0, 7], C.steel),
      each([0.1, 0.8, 1.5, 2.2], (x, i) =>
        block([x, 2.35], [0.4, 0.4], [7, 10 + (i % 2) * 4], C.card),
      ),
      block([0.7, 0.6], [1, 1], [44, 18], C.card),
      onLeft(0.7, 1.6, 62, rect(9, 0, 6, 18, C.white)),
    ),
  // Floors of taxis, and one more floor when it is busy.
  'surge-pricing': () =>
    all(
      each([0, 1, 2, 3], (floor) =>
        all(
          block([0, 0.3], [2.8, 2.4], [floor * 18, 5], C.stone),
          each([0.25, 1.15, 2.05].slice(0, floor === 3 ? 1 : 3), (x) =>
            all(
              block([x, 2.05], [0.62, 0.5], [floor * 18 + 5, 7], floor === 3 ? C.white : C.yellow),
              block([x + 0.12, 2.12], [0.36, 0.34], [floor * 18 + 12, 3], C.slate),
            ),
          ),
        ),
      ),
      block([1.2, 0.5], [1.2, 1], [59, 16], C.yellow),
      onLeft(1.2, 1.5, 75, rect(2, 3, 24, 9, INK), stroke('M5 7.5h18', C.yellow, 2.5)),
    ),
  // A school. Somebody wrote on the board.
  'quote-unquote': () =>
    all(
      block([0.1, 0.5], [2.7, 2.2], [0, 40], C.brick),
      onLeft(
        0.1,
        2.7,
        36,
        rect(6, 2, 52, 24, C.green),
        stroke('M20 10l-2 5M25 10l-2 5M42 10l-2 5M47 10l-2 5M33 18l-2 4', C.white, 2.4),
        disc(33, 12, 1.2, C.white),
      ),
      onRight(2.8, 2.7, 38, windows([52, 34], [3, 2], C.cream)),
      block([0, 0.4], [2.9, 2.4], [40, 5], C.stone),
      block([1, 1], [0.9, 0.9], [45, 18], C.white),
      onLeft(1, 1.9, 60, disc(10.5, 7, 6, C.white), stroke('M10.5 7v-4M10.5 7h3', INK, 1.4)),
      gable([0.9, 0.9], [1.1, 1.1], [63, 13], C.red),
    ),
  // Dating for pets, with posts that let in one at a time.
  'script-kiddies': () =>
    all(
      block([0.2, 0.2], [2.5, 2.2], [0, 36], C.purple),
      onLeft(0.2, 2.4, 0, shape('M20 0v-17a10 10 0 0 1 20 0v17z', INK)),
      onRight(2.7, 2.4, 34, windows([52, 30], [3, 1], C.pink)),
      gable([0.05, 0.1], [2.8, 2.4], [36, 24], C.pink),
      onLeft(
        1.45,
        2.5,
        46,
        shape(
          'M-9 -3a4 4 0 1 1 4 -4h10a4 4 0 1 1 4 4a4 4 0 1 1 -4 4h-10a4 4 0 1 1 -4 -4z',
          C.white,
        ),
      ),
      each([0.1, 0.75, 2.1, 2.75], (x) => block([x, 2.8], [0.16, 0.16], [0, 15], C.yellow)),
    ),
  // Parcels go in by the front, and by the side.
  'side-door': () =>
    all(
      tower([0, 0.7], [1.7, 2], [0, 48], C.teal, 3, C.cream),
      block([1.75, 0.7], [1.1, 2], [0, 28], C.card),
      onLeft(1.75, 2.7, 26, rect(5, 6, 16, 18, C.slate), stroke('M5 12h16M5 18h16', C.steel, 1.5)),
      onRight(2.85, 2.7, 24, rect(10, 4, 13, 20, C.red), rect(30, 6, 10, 8, C.glass)),
      block([1.95, 1.1], [0.8, 0.8], [28, 14], C.card),
      onLeft(1.95, 1.9, 42, rect(7, 0, 5, 14, C.white)),
      upright(
        [0.8, 1.6, 48],
        [30, 28],
        stroke('M0 0v-9'),
        shape('M-13 -9v-17h26v17z', C.yellow),
        stroke('M-7 -17h13M2 -22l5 5 -5 5', INK, 2.4),
      ),
    ),
  // A supermarket with drawers.
  'right-drawer': () =>
    all(
      block([0, 0.4], [2.9, 2.3], [0, 38], C.leaf),
      onLeft(
        0,
        2.7,
        36,
        rect(5, 2, 60, 10, C.white),
        stroke('M12 7h28', C.green, 3),
        ...[6, 26, 46].map((u) => rect(u, 16, 17, 20, C.glass)),
      ),
      onRight(
        2.9,
        2.7,
        36,
        ...[2, 13, 24].flatMap((v) => [rect(6, v, 42, 9, C.wood), disc(27, v + 4.5, 1.8, INK)]),
      ),
      upright(
        [1.4, 1.2, 38],
        [44, 34],
        stroke('M-20 -29h6l5 19h19', INK, 3),
        shape('M-13 -25h29l-4 12h-22z', C.yellow),
        disc(-6, -4, 4, C.red),
        disc(9, -4, 4, C.red),
      ),
    ),
  // Recipes, and a glass to find the lemon.
  'did-you-mean': () =>
    all(
      block([0.1, 0.4], [2.6, 2.3], [0, 36], C.cream),
      onLeft(
        0.1,
        2.7,
        34,
        shape(
          'M3 0h57v9q-5 6 -9.5 0q-5 6 -9.5 0q-5 6 -9.5 0q-5 6 -9.5 0q-5 6 -9.5 0q-5 6 -9.5 0z',
          C.red,
        ),
        rect(8, 16, 18, 14, C.glass),
      ),
      onLeft(1.9, 2.7, 0, door(C.bark, 13, 18)),
      onRight(2.7, 2.7, 34, windows([54, 28], [2, 1], C.cream)),
      block([0, 0.3], [2.8, 2.5], [36, 5], C.wood),
      upright(
        [1.4, 1.4, 41],
        [46, 46],
        stroke('M6 -16L17 -2', INK, 8),
        stroke('M6 -16L17 -2', C.orange, 4),
        disc(-3, -27, 16, C.glass),
        shape('M-12 -27q9 -11 18 0q-9 11 -18 0z', C.yellow),
      ),
    ),
  // A bird on its round nest.
  'home-timeline': () =>
    all(
      tube([1.45, 1.55], 1.25, [0, 28], C.sky, { rings: 2 }),
      tube([1.45, 1.55], 0.95, [28, 26], C.white, { rings: 2, glass: C.sky }),
      upright(
        [1.45, 1.55, 58],
        [46, 36],
        shape('M-17 -13q2 -16 17 -16q5 -7 11 0l9 4l-9 4q0 21 -18 21q-13 0 -20 -10z', C.blue),
        disc(8, -24, 2, C.white),
        shape('M-9 -14q8 5 15 -1q-1 11 -11 9z', C.sky),
      ),
    ),
  // A pigeon loft that never hangs up.
  typing: () =>
    all(
      block([0.3, 0.5], [2.3, 2.1], [0, 34], C.white),
      onLeft(
        0.3,
        2.6,
        32,
        ...[6, 23, 40].map((u) => shape(`M${u} 14v-6a5.5 5.5 0 0 1 11 0v6z`, C.slate)),
      ),
      onLeft(1.5, 2.6, 0, door(C.purple, 12, 15)),
      onRight(2.6, 2.6, 32, windows([50, 28], [3, 2], C.cream)),
      gable([0.2, 0.4], [2.5, 2.3], [34, 17], C.purple),
      upright(
        [1.4, 1.4, 48],
        [42, 46],
        stroke('M-7 0L0 -28L7 0M-4 -11h8', INK, 2.4),
        shape('M-18 -44h36v16h-21l-7 6v-6h-8z', C.white),
        ...[-8, 0, 8].map((u) => disc(u, -36, 2.2, C.purple)),
      ),
    ),
  // The chart itself.
  dashboard: () =>
    all(
      block([0, 0.4], [2.9, 2.4], [0, 16], C.stone),
      onLeft(0, 2.8, 15, windows([69, 14], [6, 1], C.glass, 4)),
      onRight(2.9, 2.8, 15, windows([57, 14], [5, 1], C.glass, 4)),
      tower([0.2, 1.5], [0.75, 1], [16, 20], C.leaf, 1),
      tower([1.05, 1.1], [0.75, 1], [16, 40], C.yellow, 2, C.cream),
      tower([1.9, 0.6], [0.75, 1], [16, 62], C.orange, 3, C.cream),
    ),
  // A film studio, at 3%.
  'upload-complete': () =>
    all(
      block([0, 0.5], [2.8, 2.2], [0, 40], C.red),
      onLeft(0, 2.7, 38, rect(6, 4, 54, 10, INK), rect(8, 6, 14, 6, C.leaf)),
      onLeft(
        1.4,
        2.7,
        0,
        rect(-15, -20, 30, 20, C.slate),
        stroke('M-15 -13h30M-15 -7h30', C.steel, 1.4),
      ),
      onRight(2.8, 2.7, 36, windows([52, 28], [2, 1], C.cream)),
      upright(
        [1.4, 1.5, 40],
        [62, 34],
        rect(-17, -20, 30, 20, C.slate),
        shape('M13 -14l11 -5v14l-11 -4z', C.slate),
        ...[-10, 6].flatMap((u) => [disc(u, -25, 8, C.steel), disc(u, -25, 3, C.white)]),
      ),
    ),
  // An attic full of things, and an owl on the roof.
  'no-two-alike': () =>
    all(
      block([0.1, 0.4], [2.6, 2.3], [0, 28], C.wood),
      onLeft(0.1, 2.7, 25, windows([44, 18], [3, 1], C.yellow)),
      onLeft(2, 2.7, 0, door(C.teal, 12, 17)),
      onRight(2.7, 2.7, 25, windows([54, 18], [4, 1], C.cream)),
      gable([0, 0.3], [2.8, 2.5], [28, 30], C.teal, C.wood),
      upright(
        [1.4, 1.5, 56],
        [26, 32],
        shape('M-10 -2v-18q0 -9 10 -9t10 9v18q-10 5 -20 0z', C.bark),
        shape('M-10 -20l-1 -10 8 4zM10 -20l1 -10 -8 4z', C.bark),
        ...[-4.5, 4.5].flatMap((u) => [disc(u, -19, 4.2, C.yellow), disc(u, -19, 1.6, INK)]),
        shape('M-2 -15h4l-2 4z', C.orange),
      ),
    ),
  // A school, and who knows whom.
  'people-you-know': () =>
    all(
      block([0, 0.8], [2.8, 1.9], [0, 34], C.brick),
      onLeft(0, 2.7, 31, windows([67, 26], [5, 2], C.cream)),
      onRight(2.8, 2.7, 31, windows([45, 26], [3, 2], C.cream)),
      block([-0.1, 0.7], [3, 2.1], [34, 5], C.stone),
      upright(
        [1.4, 1.7, 40],
        [56, 48],
        stroke('M-18 -12L0 -34L18 -14L-2 -8L-18 -12M0 -34L-2 -8', INK, 2.6),
        disc(-18, -12, 6.5, C.sky),
        disc(0, -36, 7.5, C.yellow),
        disc(18, -14, 6.5, C.pink),
        disc(-2, -7, 5.5, C.leaf),
      ),
    ),
  // Two turbines, and the hut that listens to them.
  'every-second': () =>
    all(
      field(0, 0.3, 2.8, 2.5, C.leaf),
      ...(
        [
          [0.7, 0.9, 74],
          [2.2, 1.3, 60],
        ] as const
      ).map(([x, y, h]) =>
        upright(
          [x, y, 0],
          [48, h + 26],
          shape(`M-3 0L-1.4 ${-h}h2.8L3 0z`, C.white),
          shape(`M0 ${-h}l-3.500 -24 6 1zM0 ${-h}l22 9 -4 4.500zM0 ${-h}l-19 14 -1 -6z`, C.white),
          disc(0, -h, 3.6, C.steel),
        ),
      ),
      block([0.5, 1.8], [1.3, 0.9], [0, 20], C.cream),
      onLeft(0.5, 2.7, 17, stroke('M4 11l5 -6 5 4 5 -8 7 7', C.red, 2)),
      gable([0.4, 1.7], [1.5, 1.1], [20, 11], C.blue, C.cream),
    ),
  // A running track, and four drawers where five would fit.
  'one-drawer-each': () =>
    all(
      tube([1.45, 1.5], 1.35, [0, 5], C.orange, { top: C.orange }),
      tube([1.45, 1.5], 0.95, [5, 0.1], C.leaf, { top: C.leaf }),
      block([0.9, 0.9], [1.1, 1.1], [5, 64], C.slate),
      onLeft(
        0.9,
        2,
        66,
        ...[C.blue, C.orange, C.green, C.purple].map((color, i) =>
          rect(3, 3 + i * 14, 21, 11, color),
        ),
      ),
      onRight(2, 2, 66, windows([26, 54], [2, 4], C.sky)),
      upright(
        [1.45, 1.45, 69],
        [30, 34],
        rect(-4, -31, 8, 31, C.red),
        disc(0, -16, 10.5, C.white),
        stroke('M0 -22v6l4 3', INK, 2.2),
      ),
    ),
  // One tower, cut in three.
  'shard-happens': () =>
    all(
      tower([0.9, 0.1], [1.2, 1.05], [0, 78], C.blue, 5, C.cream),
      wedge([0.9, 0.1], [1.2, 1.05], [78, 22], C.sky),
      tower([0, 1.3], [1.25, 1.4], [0, 42], C.blue, 3, C.cream),
      wedge([0, 1.3], [1.25, 1.4], [42, 20], C.sky),
      tower([1.6, 1.45], [1.25, 1.25], [0, 58], C.sky, 4, C.cream),
      wedge([1.6, 1.45], [1.25, 1.25], [58, 20], C.blue),
    ),
  // The cat that everybody wants to see.
  'hot-key': () =>
    all(
      block([0.1, 0.3], [2.7, 2.4], [0, 28], C.purple),
      onLeft(0.1, 2.7, 26, windows([65, 22], [5, 1], C.yellow)),
      onRight(2.8, 2.7, 26, windows([58, 22], [4, 1], C.pink)),
      block([0.3, 1.3], [2.3, 0.35], [28, 54], C.slate),
      onLeft(
        0.3,
        1.65,
        79,
        rect(4, 3, 47, 46, C.pink),
        shape('M14 40v-22l5 -8 6 6h7l6 -6 5 8v22z', C.orange),
        disc(23, 26, 2.3, INK),
        disc(34, 26, 2.3, INK),
        stroke('M26 32l2.5 2 2.5 -2', INK, 1.8),
      ),
    ),
  // The bank again: two copies, and a bridge between them.
  'two-truths': () =>
    all(
      tower([0, 0.8], [1.1, 1.9], [0, 62], C.pink, 4, C.cream),
      tower([1.8, 0.8], [1.1, 1.9], [0, 62], C.stone, 4, C.cream),
      block([1.1, 1.4], [0.7, 0.6], [38, 9], C.yellow),
      each([0.55, 2.35], (x) =>
        upright(
          [x, 1.7, 62],
          [24, 22],
          shape('M-10 0a10 10 0 1 1 20 0z', C.pink),
          shape('M-10 -5l1 -10 7 5zM10 -5l-1 -10 -7 5z', C.pink),
          disc(-3, -5, 1.4, INK),
          disc(3, -5, 1.4, INK),
        ),
      ),
    ),
  // One lamp is on, under the clock.
  pager: () =>
    all(
      tower([0.1, 0.6], [2.6, 2.1], [0, 50], C.slate, 4, '#5a6f92'),
      onLeft(0.8, 2.7, 37, rect(0, 0, 12, 9, C.yellow)),
      block([0.8, 1], [1.1, 1.1], [50, 28], C.stone),
      onLeft(0.8, 2.1, 76, disc(13, 12, 9, C.white), stroke('M13 12v-6M13 12l5 2')),
      onRight(1.9, 2.1, 76, disc(13, 12, 9, C.white), stroke('M13 12v-6M13 12l5 -1')),
      gable([0.7, 0.9], [1.3, 1.3], [78, 16], C.pink, C.stone),
    ),
  // A concert hall, and the button that everybody presses.
  refresh: () =>
    all(
      tube([1.45, 1.5], 1.28, [0, 28], C.red, { top: C.stone }),
      tube([1.45, 1.5], 1, [28, 0.1], C.steel, { top: C.leaf }),
      upright(
        [1.45, 2.9, 16],
        [66, 14],
        ...[-26, -13, 0, 13, 26].map((u) => rect(u - 4, -13 - Math.abs(u) * 0.18, 8, 12, C.cream)),
      ),
      upright(
        [1.45, 1.5, 26],
        [34, 40],
        disc(0, -22, 15, C.white),
        stroke('M8 -26a9 9 0 1 0 1 6', C.blue, 3.4),
        shape('M11 -33v9h-9z', C.blue),
      ),
    ),
  // Holiday homes with a crack, under inspection.
  'second-opinion': () =>
    all(
      tower([0, 0.9], [1.4, 1.8], [0, 30], C.cream, 2, C.yellow),
      gable([-0.1, 0.8], [1.6, 2], [30, 18], C.green, C.cream),
      tower([1.6, 0.4], [1.2, 2], [0, 46], C.wood, 3, C.yellow),
      gable([1.5, 0.3], [1.4, 2.2], [46, 18], C.teal, C.wood),
      onLeft(1.6, 2.4, 46, stroke('M17 2l-6 12 7 6 -5 12 4 12', C.red, 2.6)),
      upright(
        [0.7, 1.2, 46],
        [28, 30],
        stroke('M5 -9L12 0', INK, 5),
        disc(-2, -18, 10, C.glass),
        stroke('M-7 -18l4 4 6 -8', C.green, 2.6),
      ),
    ),
  // The same studio, all grown up.
  'prime-time': () =>
    all(
      tower([0.1, 0.3], [2.7, 2.4], [0, 30], C.slate, 2, C.yellow),
      tower([0.4, 0.6], [2.1, 1.9], [30, 66], C.red, 5, C.cream),
      onLeft(0.55, 2.5, 90, rect(0, 0, 42, 28, INK), shape('M16 6v16l14 -8z', C.white)),
      upright([1.4, 1.5, 96], [30, 16], stroke('M0 0v-14'), disc(0, -13, 3.5, C.yellow)),
    ),
};

const office = () => tower([0.2, 0.4], [2.4, 2.2], [0, 56], C.sky, 4);

/** Where the road ends: whoever gets there has a rocket. */
const launchPad = () =>
  all(
    tube([1.5, 1.5], 1.25, [0, 8], C.steel, { top: C.stone }),
    block([0.45, 0.6], [0.4, 0.4], [8, 72], C.red),
    upright(
      [1.6, 1.6, 10],
      [40, 86],
      shape('M-9 -14l-10 13h10zM9 -14l10 13h-10z', C.red),
      shape('M-10 -8q-4 -48 10 -74q14 26 10 74z', C.white),
      shape('M-6.6 -62q2.6 -12 6.6 -20q4 8 6.6 20z', C.yellow),
      disc(0, -46, 5.5, C.sky),
      rect(-6, -8, 12, 5, C.slate),
    ),
  );

const onSquare = (building: Drawing): Drawing =>
  all(field(-0.25, 0.05, 3.35, 3.05, mix(C.stone, C.white, 0.6)), building);

/** Each has a square of its own, so that it stands out from the city around it. No level: the end of the road. */
export const company = (level: string | undefined): Drawing =>
  onSquare(level === undefined ? launchPad() : (COMPANIES[level] ?? office)());
