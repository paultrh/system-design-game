import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, FOUNDER, STAFF, banana, monkey, monkeyHead, person, plant } from './cast';
import { C, at, box, dot, limb, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const SKY: Record<Difficulty, string> = { normal: '#cfe6f0', hard: '#c6cfd6', chaos: '#f3dfc0' };
const WALL = '#f1e3c4';
const GROUND = 318;

/** Act II: the car had to go. */
export const garage = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${SKY[mood]} />
  ${tint('M0 250Q160 190 320 240T700 230T1200 240V330H0z', '#9ccdb6')}
  ${moving('drift', at(170, 70, prop.cloud()))}${moving('drift', at(1090, 48, prop.cloud(), { scale: 0.8 }))}
  ${neighbour()}
  ${tint(rect(0, 306, 1200, 60), '#7fbf9f')}${tint('M40 312H900L960 360H0V330z', '#b4c0ca')}
  ${line('M0 306H300M1010 306H1200', C.ink)}
  ${house(mood)}
  ${inside(mood)}
  ${driveway(mood)}
  ${garden(mood)}`;

const neighbour = () => svg`
  ${shape(rect(1060, 176, 160, 134), '#bcd0dc')}${shape('M1040 178L1130 116H1210V178z', C.steel)}
  ${box(1100, 206, 48, 46, C.cream)}${line('M1124 206V252M1100 229H1148')}`;

const house = (mood: Difficulty) => svg`
  ${shape(rect(300, 106, 710, 212), WALL)}
  ${tint(rect(880, 113, 129, 204), C.ink, 0.06)}
  ${shape('M276 100L655 10L1034 100V112H276z', '#6b4a5e')}
  ${shape('M318 100L655 22L992 100z', WALL)}
  ${dot(655, 62, 22, C.slate)}${at(655, 62, prop.logo(1.1))}
  ${only(mood, {
    hard: () => svg`${shape('M730 26L850 54L834 84L716 54z', C.blue)}
      ${at(734, 38, prop.tape(30), { tilt: -60 })}${at(842, 68, prop.tape(30), { tilt: -60 })}`,
    chaos: () =>
      at(
        900,
        54,
        monkey({
          hands: [
            [-20, -26],
            [22, -26],
          ],
          holds: banana(),
        }),
        { tilt: 12 },
      ),
  })}
  ${box(918, 206, 64, 112, C.teal)}${box(928, 216, 44, 30, C.glass)}${dot(973, 268, 3.5, C.yellow)}
  ${box(908, 312, 84, 10, C.shade)}
  ${shape(rect(336, 116, 540, 202), '#9aabbc')}
  ${tint(rect(336, 116, 540, 26), C.ink, 0.18)}
  ${tint('M336 300H876V318H336z', '#c9d3da')}${line('M336 300H876', C.ink, 2)}
  ${line('M620 150H760M620 186H760', C.bark, 5)}
  ${box(626, 170, 16, 14, C.red)}${box(646, 166, 16, 18, C.shade)}${box(666, 170, 16, 14, C.yellow)}${box(716, 164, 34, 20, C.card)}
  ${line('M636 152V160M632 160H640M664 152L660 160M664 152L668 160M690 152V162M720 152V160M714 160H728', C.ink, 3)}
  ${at(790, 122, bicycle())}
  ${box(326, 100, 560, 18, C.white)}${line('M326 109H886', C.shade, 2)}`;

const bicycle = () => svg`${dot(0, 40, 15, 'none')}${dot(48, 40, 15, 'none')}
  ${line('M0 40L12 20H38L22 40H0M38 20L48 40M12 20L22 40M36 14H44M8 18H16', C.red, 3)}${line('M24-4V18', C.ink, 2)}`;

const inside = (mood: Difficulty) => svg`
  ${at(
    408,
    316,
    mood === 'hard'
      ? svg`${prop.rack(5, 52)}${at(0, -71, prop.laptop(true))}`
      : svg`${prop.rack(9, 52)}${at(0, -119, prop.laptop())}`,
  )}
  ${line('M434 300C470 300 460 316 500 316H830', C.yellow, 3.5)}
  ${at(512, GROUND, seat(mood))}
  ${at(512, GROUND, person('type', FOUNDER))}
  ${only(mood, {
    normal: () =>
      svg`${at(724, GROUND, seat(mood), { flip: true })}${at(724, GROUND, person('type', STAFF[0]!), { flip: true })}`,
    hard: () =>
      svg`${at(724, GROUND, seat(mood), { flip: true })}${at(724, GROUND, person('type', { ...STAFF[0]!, hair: 'beanie', hairColor: C.red }), { flip: true })}`,
    chaos: () =>
      svg`${at(724, GROUND, seat('normal'), { flip: true })}${at(
        722,
        286,
        monkey({
          hands: [
            [-36, -10],
            [-32, -4],
          ],
          tie: C.red,
        }),
      )}`,
  })}
  ${only(mood, {
    normal: () => at(618, GROUND, prop.trestle(190)),
    hard: () => at(618, GROUND, oldDoor()),
    chaos: () => at(618, GROUND, prop.trestle(190)),
  })}
  ${at(560, 268, prop.screen())}${at(676, 268, prop.screen(), { flip: true })}
  ${only(mood, {
    normal: () => svg`${at(618, 268, prop.mug(C.red))}
      ${at(806, GROUND, person('sip', ADVISOR, { holds: prop.mug() }))}
      ${at(852, GROUND, plant(36))}`,
    hard: () => svg`${at(618, 268, prop.candle())}
      ${at(408, 208, umbrella())}${at(408, 118, prop.leak(22))}
      ${at(806, 118, prop.leak(168))}${at(806, 316, prop.bucket())}
      ${at(852, GROUND, plant(36, 'dry'))}`,
    chaos:
      () => svg`${at(806, GROUND, person('cheer', STAFF[0]!, { eyes: 'wide' }), { flip: true })}
      ${at(618, 118, hanging())}
      ${at(
        466,
        226,
        monkey({
          hands: [
            [-34, -6],
            [-30, 12],
          ],
          feet: [
            [-28, 20],
            [-30, 34],
          ],
        }),
      )}
      ${at(440, 210, prop.sparks())}
      ${at(856, GROUND, plant(36, 'bananas'))}`,
  })}`;

const seat = (mood: Difficulty) =>
  mood === 'hard' ? at(0, 0, prop.bucket(C.orange), { scale: 1.05 }) : prop.chair();

/** A table that was a door this morning. */
const oldDoor =
  () => svg`${[-62, 34].map((x) => svg`${box(x, -44, 32, 44, C.card)}${line(`M${x} -22h32M${x} -11h32M${x} -33h32`, C.bark, 2)}`)}
  ${box(-100, -52, 200, 10, C.teal)}${dot(-84, -47, 4, C.yellow)}`;

const umbrella = () => svg`${line('M-34-28V36', C.ink, 3.5)}
  ${shape('M-50-20C-46-60 46-60 50-20Q38-28 26-20Q12-28 0-20Q-12-28-26-20Q-38-28-50-20z', C.purple)}${line('M0-50V-56', C.ink, 3.5)}`;

const hanging = () =>
  moving(
    'swing',
    at(
      0,
      54,
      monkey({
        hands: [
          [-12, -52],
          [26, -14],
        ],
        feet: [
          [-15, 24],
          [15, 20],
        ],
        holds: banana(),
      }),
    ),
  );

const driveway = (mood: Difficulty) =>
  only(mood, {
    normal: () =>
      svg`${at(168, 340, prop.car(C.red))}${at(318, 338, person('push', STAFF[5]!), { flip: true })}`,
    hard: () => svg`${at(168, 326, prop.car('#a5605a', false))}
      ${[104, 232].map((x) => svg`${dot(x, 314, 15, C.slate)}${box(x - 18, 328, 36, 9, C.orange)}${box(x - 14, 319, 36, 9, C.orange)}`)}
      ${at(200, 262, prop.tape(34), { tilt: -20 })}${at(146, 276, prop.priceTag(1.4))}
      ${line('M206 246Q270 236 304 176', C.ink, 2)}${at(238, 238, sock(C.red))}${at(264, 222, sock(C.blue))}`,
    chaos: () => svg`${at(158, 336, prop.car(C.red), { tilt: 5 })}
      ${at(136, 274, svg`${tint('M-14-14H22V4H-14z', C.glass)}${monkeyHead()}${at(0, -8, racer())}`, { scale: 0.85 })}
      ${at(
        192,
        238,
        monkey({
          hands: [
            [-26, -22],
            [26, -24],
          ],
          feet: [
            [-18, 14],
            [18, 17],
          ],
        }),
      )}
      ${tint('M286 344C276 330 292 320 300 326C304 312 324 318 320 330C334 330 334 346 322 346z', C.white)}
      ${at(368, 340, person('run', STAFF[5]!, { eyes: 'wide' }), { flip: true })}`,
  });

const racer = () =>
  svg`${shape('M-12 6Q-12-10 0-10Q12-10 12 6z', C.yellow)}${line('M-12 6H16', C.ink, 3)}`;
const sock = (color: string) => shape('M-4 0H5V14L14 20Q12 28 2 24L-4 18z', color);

const garden = (mood: Difficulty) => svg`
  ${times(8, (i) => shape(`M${1016 + i * 24} 312V270l9-9l9 9V312z`, C.white))}${line('M1012 284H1200M1012 300H1200', C.ink, 2)}
  ${only(mood, {
    normal: () =>
      svg`${at(1126, 340, barbecue())}${at(1072, 340, person('point', STAFF[2]!, { holds: fork() }))}`,
    hard: () =>
      svg`${line('M876 316C920 350 1000 350 1022 262S1070 262 1112 252', C.yellow, 3.5)}${line('M1112 252V228', C.yellow, 3.5)}${box(1106, 214, 14, 16, C.white)}`,
    chaos: () => svg`${at(1132, 312, prop.fire(1.5))}${at(1132, 340, barbecue())}
      ${at(1056, 342, svg`${line('M-26 0L6-26M12 0L-20-52M-6-24H34V0', C.bark, 4)}${person('lounge', STAFF[2]!, { eyes: 'shut', holds: prop.mug(C.yellow) })}`)}`,
  })}`;

const barbecue = () =>
  svg`${line('M-12-26L-20 0M12-26L20 0', C.ink, 4)}${shape('M-28-42H28Q26-20 0-20Q-26-20-28-42z', C.slate)}${limb('M-14-47H0M8-47H18', C.orange, 3)}`;
const fork = () => line('M0 0L22 18', C.ink, 3);
