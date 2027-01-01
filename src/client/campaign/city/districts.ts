import {
  C,
  INK,
  all,
  block,
  disc,
  dome,
  door,
  each,
  field,
  gable,
  onLeft,
  onRight,
  place,
  rect,
  shape,
  stroke,
  tower,
  tube,
  upright,
  wedge,
} from './brushes';
import type { Drawing } from './brushes';

/** What the road goes through in one act. The city grows with the company, from a campus to a downtown by the sea. */
export interface District {
  ground: string;
  street: string;
  /** How much of the ground is built on, from 0 to 1. The companies of the levels should stand out. */
  density: number;
  /** What stands around, each on 2 by 2 tiles. */
  buildings: readonly Drawing[];
  /** What the border with the district before is made of. */
  border: 'street' | 'river' | 'coast';
}

const tree = (x: number, y: number, k = 1, color: string = C.green) =>
  upright(
    [x, y, 0],
    [18 * k, 30 * k],
    rect(-1.6, -9 * k, 3.2, 9 * k, C.bark),
    shape(
      `M0 ${-30 * k}c${7 * k} 0 ${9 * k} ${7 * k} ${8 * k} ${13 * k}c0 ${8 * k} ${-16 * k} ${8 * k} ${-16 * k} 0c${-k} ${-6 * k} ${k} ${-13 * k} ${8 * k} ${-13 * k}z`,
      color,
    ),
  );
const grove = (color: string = C.green) =>
  all(
    tree(0.5, 0.45, 1.05, color),
    tree(1.5, 0.7, 0.85, color),
    tree(0.7, 1.5, 0.9, color),
    tree(1.5, 1.6, 1.1, color),
  );
const car = (x: number, y: number, color: string) =>
  all(
    block([x, y], [0.8, 0.42], [2, 6], color),
    block([x + 0.18, y + 0.05], [0.42, 0.32], [8, 5], C.glass),
  );
const rack = (x: number, y: number, h: number) =>
  all(
    block([x, y], [0.8, 0.8], [0, h], C.slate),
    onLeft(
      x,
      y + 0.8,
      h,
      ...Array.from({ length: Math.floor(h / 7) }, (_, i) =>
        rect(3, 3 + i * 7, 13, 4, i % 3 ? C.steel : C.leaf),
      ),
    ),
  );
const flats = (h: number, color: string, floors: number, glass?: string) =>
  all(
    tower([0.12, 0.12], [1.76, 1.76], [0, h], color, floors, glass),
    block([0.5, 0.5], [0.6, 0.6], [h, 7], C.stone),
  );
const home = (color: string, roof: string) =>
  all(
    block([0.25, 0.25], [1.4, 1.5], [0, 20], color),
    onLeft(0.25, 1.75, 17, rect(4, 2, 9, 8, C.sky)),
    onLeft(1.2, 1.75, 0, door(C.slate, 8, 13)),
    onRight(1.65, 1.75, 17, rect(6, 2, 9, 8, C.sky), rect(21, 2, 9, 8, C.sky)),
    gable([0.15, 0.15], [1.6, 1.7], [20, 17], roof, color),
  );
const garage = () =>
  all(
    block([0.2, 0.2], [1.5, 1.4], [0, 20], C.white),
    onLeft(0.2, 1.6, 17, rect(5, 2, 26, 15, C.steel), stroke('M5 7h26M5 12h26', INK, 1.2)),
    gable([0.1, 0.1], [1.7, 1.6], [20, 13], C.orange),
    car(0.9, 1.75, C.red),
  );
const pylon = () =>
  upright([1, 1, 0], [30, 52], stroke('M-9 0L0 -50L9 0M-6 -16h12M-13 -36h26M-11 -44h22', INK, 2.2));
const court = () =>
  all(
    field(0.1, 0.1, 1.8, 1.8, C.orange),
    field(0.3, 0.3, 1.4, 1.4, C.orange),
    upright([0.3, 1, 0], [14, 26], stroke('M0 0v-20'), rect(-6, -26, 12, 9, C.white)),
  );
const benches = () =>
  all(
    block([0.3, 0.6], [1.2, 0.5], [0, 7], C.wood),
    block([0.3, 1.35], [1.2, 0.5], [0, 7], C.wood),
    tree(1.7, 0.4, 0.7, C.leaf),
  );
const pond = () =>
  all(
    field(0.1, 0.1, 1.8, 1.8, C.sky),
    upright([1, 1.1, 0], [24, 10], stroke('M-11 -5q4 -3 8 0t8 0M-3 0q4 -3 8 0', C.white, 1.6)),
  );
const containers = () =>
  all(
    block([0.1, 0.2], [1.7, 0.75], [0, 14], C.red),
    block([0.1, 1.05], [1.7, 0.75], [0, 14], C.blue),
    block([0.1, 0.2], [1.7, 0.75], [14, 14], C.green),
  );
const parcels = () =>
  all(
    block([0.4, 0.4], [0.6, 0.6], [0, 14], C.card),
    block([1.05, 0.7], [0.6, 0.6], [0, 10], C.card),
    block([0.5, 1.2], [0.6, 0.6], [0, 12], C.card),
  );
const crane = () =>
  all(
    block([0.8, 0.9], [0.4, 0.4], [0, 8], C.steel),
    upright(
      [1, 1.1, 8],
      [56, 66],
      stroke('M-3 0V-58M3 0V-58M-3 0L3 -12L-3 -24L3 -36L-3 -48', C.orange, 2.4),
      stroke('M-16 -56H27M0 -66L-16 -56M0 -66L26 -56M20 -56v18', INK, 2),
      rect(16, -38, 9, 7, C.card),
      rect(-18, -56, 8, 8, C.steel),
    ),
  );
const watchtower = () =>
  all(
    block([0.7, 0.7], [0.7, 0.7], [0, 40], C.slate),
    block([0.5, 0.5], [1.1, 1.1], [40, 14], C.yellow),
    onLeft(0.5, 1.6, 52, rect(3, 2, 20, 7, C.glass)),
    onRight(1.6, 1.6, 52, rect(3, 2, 20, 7, C.glass)),
    gable([0.45, 0.45], [1.2, 1.2], [54, 9], C.slate, C.slate),
  );
const wall = () =>
  all(
    block([0.1, 0.9], [1.8, 0.2], [0, 16], C.stone),
    upright(
      [1, 1.05, 16],
      [14, 18],
      stroke('M0 0v-9'),
      shape('M-7 -17h10l4 4 -4 4h-10z', C.slate),
      disc(-3, -13, 1.6, C.red),
    ),
  );
const vault = () =>
  all(
    tube([1, 1], 0.8, [0, 26], C.steel, { top: C.stone }),
    dome([1, 1], 0.62, 26, C.slate, 0.6),
    onLeft(0.5, 1.8, 0, disc(12, -16, 7, C.stone), stroke('M12 -21v10M7 -16h10', INK, 1.6)),
  );
const barrier = () =>
  all(
    block([0.1, 0.9], [0.4, 0.4], [0, 18], C.stone),
    block([1.5, 0.9], [0.4, 0.4], [0, 18], C.stone),
    upright(
      [1, 1.2, 8],
      [40, 8],
      stroke('M-17 -7L17 10', INK, 5),
      stroke('M-17 -7L17 10', C.red, 2.4),
    ),
  );
const fountain = () =>
  all(
    tube([1, 1], 0.7, [0, 6], C.stone, { top: C.sky }),
    upright([1, 1, 5], [20, 20], stroke('M0 0v-13M0 -13q-8 -5 -9 6M0 -13q8 -5 9 6', C.white, 2.6)),
  );
const greenhouse = () =>
  all(tube([1, 1], 0.85, [0, 10], C.white, { top: C.leaf }), dome([1, 1], 0.8, 10, C.glass));
const round = (h: number, color: string, rings: number, glass?: string) =>
  all(
    tube([1, 1], 0.78, [0, h], color, { rings, ...(glass && { glass }) }),
    tube([1, 1], 0.4, [h, 8], C.stone),
  );
const observatory = () =>
  all(
    tube([1, 1], 0.72, [0, 24], C.white, { rings: 1, glass: C.sky }),
    dome([1, 1], 0.72, 24, C.steel),
    upright(
      [1.2, 0.9, 34],
      [22, 22],
      stroke('M0 -6L11 -20', INK, 6),
      stroke('M0 -6L11 -20', C.cream, 3),
    ),
  );
const dataCentre = () =>
  all(
    block([0.05, 0.05], [1.9, 1.9], [0, 24], C.stone),
    onLeft(0.05, 1.95, 21, ...[4, 13, 22, 31].map((u) => rect(u, 0, 6, 16, C.slate))),
    onRight(1.95, 1.95, 21, ...[4, 13, 22, 31].map((u) => rect(u, 0, 6, 16, C.leaf))),
    each([0.55, 1.45], (x) =>
      each([0.55, 1.45], (y) => tube([x, y], 0.27, [24, 5], C.steel, { top: C.slate })),
    ),
  );
/** Data of four kinds, each in a tank of its own. */
const silos = () =>
  all(
    tube([0.55, 0.55], 0.42, [0, 34], C.blue, { rings: 2, top: C.sky }),
    tube([1.5, 0.6], 0.42, [0, 26], C.orange, { rings: 1, top: C.cream }),
    tube([0.6, 1.5], 0.42, [0, 24], C.leaf, { rings: 1, top: C.cream }),
    tube([1.5, 1.5], 0.42, [0, 32], C.purple, { rings: 2, top: C.cream }),
  );

/** Skyscrapers. No two alike. */
const steps = (color: string, glass: string) =>
  all(
    tower([0.1, 0.1], [1.8, 1.8], [0, 38], color, 3, glass),
    tower([0.35, 0.35], [1.3, 1.3], [38, 34], color, 3, glass),
    tower([0.6, 0.6], [0.8, 0.8], [72, 24], color, 2, glass),
    upright([1, 1, 96], [6, 26], stroke('M0 0v-24', INK, 3), disc(0, -24, 2.6, C.red)),
  );
const blade = () =>
  all(
    tower([0.25, 0.25], [1.5, 1.5], [0, 78], C.teal, 7, C.cream),
    wedge([0.25, 0.25], [1.5, 1.5], [78, 34], C.leaf),
  );
const needle = () =>
  all(
    block([0.15, 0.15], [1.7, 1.7], [0, 96], C.blue, 0.42),
    onLeft(0.62, 1.55, 70, stroke('M-3 -6h22M-4 8h25M-6 22h29M-7 36h31M-9 50h35', C.cream, 3)),
    onRight(1.55, 1.6, 70, stroke('M-2 -6h20M-3 8h23M-4 22h27M-6 36h30M-7 50h33', C.sky, 3)),
    upright([1, 1, 96], [6, 30], stroke('M0 0v-28', INK, 3)),
  );
const twins = () =>
  all(
    tower([0.05, 0.65], [0.75, 0.95], [0, 82], C.purple, 7, C.yellow),
    tower([1.2, 0.45], [0.75, 0.95], [0, 98], C.purple, 8, C.yellow),
    block([0.8, 0.95], [0.4, 0.3], [52, 8], C.stone),
  );
const drum = () => all(round(88, C.slate, 9, C.yellow), dome([1, 1], 0.4, 96, C.yellow));
const gherkin = () =>
  all(
    tube([1, 1], 0.72, [0, 62], C.teal, { rings: 6, glass: C.cream }),
    dome([1, 1], 0.72, 62, C.teal, 1.5),
  );
const helipad = () =>
  all(
    tower([0.15, 0.15], [1.7, 1.7], [0, 26], C.slate, 2, C.yellow),
    upright(
      [1, 1, 26],
      [30, 8],
      disc(0, -1, 15, C.steel, 7),
      stroke('M-4 -4v6M4 -4v6M-4 -1h8', C.white, 2),
    ),
  );
const arena = () =>
  all(
    tube([1, 1], 0.9, [0, 16], C.stone, { rings: 1, glass: C.purple }),
    dome([1, 1], 0.85, 16, C.white, 0.5),
  );

const wave = () =>
  upright([1, 1.2, 0], [30, 12], stroke('M-14 -8q5 -4 9 0t9 0t9 0M-8 -1q5 -4 9 0', C.sky, 2));
const buoy = () =>
  upright(
    [1, 1.2, 0],
    [20, 24],
    shape('M-6 -3l3 -13h6l3 13z', C.orange),
    disc(0, -19, 3, C.yellow),
    stroke('M-10 0q5 -3 10 0t10 0', C.sky, 1.8),
  );
const anchored = () =>
  upright(
    [1, 1.4, 0],
    [40, 42],
    shape('M-17 -9h34l-6 9h-22z', C.red),
    stroke('M0 -9v-32'),
    shape('M2 -39v26h15z'),
    shape('M-2 -32v19h-11z', C.cream),
  );
const turbine = () =>
  upright(
    [1, 1.2, 0],
    [40, 62],
    shape('M-2.5 0L-1 -42h2L2.5 0z'),
    shape('M0 -42l-3 -18 5 1zM0 -42l17 6 -3 4zM0 -42l-14 11 -1 -5z'),
    disc(0, -42, 3, C.steel),
  );

/** In the order of the acts. */
export const DISTRICTS: readonly District[] = [
  {
    ground: '#efd3a4',
    street: '#e0bf8a',
    density: 0.4,
    border: 'street',
    buildings: [
      flats(50, C.brick, 4, C.cream),
      home(C.cream, C.brick),
      grove(C.leaf),
      benches(),
      grove(C.leaf),
      flats(34, C.card, 3, C.sky),
      court(),
    ],
  },
  {
    ground: '#a9d79c',
    street: '#93c589',
    density: 0.65,
    border: 'street',
    buildings: [
      home(C.white, C.red),
      grove(),
      garage(),
      home(C.cream, C.blue),
      pond(),
      home(C.sky, C.slate),
      pylon(),
      grove(),
    ],
  },
  {
    ground: '#ccd5dc',
    street: '#b3bfca',
    density: 0.7,
    border: 'river',
    buildings: [
      flats(66, C.sky, 5, C.white),
      containers(),
      crane(),
      flats(46, C.stone, 4, C.sky),
      grove(C.leaf),
      round(44, C.white, 3, C.sky),
      parcels(),
      all(car(0.2, 0.3, C.yellow), car(1, 0.95, C.yellow), car(0.2, 1.5, C.yellow)),
    ],
  },
  {
    ground: '#aebdd0',
    street: '#98a9bf',
    density: 0.36,
    border: 'street',
    buildings: [
      watchtower(),
      vault(),
      grove(),
      flats(44, C.slate, 3, C.yellow),
      wall(),
      grove(),
      flats(58, C.steel, 4, C.cream),
      barrier(),
    ],
  },
  {
    ground: '#a5dcc4',
    street: '#8dcab0',
    density: 0.72,
    border: 'street',
    buildings: [
      greenhouse(),
      round(56, C.white, 5, C.sky),
      grove(),
      dataCentre(),
      fountain(),
      observatory(),
      pond(),
      flats(42, C.white, 3, C.sky),
      grove(),
    ],
  },
  {
    ground: '#c3bfe0',
    street: '#aca7d0',
    density: 0.6,
    border: 'street',
    buildings: [
      dataCentre(),
      all(rack(0.2, 0.3, 40), rack(1.05, 0.3, 28), rack(0.2, 1.15, 28), rack(1.05, 1.15, 40)),
      grove(),
      silos(),
      flats(46, C.white, 3, C.purple),
      pylon(),
      vault(),
      round(48, C.steel, 4, C.leaf),
      grove(),
    ],
  },
  {
    ground: '#40537a',
    street: '#33456a',
    density: 0.92,
    border: 'river',
    buildings: [
      steps(C.blue, C.cream),
      drum(),
      blade(),
      dataCentre(),
      twins(),
      gherkin(),
      needle(),
      arena(),
      steps(C.purple, C.yellow),
      helipad(),
      all(rack(0.2, 0.3, 40), rack(1.05, 0.3, 40), rack(0.2, 1.15, 28), rack(1.05, 1.15, 28)),
      flats(64, C.slate, 5, C.yellow),
      grove(C.teal),
    ],
  },
  {
    ground: '#1d5f8f',
    street: '#1d5f8f',
    density: 0.45,
    border: 'coast',
    buildings: [wave(), anchored(), wave(), buoy(), wave(), turbine(), wave()],
  },
];

/** The airport at the top of the map, on an island of its own. `size` is the length of its runway, in tiles. */
export function airport(size: number): Drawing {
  const parked = (x: number, y: number) =>
    upright(
      [x, y, 0],
      [34, 22],
      shape('M-3 -8l-9 -9h5l12 9z', C.sky),
      shape('M-16 -7q0 -5 7 -5h18q7 0 8 5q-1 4 -8 4h-18q-6 0 -7 -4z'),
      shape('M-15 -9l-2 -10h5l5 7z', C.red),
      shape('M-2 -5l-7 9h5l12 -9z', C.sky),
    );
  const middle = size / 2;
  return all(
    field(-0.6, -0.6, 7.2, size + 1.2, C.steel),
    field(-0.4, -0.4, 6.8, size + 0.8, '#b9d8a6'),
    // The runway goes up to the right.
    field(4, 0, 1.7, size, C.slate),
    {
      paint: [
        stroke(
          `M${[place(4.85, 0.8), place(4.85, size - 0.8)].map(({ x, y }) => `${x} ${y}`).join('L')}`,
          C.white,
          2.4,
        ),
      ],
      reach: [],
    },
    field(2.3, middle - 3, 1.7, 6, '#ccd5dc'),
    block([0.2, middle - 2.6], [1.7, 5.2], [0, 18], C.white),
    onLeft(0.2, middle + 2.6, 15, rect(4, 0, 32, 9, C.sky)),
    onRight(1.9, middle + 2.6, 15, rect(5, 0, 114, 9, C.sky)),
    dome([1.05, middle], 0.85, 18, C.sky, 0.6),
    tube([0.8, middle - 3.6], 0.26, [0, 46], C.stone),
    tube([0.8, middle - 3.6], 0.5, [46, 10], C.sky, { top: C.red }),
    parked(3, middle - 1.6),
    parked(3, middle + 1.2),
  );
}
/** Where the wheels touch the runway of the airport, and where the plane stops. */
export const runway = (size: number) => [place(4.85, 0.8), place(4.85, size - 1.6)] as const;
