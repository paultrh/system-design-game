import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { banana, monkey, monkeyHead, plant } from './cast';
import { dorm } from './dorm';
import { garage } from './garage';
import { founder } from './founder';
import { C, at, box } from './ink';
import type { Art } from './ink';
import { headquarters } from './headquarters';
import { lobby } from './lobby';
import { megacorp } from './megacorp';
import { office } from './office';
import { orbit } from './orbit';
import { roadside } from './roadside';
import { bucket, candle, fire, laptop, leak, mug, rack, sparks } from './props';

export { founder, roadside };

/** What a difficulty feels like, for a server and its plant. */
const FEELINGS: Record<Difficulty, () => Art> = {
  normal: () => svg`${at(36, 88, rack(5, 40))}${at(82, 88, plant(40))}${at(110, 88, mug(C.red))}`,
  hard: () => svg`${at(34, 88, bucket(C.red))}${box(8, 4, 52, 8)}${at(34, 14, leak(44))}
    ${at(84, 88, laptop(true), { scale: 0.95 })}${at(118, 88, candle())}`,
  chaos: () => svg`${at(34, 88, rack(5, 40), { tilt: -9 })}
    ${at(
      84,
      74,
      monkey({
        hands: [
          [-32, -30],
          [24, -28],
        ],
        holds: banana(),
      }),
    )}${at(54, 34, sparks())}`,
};

export const feeling = (mood: Difficulty): Art =>
  svg`<svg class="scene" viewBox="0 0 132 92" aria-hidden="true">${FEELINGS[mood]()}</svg>`;

/** A reminder that a level was won the hard way. */
export const medal = (won: Exclude<Difficulty, 'normal'>): Art =>
  svg`<svg class="scene" viewBox="-20 -20 40 40" aria-hidden="true">${won === 'chaos' ? monkeyHead() : at(0, 17, fire(0.78))}</svg>`;

/** One picture of the company per act, in order. */
const SCENES: readonly ((mood: Difficulty) => Art)[] = [
  dorm,
  garage,
  office,
  lobby,
  headquarters,
  megacorp,
  orbit,
];

export const scene = (act: number, mood: Difficulty): Art =>
  svg`<svg class="scene" viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[act - 1]!(mood)}</svg>`;
