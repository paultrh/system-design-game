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
const POSES = {
  stand: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-13, -48], [-10, -34]], [[13, -48], [13, -34]]],
    legs: STANDING,
  },
  cheer: {
    hip: [0, -38],
    neck: [0, -62],
    arms: [[[-19, -72], [-18, -96]], [[19, -72], [20, -96]]],
    legs: [[[-7, -19], [-10, -2]], [[7, -19], [9, -2]]],
  },
  walk: {
    hip: [0, -38],
    neck: [3, -62],
    arms: [[[14, -50], [22, -40]], [[-12, -52], [-14, -36]]],
    legs: [[[-4, -20], [-18, -6]], [[12, -22], [14, -2]]],
  },
} satisfies Record<string, Pose>; // prettier-ignore

type Hair = 'mop' | 'beanie';

const HAIR: Record<Hair, (color: string) => Art> = {
  mop: (color) =>
    shape(
      'M-13 2C-18-10-12-19-1-17C6-22 17-15 14-5C10-3 9-9 5-8C0-7-5-8-8-3C-9 0-10 3-13 2z',
      color,
    ),
  beanie: (color) =>
    svg`${shape('M-14-3C-15-18 14-20 14-5z', color)}${limb('M-13-4L13-5', color, 4)}${dot(0, -18, 3.5, C.white)}`,
};

export interface Look {
  top: string;
  hair: Hair;
  hairColor: string;
  legs: string;
}

const SKIN = '#f2c9a1';

/** The one who had the idea. Always in yellow. */
export const FOUNDER: Look = {
  top: C.yellow,
  hair: 'mop',
  hairColor: '#4a3327',
  legs: C.slate,
};
export function person(pose: keyof typeof POSES, look: Look): Art {
  const { hip, neck, arms, legs } = POSES[pose] as Pose;
  const from = (joint: Point, [bend, end]: readonly [Point, Point]) =>
    `M${joint[0]} ${joint[1]}L${bend[0]} ${bend[1]}L${end[0]} ${end[1]}`;
  const shoulder: Point = [neck[0], neck[1] + 4];
  const leg = (joints: readonly [Point, Point]) => svg`
    ${limb(from(hip, joints), look.legs, 9)}
    ${line(`M${joints[1][0]} ${joints[1][1]}h6`, C.ink, 7)}`;
  const arm = (joints: readonly [Point, Point]) => svg`
    ${limb(from(shoulder, joints), look.top, 6)}
    ${dot(joints[1][0], joints[1][1], 4.5, SKIN)}`;
  return svg`${arm(arms[0])}${leg(legs[0])}${leg(legs[1])}
    ${limb(`M${hip[0]} ${hip[1] - 3}L${neck[0]} ${neck[1]}`, look.top, 21)}
    ${at(neck[0] + 2, neck[1] - 24, head(look))}
    ${arm(arms[1])}`;
}

/** Centred on (0, 0), with glasses. */
const head = ({ hair, hairColor }: Look): Art => svg`${dot(0, 0, 13.5, SKIN)}
  ${HAIR[hair](hairColor)}
  <g stroke="none">${dot(3, 0, 1.9)}${dot(10, 0, 1.9)}</g>
  ${line('M-1.500 0a4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0M7.500 0a3.500 4.500 0 1 0 7 0a3.500 4.500 0 1 0-7 0', C.ink, 1.6)}
  ${line('M3 7q4 3 7 0', C.ink, 2)}`;

interface Antics {
  /** Where the hands and feet are, seen from the middle of the body. */
  hands?: readonly [Point, Point];
  feet?: readonly [Point, Point];
  holds?: unknown;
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
    ${at(0, -31, monkeyHead())}
    ${at(hands[1][0], hands[1][1], antics.holds ?? nothing)}
    ${limbs([0, -14], hands[1], 9)}`;
}

export const monkeyHead = (): Art => svg`${dot(-12, 0, 5, C.muzzle)}${dot(12, 0, 5, C.muzzle)}
  ${dot(0, 0, 12, C.fur)}
  ${tint('M0-6C-4-11-10-7-9-1C-12 4-7 10 0 10C7 10 12 4 9-1C10-7 4-11 0-6z', C.muzzle)}
  <g stroke="none">${dot(-4, -2, 2)}${dot(4, -2, 2)}</g>
  ${shape('M-6 3Q0 5 6 3Q4 9 0 9Q-4 9-6 3z', C.white)}`;

const leafAt = (x: number, y: number, tilt: number, size: number, color: string) =>
  at(x, y, shape('M0 0C-10-6-9-20 0-28C9-20 10-6 0 0z', color), { tilt, scale: size });

/** It stands in the server room when all goes well. */
export function plant(height: number): Art {
  const leaves = Math.max(2, Math.round(height / 13));
  const size = 0.55 + height / 130;
  return svg`${limb(`M0-14Q2 ${-14 - height / 2} 0 ${-14 - height}`, C.green, 3)}
    ${Array.from({ length: leaves }, (_, i) => {
      const y = -14 - height * ((i + 1) / leaves);
      const tilt = i === leaves - 1 ? 8 : (i % 2 ? 1 : -1) * (62 - i * 4);
      return leafAt(0, y, tilt, size, i % 2 ? C.leaf : C.green);
    })}
    ${shape('M-11-16H11L8 0H-8z', C.orange)}${line('M-12-16H12', C.ink, 3.5)}`;
}

export const banana = (): Art =>
  svg`${shape('M-2-9C-1 2 5 8 15 7C13 14-6 14-8-8z', C.yellow)}${line('M-5-9V-12', C.ink, 3)}`;
