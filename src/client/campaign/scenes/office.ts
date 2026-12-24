import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, FOUNDER, STAFF, banana, monkey, person, plant } from './cast';
import type { Look } from './cast';
import { C, at, box, dot, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const SKY: Record<Difficulty, string> = { normal: '#bfe0e6', hard: '#c3ccd4', chaos: '#f5d9b8' };
const FLOOR = 226;
const STREET = 322;
const SMALL = { scale: 0.88 };
const SMALL_FLIPPED = { scale: 0.88, flip: true };

/** Act III: the first real floor, above a shop. */
export const office = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${SKY[mood]} />
  ${street()}
  ${roof(mood)}
  ${shape(rect(250, 84, 700, 238), '#c96f4e')}
  ${tint(rect(900, 85, 49, 236), C.ink, 0.1)}
  ${box(240, 76, 720, 14, C.cream)}
  ${shape(rect(264, 98, 672, 128), '#f3ead6')}
  ${tint(rect(264, 98, 672, 9), C.ink, 0.1)}
  ${tint(rect(265, 214, 670, 11), C.wood)}
  ${times(3, (i) => svg`${line(`M${350 + i * 150} 98v16`, C.ink, 2)}${shape(`M${336 + i * 150} 122q0-10 14-10t14 10z`, C.yellow)}`)}
  ${cupboard(mood)}
  ${desks(mood)}
  ${meeting(mood)}
  ${box(240, FLOOR, 720, 12, C.cream)}
  ${shop(mood)}
  ${pavement(mood)}`;

const street = () => svg`
  ${tint(rect(0, 128, 128, 200), '#93b4c4')}${tint(rect(128, 168, 122, 160), '#a5c3d0')}
  ${tint(rect(950, 148, 130, 180), '#a5c3d0')}${tint(rect(1080, 104, 120, 220), '#93b4c4')}
  ${times(12, (i) => tint(rect(18 + (i % 3) * 36, 146 + Math.floor(i / 3) * 38, 18, 22), '#c5dce5'))}
  ${times(6, (i) => tint(rect(148 + (i % 3) * 32, 188 + Math.floor(i / 3) * 38, 16, 20), '#d3e5ec'))}
  ${times(9, (i) => tint(rect(972 + (i % 3) * 34, 168 + Math.floor(i / 3) * 38, 16, 20), '#d3e5ec'))}
  ${times(12, (i) => tint(rect(1096 + (i % 3) * 36, 122 + Math.floor(i / 3) * 40, 18, 22), '#c5dce5'))}
  ${tint(rect(0, STREET - 8, 1200, 50), '#c3cdd5')}${line(`M0 ${STREET - 8}H1200M0 346H1200`)}
  ${tint(rect(0, 347, 1200, 14), '#8495a6')}
  ${at(66, 326, prop.tree(120))}`;

const roof = (mood: Difficulty) => svg`
  ${line('M880 76V28M866 36H894M870 46H890', C.ink, 3)}
  ${only(mood, {
    normal:
      () => svg`${line('M400 76V20', C.ink, 3.5)}${shape('M346 36Q400-6 454 36z', C.yellow)}${line('M400 14Q384 20 380 36M400 14Q416 20 420 36', C.ink, 2)}
      ${at(400, 76, prop.table(56, 18))}${at(386, 54, prop.mug(C.red), { scale: 0.8 })}${at(416, 54, prop.mug(), { scale: 0.8 })}
      ${[560, 620, 680, 740].map((x) => at(x, 76, flowers()))}`,
    hard: () => svg`${shape('M330 78L346 58H560L578 78z', C.blue)}${at(350, 68, prop.tape(30), { tilt: -52 })}${at(558, 68, prop.tape(30), { tilt: 50 })}${line('M430 60l-6 16M490 60l4 16', C.ink, 2)}
      ${line('M640 76V40M800 76V40M640 44Q720 62 800 44', C.ink, 2)}${[670, 704, 740].map((x, i) => shape(`M${x} 50h20l6 6l-6 3v14h-20v-14l-6-3z`, [C.yellow, C.white, C.red][i]))}`,
    chaos: () => svg`${at(
      430,
      58,
      monkey({
        hands: [
          [-18, -26],
          [30, -30],
        ],
        holds: paper(),
      }),
    )}${moving('drift', svg`${at(492, 24, paper(), { tilt: 30 })}${at(540, 48, paper(), { tilt: -20 })}`)}
      ${at(
        864,
        52,
        monkey({
          hands: [
            [14, -30],
            [16, -12],
          ],
          feet: [
            [15, 14],
            [15, 22],
          ],
        }),
        { scale: 0.85 },
      )}`,
  })}`;

const flowers = () =>
  svg`${line('M-14-9V-20M0-9V-24M14-9V-20', C.green, 3)}${dot(-14, -22, 5, C.red)}${dot(0, -26, 5, C.white)}${dot(14, -22, 5, C.red)}${box(-23, -11, 46, 11, C.wood)}`;
const paper = () => svg`${shape('M-8-14H8V6H-8z', C.white)}${line('M-4-9H4M-4-4H4', C.steel, 1.6)}`;

const worker = (x: number, look: Look, flip = false) => svg`
  ${at(x, FLOOR, prop.chair(), flip ? SMALL_FLIPPED : SMALL)}
  ${at(x, FLOOR, person('type', look), flip ? SMALL_FLIPPED : SMALL)}`;

const deskAt = (x: number) => svg`${at(x, FLOOR, prop.table(100, 42))}
  ${at(x - 24, FLOOR - 46, prop.screen(), SMALL)}${at(x + 24, FLOOR - 46, prop.screen(), SMALL_FLIPPED)}`;

const desks = (mood: Difficulty) =>
  only(mood, {
    normal: () => svg`${at(292, FLOOR, plant(50), SMALL)}
      ${worker(334, STAFF[0]!)}${worker(472, STAFF[1]!, true)}${deskAt(403)}
      ${worker(530, STAFF[2]!)}${worker(668, STAFF[3]!, true)}${deskAt(599)}`,
    hard: () => svg`${at(292, FLOOR, plant(50, 'dry'), SMALL)}
      ${at(366, FLOOR, person('type', { ...STAFF[3]!, hair: 'beanie', hairColor: C.green }), SMALL)}
      ${at(338, FLOOR, prop.bucket(C.orange))}${worker(346, STAFF[0]!)}
      ${at(500, FLOOR, person('type', STAFF[2]!), SMALL_FLIPPED)}${worker(480, STAFF[1]!, true)}
      ${at(420, FLOOR, prop.table(92, 42))}${at(420, FLOOR - 46, prop.screen(), SMALL)}${at(446, FLOOR - 46, prop.candle(), SMALL)}
      ${at(562, 98, prop.leak(96))}${at(562, FLOOR, prop.bucket())}
      ${at(636, 98, prop.leak(96))}${at(636, FLOOR, prop.bucket(C.red))}`,
    chaos: () => svg`${at(292, FLOOR, plant(50, 'bananas'), SMALL)}
      ${worker(334, STAFF[0]!)}${deskAt(403)}${at(
        404,
        164,
        monkey({
          hands: [
            [-22, -26],
            [22, -26],
          ],
          tie: C.red,
        }),
        { scale: 0.86 },
      )}
      ${at(582, FLOOR - 44, prop.fire(0.9))}${worker(664, STAFF[2]!, true)}${at(599, FLOOR, prop.table(100, 42))}${at(623, FLOOR - 46, prop.screen(), SMALL_FLIPPED)}
      ${at(
        500,
        122,
        moving(
          'swing',
          at(
            0,
            48,
            monkey({
              hands: [
                [-10, -50],
                [24, -12],
              ],
              feet: [
                [-14, 24],
                [15, 18],
              ],
              holds: banana(),
            }),
            { scale: 0.9 },
          ),
        ),
      )}`,
  });

const board = (
  mood: Difficulty,
) => svg`${box(-52, -36, 104, 62, C.white)}${line('M-20 27H20', C.steel, 4)}
  ${
    mood === 'chaos'
      ? svg`${line('M-36-20L-14-10M38-20L20-8', C.steel, 2.5)}${box(-46, -28, 14, 14, C.yellow)}${box(32, -28, 14, 14, C.green)}${at(-4, -10, banana(), { scale: 1.9 })}`
      : svg`${line('M-28-4H-8M8-4L24-18M8-4L24 12', C.steel, 2.5)}${box(-42, -11, 14, 14, C.yellow)}${box(-8, -11, 16, 14, C.blue)}${box(24, -26, 16, 14, C.green)}${box(24, 6, 16, 14, C.orange)}
        ${mood === 'hard' ? line('M-10-15L10 7M10-15L-10 7M22-28L42-10M42-28L22-10M22 4L42 22M42 4L22 22', C.red, 3) : null}`
  }`;

const meeting = (mood: Difficulty) => svg`${at(758, 152, board(mood))}
  ${only(mood, {
    normal: () =>
      svg`${at(694, FLOOR, person('point', FOUNDER), SMALL)}${at(822, FLOOR, person('sip', ADVISOR, { holds: prop.mug() }), SMALL_FLIPPED)}`,
    hard: () => at(694, FLOOR, person('point', FOUNDER), SMALL),
    chaos: () => svg`${at(692, FLOOR, person('sip', FOUNDER, { holds: prop.mug(C.red) }), SMALL)}
      ${box(782, FLOOR - 22, 36, 22, C.card)}${at(
        800,
        FLOOR - 36,
        monkey({
          hands: [
            [-26, -24],
            [16, 0],
          ],
          tie: C.red,
          hat: glasses(),
        }),
        { scale: 0.95 },
      )}`,
  })}`;

const glasses = () =>
  line('M-10 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0M0 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0', C.ink, 2);

/** The machine room, for now. */
const cupboard = (mood: Difficulty) =>
  only(mood, {
    normal: () =>
      svg`${box(842, 112, 88, 114, C.slate)}${at(864, 224, prop.rack(4, 34))}${at(906, 224, prop.rack(4, 34))}${line('M842 168H930', C.ink, 3)}${at(886, 166, prop.laptop())}`,
    hard: () => svg`${box(846, 104, 80, 122, C.white, 8)}${box(854, 112, 64, 106, C.glass, 4)}
      ${shape('M846 110L822 120V232L846 224z', C.shade)}
      ${line('M854 158H918M854 190H918')}${at(886, 157, prop.laptop(true))}
      ${box(860, 172, 34, 17, C.slate)}${line('M866 178H880M866 184H880', C.leaf, 2)}${shape('M900 189V174l3-5h4l3 5v15z', C.white)}
      ${shape('M860 217L888 200V217z', C.yellow)}${dot(880, 212, 2, C.orange)}${box(896, 200, 14, 17, C.red)}`,
    chaos:
      () => svg`${box(842, 112, 88, 114, C.slate)}${at(906, 224, prop.rack(4, 34))}${line('M842 168H930', C.ink, 3)}${at(886, 166, prop.laptop())}
      ${at(
        870,
        213,
        monkey({
          hands: [
            [-15, 4],
            [20, -20],
          ],
          holds: banana(),
        }),
        { scale: 0.88 },
      )}
      ${at(908, 184, prop.sparks(), { scale: 0.8 })}`,
  });

const awning = (color: string, x: number, width: number) => svg`
  ${times(width / 24, (i) => shape(`M${x + i * 24} 244h24v16q-12 12-24 0z`, i % 2 ? C.white : color))}`;

const SHOP_COLOR: Record<Difficulty, string> = { normal: C.green, hard: C.steel, chaos: C.yellow };

const shop = (mood: Difficulty) => svg`
  ${box(284, 252, 264, 62, mood === 'hard' ? '#d9d2c2' : C.cream)}${box(652, 252, 264, 62, mood === 'hard' ? '#d9d2c2' : C.cream)}
  ${box(574, 250, 52, 72, C.slate)}${box(582, 260, 36, 36, C.glass)}${dot(618, 304, 3, C.yellow)}
  ${only(mood, {
    normal:
      () => svg`${at(330, 304, person('point', STAFF[5]!, { holds: at(4, -2, pizza()), half: true }), { scale: 0.66 })}${box(292, 300, 74, 14, C.wood)}
      ${[420, 470, 520].map((x) => svg`${line(`M${x} 314V300`)}${at(x, 298, pizza())}`)}
      ${at(700, 314, prop.pizzaBoxes(3))}${at(756, 314, prop.pizzaBoxes(5))}${at(836, 314, shape('M-40 0V-26Q-40-46 0-46Q40-46 40-26V0z', C.red))}${shape('M818 314V300q0-12 18-12t18 12v14z', C.ink)}${at(836, 313, prop.fire(0.38))}`,
    hard: () => svg`${at(326, 313, prop.armchair(C.purple), { scale: 0.8 })}${at(400, 313, prop.chair(), { scale: 0.95 })}${at(462, 313, prop.rack(3, 40))}${at(516, 313, prop.chair(C.red), { scale: 0.95 })}
      ${at(330, 280, prop.priceTag(0.58))}${at(396, 276, prop.priceTag(0.58))}${at(466, 276, prop.priceTag(0.58))}${at(520, 276, prop.priceTag(0.58))}
      ${at(700, 313, homeArcade())}${at(752, 313, prop.screen())}${at(786, 313, prop.screen())}${at(848, 313, prop.homeTrainer(), { scale: 0.75 })}
      ${at(704, 280, prop.priceTag(0.58))}${at(782, 282, prop.priceTag(0.58))}${at(862, 276, prop.priceTag(0.58))}`,
    chaos: () => svg`${bananas(300)}${bananas(376)}${bananas(452)}${bananas(668)}${bananas(836)}
      ${at(
        782,
        302,
        monkey({
          hands: [
            [-22, -24],
            [24, -26],
          ],
          holds: banana(),
          hat: shape('M-10 4V-8H10V4z', C.white),
        }),
        { scale: 0.92 },
      )}`,
  })}
  ${awning(SHOP_COLOR[mood], 276, 288)}${awning(SHOP_COLOR[mood], 636, 288)}`;

const homeArcade = () => svg`${box(-18, -56, 36, 56, C.purple)}${box(-12, -40, 24, 18, '#101b30')}`;
const pizza = () =>
  svg`<ellipse rx="19" ry="6" fill=${C.yellow} /><g stroke="none">${dot(-8, 0, 2.4, C.red)}${dot(2, -2, 2.4, C.red)}${dot(9, 1, 2.4, C.red)}</g>`;
const bananas = (x: number) =>
  svg`${times(3, (i) => at(x + 14 + i * 19, 296 - (i % 2) * 6, banana()))}${box(x, 298, 66, 17, C.wood)}`;

const pavement = (mood: Difficulty) => svg`
  ${line('M1010 340V204Q1010 190 996 190H984', C.ink, 5)}${shape('M968 192h22l6 12h-34z', C.yellow)}
  ${only(mood, {
    normal:
      () => svg`${at(1092, 342, person('carry', STAFF[4]!, { holds: at(18, 4, prop.pizzaBoxes(5)) }), SMALL_FLIPPED)}
      ${at(180, 342, person('walk', STAFF[6]!), SMALL)}`,
    hard: () => svg`${at(1092, 342, person('carry', STAFF[4]!, { holds: at(12, 12, prop.chair(C.red)) }), SMALL_FLIPPED)}
      ${at(186, 342, person('carry', STAFF[6]!, { holds: at(-2, 12, prop.screen()) }), SMALL)}`,
    chaos: () => svg`${at(
      1010,
      236,
      monkey({
        hands: [
          [-12, -34],
          [26, -20],
        ],
        feet: [
          [-2, 26],
          [4, 32],
        ],
        holds: banana(),
      }),
    )}
      ${at(1120, 332, person('cheer', STAFF[4]!, { eyes: 'wide' }), { scale: 0.88, tilt: -38 })}${at(1138, 340, shape('M-12 0Q-4-10 0-10Q4-10 12 0Q4-4 2 2Q-2-4-12 0z', C.yellow))}`,
  })}`;
