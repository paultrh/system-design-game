import { nothing, svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, FOUNDER, STAFF, banana, monkey, person, plant } from './cast';
import { C, at, box, dot, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const SKY: Record<Difficulty, string> = { normal: '#cdeaf0', hard: '#cbd2d8', chaos: '#f4d3ac' };
/** The floors, from the top. */
const TERRACE = 96;
const BOARD = 164;
const OPEN_SPACE = 238;
const S = { scale: 0.56 };
const F = { scale: 0.56, flip: true };

/** Act IV: glass, a terrace, and a machine room to show to visitors. */
export const headquarters = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${SKY[mood]} />
  ${tint('M0 260Q200 170 420 240T820 220T1200 250V330H0z', '#a9d5c0')}
  ${moving('drift', at(120, 80, prop.cloud()))}${moving('drift', at(1080, 60, prop.cloud()))}
  ${tint(rect(0, 312, 1200, 50), '#7fbf9f')}${tint('M520 320H700L780 360H440z', '#d6dee4')}${line('M0 312H1200')}
  ${at(60, 326, prop.tree(130))}${at(1150, 326, prop.tree(120))}
  ${terrace(mood)}
  ${building(mood)}
  ${boardFloor(mood)}
  ${openSpace(mood)}
  ${lobby(mood)}
  ${machineRoom(mood)}
  ${glass(mood)}
  ${lawn(mood)}`;

const INSIDE = '#f3f7f4';

const building = (mood: Difficulty) => svg`
  ${box(250, TERRACE, 556, 10, C.white)}
  ${shape(rect(262, 106, 532, 58), mood === 'hard' ? '#d5dadb' : INSIDE)}
  ${box(250, BOARD, 696, 10, C.white)}
  ${shape(rect(342, 174, 592, 64), INSIDE)}
  ${box(290, OPEN_SPACE, 656, 10, C.white)}
  ${shape(rect(302, 248, 588, 70), INSIDE)}
  ${tint(rect(452, 236, 96, 14), INSIDE)}${line('M452 238V248M548 238V248')}
  ${tint(`${rect(262, 158, 532, 6)}${rect(342, 232, 110, 6)}${rect(548, 232, 386, 6)}${rect(302, 311, 588, 7)}`, C.wood)}
  ${line('M548 106V164M342 164V238', C.steel, 3)}`;

/** Reflections, in front of everybody. */
const glass = (mood: Difficulty) => svg`
  ${tint('M300 106H330L300 164H270zM700 106H716L686 164H670zM860 174H890L858 238H828zM620 174H632L600 238H588zM340 248H366L332 318H306z', C.white, 0.35)}
  ${line('M438 107V163M680 107V163M640 175V237M740 175V237M840 175V237', C.steel, 1.6)}
  ${only(mood, {
    hard: () =>
      svg`${at(742, 134, prop.tape(74), { tilt: -34 })}${at(890, 206, prop.tape(80), { tilt: 38 })}${at(330, 284, prop.tape(66), { tilt: -50 })}`,
    chaos: () => vines(),
  })}`;

const vines = () =>
  svg`${[
    [268, 70],
    [540, 38],
    [584, 46],
    [800, 84],
    [700, 30],
  ].map(
    ([x, length], i) => svg`
  ${line(`M${x} 106q${i % 2 ? 8 : -8} ${length! / 2} 0 ${length}`, C.green, 4)}
  ${times(Math.floor(length! / 13), (n) => shape(`M${x} ${116 + n * 13}q${n % 2 ? 14 : -14}-8 ${n % 2 ? 16 : -16} 6q${n % 2 ? -10 : 10} 6 ${n % 2 ? -16 : 16}-6z`, n % 2 ? C.leaf : C.green))}`,
  )}`;

const parasol = (color: string) =>
  svg`${line('M0 0V-50', C.ink, 3)}${shape('M-34-44Q0-74 34-44z', color)}`;
const lounger = () => line('M-20-2L-34-26M-20-6H22M-16-6V0M18-6V0', C.bark, 4);

const terrace = (mood: Difficulty) =>
  only(mood, {
    normal: () => svg`${at(290, TERRACE, prop.tree(56))}${at(772, TERRACE, prop.tree(52, C.leaf))}
      ${at(388, TERRACE, parasol(C.yellow))}${at(620, TERRACE, parasol(C.red))}
      ${at(372, TERRACE, lounger())}${at(368, TERRACE - 2, person('lounge', STAFF[1]!, { eyes: 'shut' }), S)}
      ${at(446, TERRACE, person('stand', STAFF[3]!), S)}${at(482, TERRACE, person('sip', STAFF[4]!, { holds: prop.mug(C.red) }), F)}
      ${at(590, TERRACE, person('type', STAFF[0]!), S)}${at(652, TERRACE, person('type', STAFF[6]!), F)}${at(621, TERRACE, prop.table(38, 24), { scale: 0.9 })}
      ${at(716, TERRACE, person('cheer', STAFF[5]!, { eyes: 'shut' }), S)}`,
    hard: () => svg`${shape(`M300 ${TERRACE}L340 48L380 ${TERRACE}z`, C.orange)}${shape(`M330 ${TERRACE}L340 62L350 ${TERRACE}z`, C.ink)}
      ${shape(`M392 ${TERRACE}L428 56L464 ${TERRACE}z`, C.green)}${shape(`M420 ${TERRACE}L428 68L436 ${TERRACE}z`, C.ink)}
      ${at(498, TERRACE, svg`${prop.fire(0.55)}${line('M-12-1L12-6M-12-6L12-1', C.bark, 5)}`)}${at(540, TERRACE, person('type', STAFF[2]!), F)}
      ${line(`M590 ${TERRACE}V56M760 ${TERRACE}V56M590 60Q676 78 760 60`, C.ink, 2)}
      ${[610, 646, 682, 718].map((x, i) => shape(`M${x} 68h16l5 5l-5 3v12h-16v-12l-5-3z`, [C.yellow, C.white, C.red, C.teal][i]))}`,
    chaos:
      () => svg`${at(292, TERRACE, plant(40, 'bananas'), { scale: 0.8 })}${at(388, TERRACE, prop.fire(1.15))}
      ${at(470, TERRACE, lounger())}${at(466, TERRACE - 2, person('lounge', STAFF[1]!, { eyes: 'shut', holds: prop.mug(C.yellow) }), S)}
      ${at(620, TERRACE, parasol(C.red))}${at(
        620,
        34,
        monkey({
          hands: [
            [-20, -26],
            [22, -20],
          ],
          holds: banana(),
        }),
        { scale: 0.62 },
      )}
      ${at(
        560,
        86,
        monkey({
          hands: [
            [-22, -22],
            [22, -24],
          ],
        }),
        { scale: 0.62 },
      )}${at(
        680,
        86,
        monkey({
          hands: [
            [-22, -24],
            [22, -18],
          ],
        }),
        { scale: 0.62 },
      )}
      ${at(764, TERRACE, person('run', STAFF[5]!, { eyes: 'wide' }), F)}`,
  });

const boardTable = () =>
  svg`${box(-78, -30, 156, 7, C.bark)}${line('M-50-23L-56 0M50-23L56 0', C.ink, 4)}`;
const chart = () =>
  svg`${box(-22, -18, 44, 30, C.white)}${line('M-15 6L-4-3L3 1L15-11', C.green, 3)}`;

const boardFloor = (mood: Difficulty) => svg`
  ${only(mood, {
    normal: () => svg`${at(288, 134, chart())}${at(318, BOARD, person('point', FOUNDER), F)}
      ${[388, 428, 468].map((x, i) => at(x, 143, person('stand', [STAFF[2]!, ADVISOR, STAFF[6]!][i]!, { half: true }), i === 2 ? F : S))}
      ${at(428, BOARD, boardTable())}${at(428, 134, prop.mug(), S)}
      ${at(526, BOARD, plant(24), S)}
      ${at(580, BOARD, person('point', STAFF[5]!), S)}${at(716, BOARD, person('point', STAFF[1]!), F)}
      ${box(604, 140, 88, 6, C.teal)}${line('M614 146V163M682 146V163M648 140V132', C.ink, 3)}${dot(630, 124, 3, C.white)}
      ${at(764, BOARD, prop.armchair(C.orange), S)}`,
    hard: () => svg`${[
      [404, 122, -3],
      [402, 138, 2],
      [406, 153, -1],
    ].map(([x, y, tilt]) =>
      at(x!, y!, svg`${box(-142, -6, 284, 13, C.wood)}${dot(-132, 0, 1.6)}${dot(132, 0, 1.6)}`, {
        tilt: tilt!,
      }),
    )}
      ${times(3, (i) => svg`${at(600 + i * 66, BOARD, prop.table(44, 26), { scale: 0.9 })}${at(608 + i * 66, 137, prop.screen(), F)}${at(588 + i * 66, 137, hen())}`)}
      ${at(576, 118, prop.priceTag(0.7))}`,
    chaos: () => svg`${at(288, 134, svg`${box(-22, -18, 44, 30, C.white)}${at(-3, -4, banana())}`)}
      ${at(
        322,
        154,
        monkey({
          hands: [
            [-26, -20],
            [18, 0],
          ],
          tie: C.red,
        }),
        { scale: 0.66 },
      )}
      ${at(388, 142, monkey({ tie: C.blue }), { scale: 0.66 })}${at(
        470,
        142,
        monkey({
          tie: C.purple,
          hands: [
            [-20, -30],
            [20, -30],
          ],
        }),
        { scale: 0.66 },
      )}
      ${at(428, 144, person('sip', FOUNDER, { half: true, holds: prop.mug(C.red) }), S)}
      ${at(428, BOARD, boardTable())}${at(404, 132, banana(), S)}${at(452, 132, banana(), S)}
      ${at(
        600,
        154,
        monkey({
          hands: [
            [-16, 4],
            [26, -18],
          ],
        }),
        { scale: 0.66 },
      )}${at(
        696,
        154,
        monkey({
          hands: [
            [-26, -18],
            [16, 4],
          ],
        }),
        { scale: 0.66 },
      )}
      ${box(604, 140, 88, 6, C.teal)}${line('M614 146V163M682 146V163M648 140V132', C.ink, 3)}${at(648, 122, banana(), { scale: 0.6, tilt: 40 })}
      ${at(764, BOARD, prop.armchair(C.orange), S)}`,
  })}`;

const hen =
  () => svg`${line('M-3-2V4M4-2V4', C.orange, 2.5)}${shape('M-14-20Q-12-2 2-2Q12-2 12-14Q12-27 6-27Q0-27 0-18Q-6-14-14-20z', C.white)}
  ${shape('M2-26q-1-6 3-4q3-4 5 1l1 4z', C.red)}${shape('M12-23l6 2l-6 3z', C.yellow)}${dot(8, -22, 1.4)}`;

const pair = (x: number, left: number, right: number) => svg`
  ${at(x - 27, OPEN_SPACE, person('type', STAFF[left]!), S)}${at(x + 27, OPEN_SPACE, person('type', STAFF[right]!), F)}
  ${at(x, OPEN_SPACE, prop.table(56, 42), S)}${at(x - 5, OPEN_SPACE - 26, prop.screen(), S)}`;

const openSpace = (mood: Difficulty) =>
  only(mood, {
    normal: () => svg`${pair(396, 4, 3)}${pair(604, 0, 1)}${pair(700, 2, 6)}${pair(796, 3, 4)}
      ${at(872, OPEN_SPACE, person('walk', STAFF[5]!), S)}${at(912, OPEN_SPACE, plant(34), { scale: 0.7 })}`,
    hard: () => svg`${pair(396, 4, 3)}${pair(604, 0, 1)}${at(578, 208, svg`${line('M0 0V-22', C.ink, 3)}${shape('M-34-16Q0-48 34-16z', C.purple)}`)}
      ${at(676, 174, prop.leak(44), { scale: 0.9 })}${at(676, OPEN_SPACE, prop.bucket(C.red), { scale: 0.75 })}
      ${at(716, OPEN_SPACE, prop.candle(), { scale: 0.7 })}${at(748, OPEN_SPACE, person('lounge', STAFF[6]!, { eyes: 'shut' }), S)}
      ${at(806, 174, prop.leak(44), { scale: 0.9 })}${at(806, OPEN_SPACE, prop.bucket(), { scale: 0.75 })}${at(840, OPEN_SPACE, prop.candle(), { scale: 0.7 })}`,
    chaos: () => svg`${pair(396, 4, 3)}${at(
      396,
      200,
      monkey({
        hands: [
          [-20, -24],
          [20, -24],
        ],
      }),
      { scale: 0.6 },
    )}
      ${pair(604, 0, 1)}${at(716, OPEN_SPACE, prop.table(56, 42), S)}${at(
        716,
        205,
        monkey({
          hands: [
            [-22, -20],
            [26, -26],
          ],
          holds: banana(),
        }),
        { scale: 0.62 },
      )}
      ${at(770, OPEN_SPACE, person('cheer', STAFF[2]!, { eyes: 'wide' }), S)}
      ${at(
        880,
        226,
        monkey({
          hands: [
            [-16, 4],
            [40, -24],
          ],
          feet: [
            [-14, 18],
            [10, 18],
          ],
        }),
        { scale: 0.7 },
      )}`,
  });

const PLANT: Record<Difficulty, 'well' | 'dry' | 'bananas'> = {
  normal: 'well',
  hard: 'dry',
  chaos: 'bananas',
};

const lobby = (mood: Difficulty) => svg`
  ${at(500, 318, plant(118, PLANT[mood]), { scale: 0.92 })}
  ${line('M452 238V222H470M548 238V222H530', C.steel, 2.5)}
  ${at(414, 268, svg`${box(-20, -14, 40, 28, C.ink, 4)}${prop.logo(0.95)}`)}
  ${mood === 'chaos' ? at(364, 292, monkey({ hat: at(0, 2, shape('M-10 4V-6H10V4z', C.blue)) }), { scale: 0.62 }) : at(364, 296, person('stand', STAFF[4]!, { half: true }), S)}
  ${box(326, 294, 76, 24, C.wood)}${line('M326 302H402', C.ink, 2)}
  ${mood === 'normal' ? svg`${at(566, 318, person('walk', STAFF[3]!), S)}` : nothing}`;

/** The first laptop, behind a rope: everything still runs on it. */
const relic = (
  worn: boolean,
) => svg`${shape('M-20 0L-15-22H15L20 0z', C.white)}${at(0, -22, prop.laptop(worn), { scale: 0.62 })}
  ${line('M-30 0V-16M30 0V-16', C.yellow, 3.5)}${line('M-30-14Q0 0 30-14', C.red, 3)}`;

const machineRoom = (mood: Difficulty) => svg`
  ${shape(rect(612, 248, 278, 70), '#22355a')}${tint(rect(613, 306, 276, 11), C.slate)}
  ${at(652, 317, relic(mood === 'hard'))}
  ${only(mood, {
    normal: () => times(6, (i) => at(708 + i * 32, 316, prop.rack(4, 28))),
    hard: () => svg`${times(2, (i) => at(708 + i * 32, 316, prop.rack(4, 28)))}
      ${times(3, (i) => at(766 + i * 40, 316, svg`${prop.homeTrainer()}${person('pedal', STAFF[[2, 5, 1][i]!]!)}`, { scale: 0.52 }))}
      ${line('M740 300H770', C.yellow, 3)}`,
    chaos:
      () => svg`${at(708, 316, prop.rack(4, 28))}${at(780, 312, prop.rack(4, 28), { tilt: 16 })}${at(832, 316, prop.rack(4, 28))}
      ${at(
        742,
        306,
        monkey({
          hands: [
            [-22, -22],
            [22, -12],
          ],
        }),
        { scale: 0.66 },
      )}${at(
        866,
        306,
        monkey({
          hands: [
            [-26, -10],
            [18, 4],
          ],
          holds: banana(),
        }),
        { scale: 0.66 },
      )}
      ${at(730, 270, prop.sparks(), { scale: 0.7 })}${at(846, 276, prop.sparks(), { scale: 0.6 })}`,
  })}`;

const sheep = () => svg`${line('M-10-8V0M10-8V0', C.ink, 4)}
  ${shape('M-18-8Q-28-14-20-22Q-20-32-8-30Q0-38 8-30Q20-32 20-22Q26-12 16-8Q8-2 0-7Q-10-2-18-8z', C.white)}${shape('M16-28Q30-30 30-20Q28-12 20-14z', C.ink)}${dot(24, -22, 1.4, C.white)}`;

const totem = (art: unknown) => svg`${box(-26, -74, 52, 74, C.ink, 5)}${at(0, -44, art)}`;

const lawn = (mood: Difficulty) => svg`
  ${at(1064, 336, totem(mood === 'chaos' ? at(-6, 0, banana(), { scale: 1.6 }) : prop.logo(1.7)))}
  ${only(mood, {
    normal:
      () => svg`${at(168, 342, fountain())}${at(246, 340, person('walk', STAFF[6]!), S)}${at(1120, 344, person('sip', STAFF[2]!, { holds: prop.mug() }), F)}
      ${at(946, 344, person('walk', STAFF[1]!), F)}`,
    hard: () => svg`${at(1046, 268, prop.priceTag(2.1))}
      ${at(120, 340, sheep())}${at(210, 350, sheep(), { flip: true })}${at(560, 352, sheep())}${at(850, 350, sheep(), { flip: true })}
      ${line('M806 92H988M956 92L926 110', C.bark, 6)}${dot(982, 98, 7, C.shade)}${line('M976 98V206M988 98V284', C.ink, 2)}
      ${at(974, 206, svg`${line('M-20 34Q0-10 20 34', C.ink, 2)}${at(0, 42, person('cheer', STAFF[3]!, { half: true }), S)}${shape('M-22 30H22L17 58H-17z', C.blue)}`)}
      ${at(980, 342, person('cheer', STAFF[5]!), { scale: 0.62 })}`,
    chaos: () => svg`${at(168, 342, fountain())}${at(
      168,
      304,
      monkey({
        hands: [
          [-22, -24],
          [22, -24],
        ],
      }),
      { scale: 0.7 },
    )}
      ${at(984, 232, prop.rack(4, 32), { tilt: 24 })}${line('M940 178Q966 172 984 180M944 192Q960 188 970 194', C.white, 3)}
      ${at(946, 344, person('run', STAFF[1]!, { eyes: 'wide' }), F)}
      ${at(
        252,
        338,
        monkey({
          hands: [
            [-20, -20],
            [20, -4],
          ],
        }),
        { scale: 0.7 },
      )}${at(
        1110,
        338,
        monkey({
          hands: [
            [-20, -26],
            [24, -16],
          ],
          holds: banana(),
        }),
        { scale: 0.8 },
      )}`,
  })}`;

const fountain =
  () => svg`${line('M0-20V-46', '#8fc4dc', 6)}${line('M0-44Q-24-56-28-20M0-44Q24-56 28-20', '#8fc4dc', 4)}
  ${shape('M-50-20H50L42 0H-42z', C.shade)}${shape('M-50-20a50 7 0 1 0 100 0a50 7 0 1 0-100 0', C.glass)}${line('M0-20V-42M0-42Q-18-50-24-22M0-42Q18-50 24-22', C.white, 3)}`;
