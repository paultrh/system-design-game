import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, STAFF, banana, monkey, passer, person, plant } from './cast';
import { C, at, box, dot, limb, line, only, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

/** What stands along the road, on (0, 0). Each act has a few, which take turns. */
type Thing = (mood: Difficulty) => unknown;

/** Somebody in good times, somebody else in bad ones. */
const who = (normal: () => unknown, hard: () => unknown, chaos: () => unknown): Thing => {
  return (mood) => only(mood, { normal, hard, chaos });
};

const thief = (holds: unknown = banana()) =>
  at(
    0,
    -18,
    monkey({
      hands: [
        [-20, -28],
        [22, -26],
      ],
      holds,
    }),
    { scale: 1.25 },
  );

const greenery: Thing = (mood) =>
  plant(46, mood === 'hard' ? 'dry' : mood === 'chaos' ? 'bananas' : 'well');

const boxes = () => svg`${box(-40, -34, 46, 34, C.card)}${line('M-40-22H6M-17-34V-22', C.bark, 2)}
  ${box(8, -26, 34, 26, C.card)}${line('M8-16H42', C.bark, 2)}
  ${box(-26, -62, 40, 28, C.card)}${at(-6, -48, prop.logo(0.9, C.ink))}`;

const books = () => svg`${box(-30, -10, 58, 10, C.blue)}${box(-26, -20, 50, 10, C.yellow)}
  ${box(-30, -31, 54, 11, C.red)}${at(-2, -31, prop.mug())}`;

const lamppost = () => svg`${limb('M0 0V-92Q0-102 12-102H22', C.slate, 4)}
  ${shape('M12-102H40L34-90H18z', C.yellow)}${line('M-9 0H9', C.ink, 5)}`;

const bench = () => svg`${line('M-32-16V0M32-16V0', C.ink, 4)}${box(-42, -22, 84, 7, C.wood)}
  ${box(-42, -44, 84, 8, C.wood)}${line('M-32-36V-22M32-36V-22', C.ink, 4)}`;

const hydrant = () => svg`${shape('M-11 0V-28Q-11-40 0-40Q11-40 11-28V0z', C.red)}
  ${box(-17, -28, 34, 9, C.red)}${box(-15, -5, 30, 6, C.red)}${dot(0, -23, 4, C.yellow)}`;

const sign = () => svg`${box(-24, -84, 48, 76, C.ink, 5)}${at(0, -50, prop.logo(1.5))}
  ${line('M-14-8V0M14-8V0', C.ink, 4)}`;

const crowd = () =>
  svg`${times(7, (i) => passer(-42 + i * 14, (i % 3) * -7, [C.teal, C.red, C.white, C.blue, C.orange, C.green, C.purple][i]!))}`;

const camera = () => svg`${limb('M0 0V-78', C.slate, 5)}${line('M-10 0H10', C.ink, 5)}
  ${at(0, -84, svg`${box(-24, -12, 40, 22, C.white, 4)}${dot(20, -1, 8, C.ink)}<g class="blink" stroke="none">${dot(-16, -6, 3, C.red)}</g>`, { tilt: 14 })}`;

const barrier = () => svg`${box(-46, -40, 14, 40, C.slate)}${limb('M-39-32H50', C.white, 8)}
  ${line('M-20-36l10 8M2-36l10 8M24-36l10 8', C.red, 5)}`;

const flag = (
  mood: Difficulty,
) => svg`${line('M-14 0H14', C.ink, 6)}${limb('M0 0V-100', C.shade, 4)}
  ${shape('M3-100Q24-110 44-98T78-98V-62Q62-54 44-62T3-62z', C.yellow)}
  ${mood === 'chaos' ? at(38, -82, banana(), { scale: 1.3 }) : at(40, -80, prop.logo(1.6, C.ink))}`;

const island = (
  art: unknown,
) => svg`${shape('M-58 2Q-50-12-18-9Q20-16 50-6Q66 6 40 12Q0 20-40 13Q-60 12-58 2z', C.leaf)}
  ${tint('M-48 7Q0 18 48 6Q40 13 0 15T-48 7z', C.ink, 0.12)}${art}`;

const ROADSIDE: readonly (readonly Thing[])[] = [
  [
    who(
      () => prop.pizzaBoxes(6),
      () => svg`${at(0, -96, prop.leak(68))}${prop.bucket(C.red)}`,
      () => svg`${prop.pizzaBoxes(2)}${at(0, -14, thief(), { scale: 0.85 })}`,
    ),
    books,
    greenery,
  ],
  [
    boxes,
    who(
      () => person('carry', STAFF[2]!, { holds: at(4, 8, prop.pizzaBoxes(2), { scale: 0.7 }) }),
      () => svg`${prop.bucket()}${at(30, 0, prop.candle())}${at(-34, 0, prop.candle())}`,
      () => svg`${thief()}${at(40, 0, prop.fire(0.7))}`,
    ),
    () => prop.tree(96),
  ],
  [
    lamppost,
    who(
      () => person('walk', STAFF[1]!),
      () => at(0, 0, person('sip', { ...STAFF[1]!, hair: 'beanie', hairColor: C.teal }), {}),
      () => svg`${thief()}${at(-34, -34, prop.sparks(), { scale: 0.7 })}`,
    ),
    hydrant,
  ],
  [
    camera,
    who(
      () => person('point', { ...STAFF[1]!, hair: 'beanie', hairColor: C.ink }),
      () => svg`${barrier()}${at(-30, 0, prop.candle())}`,
      () => svg`${barrier()}${at(0, -26, thief(), { scale: 0.85 })}`,
    ),
    barrier,
  ],
  [
    () => prop.tree(104),
    bench,
    who(
      () => person('sip', ADVISOR, { holds: prop.mug() }),
      () => svg`${prop.rack(3, 46)}${at(30, -44, prop.priceTag())}`,
      () => svg`${prop.rack(3, 46)}${at(0, -46, thief(), { scale: 0.85 })}`,
    ),
    greenery,
  ],
  [
    sign,
    who(
      crowd,
      () => svg`${sign()}${at(20, -74, prop.priceTag(1.1))}`,
      () => svg`${times(3, (i) => at(-32 + i * 32, i % 2 ? -6 : 0, thief(), { scale: 0.6 }))}`,
    ),
    () => prop.rack(6, 50),
    () => prop.tree(88, C.leaf),
  ],
  [
    (mood) => island(flag(mood)),
    () => island(svg`${at(-16, 0, prop.tree(70))}${at(22, 4, prop.tree(50, C.leaf))}`),
    (mood) => island(at(0, 2, mood === 'chaos' ? thief() : prop.rack(3, 40))),
  ],
];

/** The nth thing along the road of an act. */
export function roadside(act: number, index: number, mood: Difficulty): Art {
  const things = ROADSIDE[act - 1]!;
  return svg`<svg class="scene" viewBox="-70 -116 140 134" aria-hidden="true">${things[index % things.length]!(mood)}</svg>`;
}
