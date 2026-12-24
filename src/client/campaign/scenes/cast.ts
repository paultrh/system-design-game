import { nothing, svg } from 'lit';
import { C, at, dot, limb, line, shape, tint } from './ink';
import type { Art, Point } from './ink';

/** Everybody stands with their feet at (0, 0), looks to the right, and is about 105 units tall. */
interface Pose {
  hip: Point;
  neck: Point;
  /** Elbow then hand, knee then foot. The far one first. */
  arms: readonly [readonly [Point, Point], readonly [Point, Point]];
  legs: readonly [readonly [Point, Point], readonly [Point, Point]];
}

const STANDING: Pose['legs'] = [
  [[-5, -19], [-7, -2]],
  [[5, -19], [6, -2]],
]; // prettier-ignore
const SITTING: Pose['legs'] = [
  [[18, -30], [16, -2]],
  [[23, -28], [24, -2]],
]; // prettier-ignore

const POSES = {
  stand: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-13, -48], [-10, -34]], [[13, -48], [13, -34]]],
    legs: STANDING,
  },
  sip: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-14, -50], [-3, -38]], [[17, -50], [17, -68]]],
    legs: STANDING,
  },
  point: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-15, -50], [-6, -40]], [[17, -66], [33, -76]]],
    legs: STANDING,
  },
  cheer: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-19, -72], [-18, -96]], [[19, -72], [20, -96]]],
    legs: [[[-7, -19], [-10, -2]], [[7, -19], [9, -2]]],
  },
  carry: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[10, -44], [25, -48]], [[8, -42], [24, -44]]],
    legs: STANDING,
  },
  walk: {
    hip: [0, -38],
    neck: [3, -62],
    arms: [[[14, -50], [22, -40]], [[-12, -52], [-14, -36]]],
    legs: [[[-4, -20], [-18, -6]], [[12, -22], [14, -2]]],
  },
  run: {
    hip: [0, -38],
    neck: [8, -60],
    arms: [[[24, -58], [36, -68]], [[-10, -56], [-18, -42]]],
    legs: [[[-10, -24], [-28, -22]], [[16, -28], [20, -6]]],
  },
  push: {
    hip: [-14, -36],
    neck: [4, -56],
    arms: [[[18, -50], [33, -52]], [[16, -42], [32, -42]]],
    legs: [[[-20, -18], [-38, -3]], [[2, -22], [-6, -2]]],
  },
  type: {
    hip: [0, -30],
    neck: [3, -54],
    arms: [[[12, -36], [32, -42]], [[12, -34], [31, -39]]],
    legs: SITTING,
  },
  lounge: {
    hip: [0, -28],
    neck: [-8, -50],
    arms: [[[-12, -34], [6, -32]], [[9, -40], [16, -52]]],
    legs: [[[20, -32], [32, -4]], [[24, -30], [40, -5]]],
  },
  pedal: {
    hip: [0, -52],
    neck: [14, -72],
    arms: [[[26, -58], [36, -60]], [[24, -54], [35, -56]]],
    legs: [[[16, -40], [8, -16]], [[20, -48], [18, -26]]],
  },
} satisfies Record<string, Pose>; // prettier-ignore

type Hair = 'mop' | 'bun' | 'short' | 'long' | 'curls' | 'bald' | 'beanie' | 'cap';

const HAIR: Record<Hair, (color: string) => Art> = {
  mop: (color) =>
    shape(
      'M-13 2C-18-10-12-19-1-17C6-22 17-15 14-5C10-3 9-9 5-8C0-7-5-8-8-3C-9 0-10 3-13 2z',
      color,
    ),
  bun: (color) =>
    svg`${dot(-12, -12, 6, color)}${shape('M-12 4C-18-10-10-17 0-16C9-17 14-10 12-4C5-5 0-9-4-9C-6-4-9-1-12 4z', color)}`,
  short: (color) =>
    shape('M-13 1C-16-10-9-17 1-16C9-16 14-11 13-5C6-8-1-9-6-8C-8-5-10-2-13 1z', color),
  long: (color) =>
    shape('M-10 16C-17 12-19-4-13-11C-7-19 9-19 13-6C6-6 0-8-5-8C-7 0-4 10-6 15z', color),
  curls: (color) =>
    svg`${shape('M-12 5C-20 3-20-6-15-8C-17-16-8-21-3-17C2-23 11-20 11-14C17-13 16-6 12-5C6-7-1-9-6-7C-7-3-8 3-12 5z', color)}`,
  bald: (color) => shape('M-2 6C2 9 8 9 12 4C13 12 8 17 2 16C-4 16-8 10-9 2C-6 5-5 5-2 6z', color),
  beanie: (color) =>
    svg`${shape('M-14-3C-15-18 14-20 14-5z', color)}${limb('M-13-4L13-5', color, 4)}${dot(0, -18, 3.5, C.white)}`,
  cap: (color) => svg`${shape('M-13-3C-14-18 12-19 13-5L23-3L22 0z', color)}`,
};

export interface Look {
  top: string;
  hair: Hair;
  hairColor?: string;
  skin?: string;
  legs?: string;
  glasses?: boolean;
  tie?: string;
}

interface Doing {
  /** In the hand in front. */
  holds?: unknown;
  eyes?: 'open' | 'shut' | 'wide';
  /** Cut off at the hips, which are then at (0, 0): for people behind a table. */
  half?: boolean;
}

const SKIN = ['#f2c9a1', '#c98d5e', '#8a5a3c', '#f6d9bd'] as const;

/** The one who had the idea. Always in yellow, in every scene. */
export const FOUNDER: Look = {
  top: C.yellow,
  hair: 'mop',
  hairColor: '#4a3327',
  glasses: true,
  legs: C.slate,
};
/** Advises you at the normal difficulty, and only there. */
export const ADVISOR: Look = {
  top: C.purple,
  hair: 'bun',
  hairColor: '#dfe5ea',
  skin: SKIN[1],
  glasses: true,
};
export const STAFF: readonly Look[] = [
  { top: C.teal, hair: 'curls', hairColor: C.ink, skin: SKIN[2] },
  { top: C.red, hair: 'long', hairColor: C.orange, skin: SKIN[3] },
  { top: C.green, hair: 'bald', hairColor: '#6b4630', skin: SKIN[0] },
  { top: C.blue, hair: 'short', hairColor: C.ink, skin: SKIN[1] },
  { top: C.orange, hair: 'bun', hairColor: '#4a3327', skin: SKIN[0] },
  { top: C.white, hair: 'cap', hairColor: C.blue, skin: SKIN[2] },
  { top: C.purple, hair: 'long', hairColor: C.ink, skin: SKIN[1] },
];

export function person(pose: keyof typeof POSES, look: Look, doing: Doing = {}): Art {
  const { hip, neck, arms, legs } = POSES[pose] as Pose;
  const { top, legs: trousers = C.slate } = look;
  const from = (joint: Point, [bend, end]: readonly [Point, Point]) =>
    `M${joint[0]} ${joint[1]}L${bend[0]} ${bend[1]}L${end[0]} ${end[1]}`;
  const shoulder: Point = [neck[0], neck[1] + 4];
  const leg = (joints: readonly [Point, Point]) => svg`
    ${limb(from(hip, joints), trousers, 9)}
    ${line(`M${joints[1][0]} ${joints[1][1]}h6`, C.ink, 7)}`;
  const arm = (joints: readonly [Point, Point], held: unknown = nothing) => svg`
    ${limb(from(shoulder, joints), top, 6)}
    ${at(joints[1][0], joints[1][1], held)}
    ${dot(joints[1][0], joints[1][1], 4.5, look.skin ?? SKIN[0])}`;
  const body = svg`${arm(arms[0])}${doing.half ? nothing : svg`${leg(legs[0])}${leg(legs[1])}`}
    ${limb(`M${hip[0]} ${hip[1] - 3}L${neck[0]} ${neck[1]}`, top, 21)}
    ${look.tie ? shape(`M${neck[0] + 5} ${neck[1] - 6}l4 16l-4 5l-4 -5z`, look.tie) : nothing}
    ${at(neck[0] + 2, neck[1] - 24, head(look, doing.eyes))}
    ${arm(arms[1], doing.holds)}`;
  return doing.half ? at(0, 38, body) : body;
}

/** Centred on (0, 0). */
export function head(look: Look, eyes: Doing['eyes'] = 'open'): Art {
  const { skin = SKIN[0], hair, hairColor = C.ink, glasses } = look;
  return svg`${dot(0, 0, 13.5, skin)}
    ${HAIR[hair](hairColor)}
    ${
      eyes === 'shut'
        ? line('M1 1q2 2 4 0M8 1q2 2 4 0', C.ink, 2)
        : svg`<g stroke="none">${dot(3, 0, eyes === 'wide' ? 2.6 : 1.9)}${dot(10, 0, eyes === 'wide' ? 2.6 : 1.9)}</g>`
    }
    ${glasses ? line('M-1.500 0a4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0M7.500 0a3.500 4.500 0 1 0 7 0a3.500 4.500 0 1 0-7 0', C.ink, 1.6) : nothing}
    ${eyes === 'wide' ? dot(7, 8, 2.2) : line('M3 7q4 3 7 0', C.ink, 2)}`;
}

interface Antics {
  /** Where the hands and feet are, seen from the middle of the body. */
  hands?: readonly [Point, Point];
  feet?: readonly [Point, Point];
  holds?: unknown;
  /** Something on its head. */
  hat?: unknown;
  tie?: string;
}

const reach = ([x, y]: Point, [toX, toY]: Point, bend: number) =>
  `M${x} ${y}Q${(x + toX) / 2 + bend} ${(y + toY) / 2 + Math.abs(bend) / 2} ${toX} ${toY}`;

/** The body is at (0, 0). Sitting, it reaches 14 units below and 44 above. */
export function monkey(antics: Antics = {}): Art {
  const {
    hands = [
      [-17, 4],
      [17, 4],
    ],
    feet = [
      [-13, 13],
      [13, 13],
    ],
  } = antics;
  const limbs = (from: Point, to: Point, bend: number) => svg`
    ${limb(reach(from, to, bend), C.fur, 5)}${dot(to[0], to[1], 3.8, C.muzzle)}`;
  return svg`${limb('M-5 5C-26 14-32-6-22-10C-16-12-13-4-19-3', C.fur, 3)}
    ${limbs([0, -14], hands[0], -9)}
    ${limbs([-4, 5], feet[0], -7)}${limbs([4, 5], feet[1], 7)}
    ${limb('M0-13V2', C.fur, 17)}${tint('M-5-8Q0-13 5-8V3Q0 9-5 3z', C.muzzle)}
    ${antics.tie ? shape('M0-17l4 13l-4 5l-4-5z', antics.tie) : nothing}
    ${at(0, -31, monkeyHead())}${at(0, -41, antics.hat ?? nothing)}
    ${at(hands[1][0], hands[1][1], antics.holds ?? nothing)}
    ${limbs([0, -14], hands[1], 9)}`;
}

export const monkeyHead = (): Art => svg`${dot(-12, 0, 5, C.muzzle)}${dot(12, 0, 5, C.muzzle)}
  ${dot(0, 0, 12, C.fur)}
  ${tint('M0-6C-4-11-10-7-9-1C-12 4-7 10 0 10C7 10 12 4 9-1C10-7 4-11 0-6z', C.muzzle)}
  <g stroke="none">${dot(-4, -2, 2)}${dot(4, -2, 2)}</g>
  ${shape('M-6 3Q0 5 6 3Q4 9 0 9Q-4 9-6 3z', C.white)}`;

/** One of a crowd, seen from far away. */
export const passer = (x: number, y: number, color: string, skin: string = SKIN[x % 4]!): Art =>
  svg`${limb(`M${x} ${y - 4}v-7`, color, 6)}${dot(x, y - 20, 4.5, skin)}`;

const leafAt = (x: number, y: number, tilt: number, size: number, color: string) =>
  at(x, y, shape('M0 0C-10-6-9-20 0-28C9-20 10-6 0 0z', color), { tilt, scale: size });

/** The same plant from act to act. It grows with the company. */
export function plant(height: number, health: 'well' | 'dry' | 'bananas' = 'well'): Art {
  const dry = health === 'dry';
  const leaves = Math.max(2, Math.round(height / 13));
  const size = 0.55 + height / 130;
  return svg`${limb(`M0-14Q${dry ? 6 : 2} ${-14 - height / 2} ${dry ? 8 : 0} ${-14 - height}`, dry ? '#a89a5b' : C.green, 3)}
    ${Array.from({ length: leaves }, (_, i) => {
      const y = -14 - height * ((i + 1) / leaves);
      const side = i % 2 ? 1 : -1;
      const top = i === leaves - 1;
      if (dry)
        return leafAt(6, y, side * (top ? 100 : 145), size * 0.8, i % 2 ? '#c9b978' : '#a89a5b');
      return leafAt(0, y, top ? 8 : side * (62 - i * 4), size, i % 2 ? C.leaf : C.green);
    })}
    ${health === 'bananas' ? [at(8, -height, banana()), at(-14, -height * 0.7 - 6, banana(), { flip: true })] : nothing}
    ${shape('M-11-16H11L8 0H-8z', C.orange)}${line('M-12-16H12', C.ink, 3.5)}`;
}

export const banana = (): Art =>
  svg`${shape('M-2-9C-1 2 5 8 15 7C13 14-6 14-8-8z', C.yellow)}${line('M-5-9V-12', C.ink, 3)}`;
