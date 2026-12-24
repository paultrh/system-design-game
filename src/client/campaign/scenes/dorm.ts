import { nothing, svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { FOUNDER, STAFF, ADVISOR, banana, head, monkey, person, plant } from './cast';
import { C, at, box, dot, limb, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const WALL: Record<Difficulty, string> = { normal: '#6f8db8', hard: '#5f7288', chaos: '#7c83b0' };
const GLOW: Record<Difficulty, string> = { normal: '#8ba6cb', hard: '#74879b', chaos: '#959bc4' };
const FLOOR = 304;
const ROOMMATE = STAFF[0]!;

/** Act I: one room, two students, one laptop. */
export const dorm = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${WALL[mood]} />
  <circle class="sky" stroke="none" cx="600" cy="170" r="190" fill=${GLOW[mood]} />
  ${tint(rect(0, FLOOR, 1200, 60), '#a9774a')}
  ${line(`M0 318H1200M0 338H1200M180 ${FLOOR}V318M520 ${FLOOR}V318M960 ${FLOOR}V318M330 318V338M760 318V338M1080 318V338M110 338V360M610 338V360M900 338V360`, '#946538', 2)}
  ${box(-5, FLOOR - 10, 1210, 10, C.white, 0)}
  ${box(-5, -5, 1210, 16, C.white, 0)}
  ${tint('M430 326L770 326L820 356L390 356z', C.red)}${line('M430 326H770L820 356H390zM444 333H758L790 350H420z', C.ink, 2)}
  ${window(mood)}
  ${at(852, 78, poster())}
  ${bunk(mood)}
  ${desk(mood)}
  ${only(mood, { normal: () => at(806, 322, arcade()), hard: generator, chaos: unplugged })}
  ${fridge(mood)}
  ${at(1106, 322, corner(mood), { scale: 1.12 })}
  ${only(mood, {
    normal: () => fairyLights(),
    hard: () =>
      at(352, 14, svg`${prop.leak(272)}${at(0, 320, prop.bucket(C.red), { scale: 1.15 })}`),
    chaos: () => at(700, 0, lampMonkey()),
  })}`;

const window = (mood: Difficulty) => svg`
  ${box(392, 46, 136, 112, '#22355a')}
  ${dot(496, 78, 15, C.cream)}${tint('M488 68a15 15 0 0 1 8 25a15 15 0 0 0 0-29z', '#e3c777')}
  <g stroke="none" class="blink">${dot(420, 66, 1.8, C.white)}${dot(448, 84, 1.8, C.white)}${dot(464, 60, 1.8, C.white)}</g>
  ${tint('M394 156V122H414V108H434V130H446V116H470V136H484V112H506V126H526V156z', '#101b30')}
  <g stroke="none">${[
    [400, 128],
    [420, 114],
    [426, 122],
    [452, 122],
    [460, 130],
    [490, 118],
    [498, 126],
    [514, 132],
  ].map(([x, y]) => svg`<rect x=${x} y=${y} width="4" height="4" fill=${C.yellow} />`)}</g>
  ${
    mood === 'hard'
      ? svg`${shape(rect(460, 102, 68, 56), C.card)}${at(462, 104, prop.tape(30), { tilt: -45 })}${at(524, 106, prop.tape(26), { tilt: 45 })}${at(464, 156, prop.tape(26), { tilt: 40 })}`
      : nothing
  }
  ${line('M460 46V158M392 102H528')}
  ${box(384, 156, 152, 8, C.white)}`;

/** A place to dream of: the last act shows it. */
const poster = () => svg`
  ${shape(rect(-34, -34, 76, 104), '#22355a')}
  ${tint('M-33 69V52Q4 30 41 52V69z', C.leaf)}
  <g stroke="none">${dot(-20, -20, 1.6, C.white)}${dot(28, -8, 1.6, C.white)}${dot(-24, 26, 1.6, C.white)}</g>
  ${line('M-26 12a30 9 0 1 0 60 0a30 9 0 1 0-60 0', C.yellow, 4)}
  ${shape('M-4 20V-4Q4-16 12-4V20z', C.white)}${dot(4, 2, 3, C.glass)}`;

const bunk = (mood: Difficulty) => svg`
  ${box(74, 252, 216, 16, C.wood)}
  ${shape('M80 252V240Q80 234 88 234H284V252z', C.white)}
  ${shape('M150 252V236Q210 222 284 234V252z', C.orange)}
  ${at(112, 236, shape('M-22 0Q-24-12-10-11H12Q24-12 22 0z', C.glass))}
  ${only(mood, {
    hard: () => svg`${at(108, 226, monkeyPiggy())}`,
    chaos: () =>
      at(
        182,
        220,
        monkey({
          hands: [
            [-20, -30],
            [20, -34],
          ],
          holds: pillow(),
        }),
      ),
  })}
  ${box(74, 150, 216, 14, C.wood)}
  ${shape('M80 150V138Q80 132 88 132H284V150z', C.white)}
  ${at(112, 134, shape('M-24 0Q-26-13-10-12H14Q26-13 24 0z', C.glass))}
  ${
    mood === 'hard'
      ? shape('M176 150V138Q230 124 284 134V150z', C.teal)
      : svg`${at(120, 118, head(ROOMMATE, 'shut'), { tilt: -72 })}
        ${shape('M134 150V122Q150 108 190 116Q240 112 284 132V150z', C.teal)}
        ${line('M160 118Q168 132 162 148M206 116Q214 132 208 148', C.ink, 2)}
        ${moving('drift', line('M146 92h9l-9 10h9M164 70h12l-12 13h12', C.white, 3))}`
  }
  ${limb('M74 96V318', C.bark, 7)}${limb('M290 96V318', C.bark, 7)}
  ${limb('M254 166V318M226 166V318', C.bark, 3)}${times(6, (i) => line(`M227 ${188 + i * 24}H253`, C.ink, 4))}
  ${box(68, 128, 12, 6, C.bark)}`;

const pillow = () =>
  at(4, -12, shape('M-18-10Q0-4 18-10Q14 0 18 12Q0 7-18 12Q-14 0-18-10z', C.white));
const monkeyPiggy = () => svg`${limb('M-9 6V10M9 6V10', '#e9a3ac', 4)}
  ${shape('M-20-2C-20-18 16-20 18-4C20 10-20 14-20-2z', '#e9a3ac')}${shape('M12-14L18-20L20-8z', '#e9a3ac')}${dot(12, -5, 1.6)}
  ${line('M-6-16l5 6l-4 5l6 7', C.ink, 2)}${at(-8, -13, prop.tape(20), { tilt: 20, scale: 0.8 })}`;

const desk = (mood: Difficulty) => svg`
  ${at(628, 306, person(mood === 'chaos' ? 'sip' : 'carry', FOUNDER, { holds: mood === 'chaos' ? prop.mug(C.red) : nothing }), { scale: 1.36 })}
  ${mood === 'hard' ? blanket() : nothing}
  ${box(496, 232, 256, 12, C.wood)}
  ${box(506, 244, 236, 78, C.bark)}${[516, 666].map((x) => svg`${box(x, 251, 66, 28, C.wood)}${box(x, 285, 66, 28, C.wood)}${dot(x + 33, 265, 3.5, C.yellow)}${dot(x + 33, 299, 3.5, C.yellow)}`)}
  ${at(700, 232, prop.laptop(mood === 'hard'), { scale: 1.25 })}
  ${only(mood, {
    normal: () => svg`${at(536, 232, lamp())}${at(584, 232, plant(14), { scale: 1.1 })}`,
    hard: () =>
      svg`${at(516, 232, prop.candle(), { scale: 1.2 })}${at(546, 232, prop.candle())}${at(586, 232, plant(16, 'dry'), { scale: 0.95 })}`,
    chaos: () =>
      svg`${at(536, 232, lamp())}${at(584, 232, plant(18, 'bananas'), { scale: 1.1 })}${at(454, 322, binOnFire())}`,
  })}`;

const lamp = () => svg`${tint('M0-36L36-3H-4z', C.cream, 0.6)}
  ${line('M-10 0H10', C.ink, 5)}${line('M-4 0L-12-24L2-42', C.ink, 4)}${shape('M-6-46L10-54L24-34L4-32z', C.red)}`;

const blanket = () =>
  at(
    628,
    306,
    svg`${shape('M-26 0V-70Q-22-96 0-92Q22-96 28-68V0z', C.red)}${line('M-24-60H26M-25-36H27M-8-88V0M12-90V0', C.cream, 2.5)}${line('M2-90L-4-60', C.ink, 2)}`,
    { scale: 1.2 },
  );

const binOnFire = () =>
  svg`${at(0, -34, prop.fire(1.1))}${shape('M-18-38H18L14 0H-14z', C.steel)}${line('M-8-32L-6-6M0-32V-6M8-32L6-6', C.ink, 2)}`;

const arcade = () => svg`
  ${shape('M-34 0V-150Q-34-160-24-160H26Q36-160 36-150V0z', C.purple)}
  ${box(-27, -153, 56, 18, C.yellow)}${dot(-14, -144, 3)}${line('M-6-144H18', C.ink, 3)}
  ${box(-25, -128, 52, 42, '#101b30')}
  ${line('M-24-100H-6V-114H12V-96H26', C.steel, 4)}
  <g stroke="none">${dot(-14, -100, 3.5, C.red)}${dot(4, -114, 3.5, C.orange)}${box(-3, -106, 8, 8, C.leaf)}</g>
  ${shape('M-36-74L-28-84H30L38-74V-64H-36z', C.shade)}${line('M-14-76V-86', C.ink, 3)}${dot(-14, -88, 4, C.red)}${dot(8, -74, 3, C.yellow)}${dot(20, -74, 3, C.green)}
  ${box(-20, -46, 42, 30, C.slate)}${line('M-6-38V-28M8-38V-28', C.yellow, 3)}`;

/** Power from the roommate. */
const generator = () => svg`
  ${line('M728 228C760 240 730 330 790 324', C.yellow, 3.5)}
  ${at(
    796,
    324,
    svg`${prop.homeTrainer()}${person('pedal', { ...ROOMMATE, hair: 'beanie', hairColor: C.red })}
    ${line('M8-118l-6-8M26-124v-9', '#8fc4dc', 3)}`,
    { scale: 1.25 },
  )}`;

const unplugged = () => svg`
  ${box(850, 262, 22, 18, C.white)}${dot(857, 271, 1.6)}${dot(865, 271, 1.6)}
  ${line('M728 228C756 246 730 320 768 316S790 282 812 272', C.ink, 3.5)}
  ${at(
    784,
    300,
    monkey({
      hands: [
        [-20, -4],
        [30, -30],
      ],
      holds: plug(),
    }),
    { scale: 1.25 },
  )}
  ${at(852, 256, prop.sparks(), { scale: 0.9 })}`;

const plug = () => svg`${line('M8-3h7M8 3h7', C.ink, 2.5)}${box(-3, -6, 12, 12, C.white)}`;

const fridge = (mood: Difficulty) => svg`
  ${box(916, 216, 84, 106, C.white, 8)}${line('M916 250H1000M986 228V240M986 260V282', C.ink, 3)}
  ${at(944, 234, prop.logo(0.8, C.orange))}
  ${only(mood, {
    normal: () => at(958, 216, svg`${prop.pizzaBoxes(8)}${at(2, -64, prop.mug(C.red))}`),
    hard: () => svg`${at(940, 216, noodles())}${at(972, 216, noodles())}${at(956, 197, noodles())}`,
    chaos: () =>
      svg`${at(976, 216, prop.pizzaBoxes(2))}${at(
        940,
        202,
        monkey({
          hands: [
            [-16, 6],
            [16, -18],
          ],
          holds: slice(),
        }),
        { scale: 1.05 },
      )}`,
  })}`;

const noodles = () =>
  svg`${shape('M-13-18H13L9 0H-9z', C.white)}${tint('M-11-12H11L10-6H-10z', C.red)}${line('M-15-18H15', C.ink, 3)}`;
const slice = () =>
  svg`${shape('M-8-16Q2-22 12-14L-2 10z', C.yellow)}${dot(0, -9, 2.5, C.red)}${dot(1, -1, 2, C.red)}`;

const corner = (mood: Difficulty) => svg`${prop.armchair(mood === 'hard' ? C.steel : C.teal)}
  ${only(mood, {
    normal: () => at(-2, 0, person('lounge', ADVISOR, { holds: prop.mug() })),
    hard: () =>
      svg`${line('M-94-92L-24-64M-94-66L-25-54M-94-40L-28-44M-78-86Q-72-66-78-41M-60-79Q-54-60-60-42M-42-72Q-38-58-42-43', C.white, 1.8)}${line('M-68-58V-20', C.white, 1.5)}${dot(-68, -20, 4)}${at(24, -40, prop.priceTag(0.9))}`,
    chaos: () =>
      at(0, -30, monkey({ holds: prop.mug(), hat: glasses(), tie: C.purple }), { scale: 1.1 }),
  })}`;

const glasses = () =>
  line('M-10 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0M0 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0', C.ink, 2);

const fairyLights = () => svg`${line('M300 40Q380 10 460 30T620 26T780 26T960 20', C.ink, 2)}
  <g>${[
    [340, 31],
    [420, 28],
    [500, 33],
    [590, 30],
    [670, 22],
    [760, 28],
    [850, 26],
    [920, 24],
  ].map(([x, y], i) => dot(x!, y! + 5, 5, [C.yellow, C.red, C.leaf][i % 3]))}</g>`;

const lampMonkey = () =>
  moving(
    'swing',
    svg`${line('M0-4V70', C.ink, 3.5)}${shape('M-26 82Q-24 60 0 60Q24 60 26 82z', C.yellow)}
  ${at(
    4,
    130,
    monkey({
      hands: [
        [-10, -48],
        [26, -16],
      ],
      feet: [
        [-14, 26],
        [16, 20],
      ],
      holds: banana(),
    }),
    { scale: 1.1 },
  )}`,
  );
