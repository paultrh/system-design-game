import { nothing, svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, FOUNDER, STAFF, banana, monkey, monkeyHead, passer, person, plant } from './cast';
import { C, at, box, dot, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const SKY: Record<Difficulty, string> = { normal: '#fbe9c0', hard: '#cdd1d4', chaos: '#f0b48c' };
const PANE = '#86b8dc';
const GROUND = 322;
const RAIL = 208;
const CROWD = [C.teal, C.red, C.blue, C.white, C.green, C.orange, C.purple];

/** Act VI: its logo is on everything, even on the sun. */
export const megacorp = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${SKY[mood]} />
  ${sun(mood)}
  ${skyline()}
  ${airship(mood)}
  ${tint(rect(0, GROUND - 6, 1200, 50), '#d3dbe1')}${line(`M0 ${GROUND - 6}H1200`)}
  ${dome(mood)}
  ${dataCentre(mood)}
  ${heliport(mood)}
  ${tower(mood)}
  ${boardroom(mood)}
  ${monorail(mood)}
  ${monument(mood)}
  ${crowd(mood)}`;

/** Whoever runs the place puts their mark on it. */
const emblem = (mood: Difficulty, size = 1) =>
  mood === 'chaos' ? at(-3 * size, -1 * size, banana(), { scale: size }) : prop.logo(size);

const sun = (mood: Difficulty) => svg`${dot(262, 74, 36, C.yellow)}
  ${mood === 'chaos' ? at(262, 74, svg`<g stroke="none">${dot(-10, -4, 4)}${dot(10, -4, 4)}</g>${line('M-14 8Q0 22 14 8', C.ink, 3.5)}`) : at(262, 74, prop.logo(2, C.ink))}
  ${mood === 'hard' ? at(278, 90, prop.priceTag(1.3)) : nothing}`;

const skyline = () =>
  svg`${[
    [0, 190, 60],
    [56, 220, 70],
    [330, 170, 50],
    [700, 176, 60],
    [770, 140, 56],
    [830, 186, 70],
    [1080, 150, 60],
    [1144, 190, 60],
  ].map(
    ([x, y, w]) =>
      svg`${tint(rect(x!, y!, w!, 320 - y!), C.steel, 0.35)}${at(x! + w! / 2, y! + 24, prop.logo(0.9, C.white))}`,
  )}`;

const airship = (mood: Difficulty) =>
  only(mood, {
    normal: () =>
      moving(
        'drift',
        at(
          940,
          74,
          svg`${shape('M-70 8L-96-16H-76L-60-4zM-70 0L-96 24H-76L-60 12z', C.red)}
      ${shape('M-84 2C-60-40 60-44 84 0C60 40-60 40-84 2z', C.white)}${box(-22, 30, 44, 12, C.slate, 5)}${at(0, -1, prop.logo(2, C.ink))}`,
        ),
      ),
    hard: () =>
      moving(
        'drift',
        at(
          940,
          84,
          svg`${shape('M-84 2C-70-30-34-22-20-34C6-48 60-40 84 0C70 24 54 12 34 30C10 40-60 40-84 2z', C.white)}
      ${at(-34, -14, prop.tape(34), { tilt: 24 })}${at(-34, -14, prop.tape(34), { tilt: -56 })}${at(50, 6, prop.tape(30), { tilt: -20 })}
      ${line('M-26 32L-16 56M26 30L16 56', C.ink, 2)}${at(0, 72, svg`${at(0, -12, person('cheer', STAFF[2]!, { half: true, eyes: 'wide' }), { scale: 0.44 })}${shape('M-20-18H20L15 6H-15z', C.wood)}`)}`,
        ),
      ),
    chaos: () =>
      moving(
        'drift',
        at(
          950,
          66,
          svg`${at(0, 0, shape('M-88-26C-70 20 30 40 92-14C98-20 104-10 98-2C50 66-70 60-100-18z', C.yellow))}${line('M-94-22L-100-34', C.ink, 6)}
      ${box(-24, 44, 48, 13, C.slate, 5)}${at(
        -34,
        -2,
        monkey({
          hands: [
            [-20, -26],
            [20, -26],
          ],
        }),
        { scale: 0.62 },
      )}${at(
        12,
        6,
        monkey({
          hands: [
            [-20, 2],
            [26, -18],
          ],
        }),
        { scale: 0.62 },
      )}`,
        ),
      ),
  });

/** The plant has a building of its own by now. */
const dome = (mood: Difficulty) => svg`
  ${shape('M44 316A100 98 0 0 1 244 316z', C.glass)}
  ${at(144, 316, plant(62, mood === 'hard' ? 'dry' : mood === 'chaos' ? 'bananas' : 'well'), { scale: 0.96 })}
  ${tint('M66 300A84 84 0 0 1 108 240L118 246A74 74 0 0 0 78 304z', C.white, 0.6)}
  ${line('M144 218Q92 250 90 316M144 218Q196 250 198 316M60 268Q144 290 228 268', C.steel, 1.8)}
  ${mood === 'hard' ? svg`${at(186, 246, prop.tape(40), { tilt: 40 })}${at(186, 246, prop.tape(40), { tilt: -50 })}${at(84, 280, prop.tape(34), { tilt: -60 })}` : nothing}
  ${
    mood === 'chaos'
      ? svg`${shape('M176 236l14 10l-4 14l16 4l4 14l12 6l2-10C214 256 200 240 186 230z', SKY.chaos)}${at(
          200,
          224,
          monkey({
            hands: [
              [-22, -22],
              [20, -18],
            ],
            holds: banana(),
          }),
          { scale: 0.66, tilt: 24 },
        )}`
      : nothing
  }`;

const rackRow = (count: number, x: number, y: number) =>
  times(count, (i) => at(x + i * 27, y, prop.rack(5, 30), { scale: 0.84 }));

const fan = (x: number) =>
  svg`${box(x - 20, 220, 40, 20, C.shade)}${dot(x, 230, 7.5, C.white)}${moving('spin', line(`M${x - 5} 230h10M${x} 225v10`, C.ink, 2))}`;

const dataCentre = (mood: Difficulty) => svg`
  ${[770, 830, 890, 1050, 1110, 1160].map(fan)}
  ${shape(rect(728, 244, 462, 72), '#22355a')}
  ${box(720, 238, 478, 10, C.white)}
  ${rackRow(mood === 'hard' ? 5 : 16, 756, 314)}
  ${only(mood, {
    normal: () =>
      svg`${at(1000, 250, svg`${box(-26, -22, 52, 34, C.ink, 5)}${at(0, -5, prop.logo(1.2))}`)}`,
    hard: () =>
      svg`${hamsterWheel(1010)}${line('M886 300H956', C.yellow, 3.5)}${at(900, 312, prop.candle(), { scale: 0.8 })}${at(1120, 250, prop.leak(38), { scale: 0.9 })}${at(1120, 314, prop.bucket(), { scale: 0.9 })}`,
    chaos:
      () => svg`${at(1060, 240, prop.fire(1.25))}${at(1000, 250, svg`${box(-26, -22, 52, 34, C.ink, 5)}${emblem('chaos', 1.1)}`)}
      ${at(
        800,
        304,
        monkey({
          hands: [
            [-24, -20],
            [24, -20],
          ],
        }),
        { scale: 0.75 },
      )}${at(
        930,
        304,
        monkey({
          hands: [
            [-24, -20],
            [24, -14],
          ],
        }),
        { scale: 0.75 },
      )}
      ${at(836, 274, prop.sparks(), { scale: 0.8 })}${at(962, 280, prop.sparks(), { scale: 0.8 })}
      ${at(1130, 226, prop.rack(4, 32), { tilt: 74 })}${at(
        1140,
        212,
        monkey({
          hands: [
            [-22, -24],
            [22, -24],
          ],
        }),
        { scale: 0.7 },
      )}`,
  })}`;

/** The power plant, at a budget. */
const hamsterWheel = (
  x: number,
) => svg`${line(`M${x} 262L${x - 34} 318M${x} 262L${x + 34} 318`, C.bark, 7)}
  ${dot(x, 262, 54, C.cream)}${dot(x, 262, 47, C.shade)}
  ${moving('spin', line(`M${x - 46} 262H${x + 46}M${x} 216V308M${x - 33} 229L${x + 33} 295M${x + 33} 229L${x - 33} 295`, C.steel, 2))}
  ${[-22, 2, 26].map((dx, i) => at(x + dx - 2, 306 - Math.abs(dx) / 6, person('run', STAFF[[2, 5, 1][i]!]!), { scale: 0.5 }))}`;

const heliport = (mood: Difficulty) => svg`
  ${shape(rect(398, 128, 76, 188), '#b9cfe0')}
  ${times(9, (i) => line(`M400 ${148 + i * 19}H472`, C.steel, 2))}${tint(rect(458, 129, 15, 186), C.ink, 0.1)}
  ${box(376, 118, 120, 10, C.white)}${line('M386 118H486', C.yellow, 4)}
  ${only(mood, {
    normal: () => at(436, 112, copter()),
    hard: () => svg`${at(424, 116, svg`${line('M-18-44V-126M-62-126H40', C.ink, 4)}${prop.homeTrainer()}${person('pedal', { ...STAFF[4]!, hair: 'cap', hairColor: C.red }, { eyes: 'wide' })}`, { scale: 0.62 })}
      ${at(384, 126, prop.priceTag(0.9))}`,
    chaos:
      () => svg`${at(338, 72, copter(at(18, -28, monkeyHead(), { scale: 0.6 })), { tilt: -16 })}
      ${at(
        440,
        91,
        monkey({
          hands: [
            [-40, -10],
            [24, -36],
          ],
          feet: [
            [-17, 13],
            [17, 13],
          ],
          tie: C.red,
        }),
        { scale: 1.85 },
      )}`,
  })}`;

const copter = (pilot: unknown = nothing) => svg`
  ${line('M-6-46V-54', C.ink, 4)}${line('M-50-56H40', C.ink, 4)}
  ${shape('M-28-36L-74-42V-34L-28-22z', C.red)}${line('M-74-52V-28', C.ink, 4)}
  ${shape('M-32-30Q-32-46-10-46H6Q32-46 36-22Q36-12 22-12H-14Q-32-12-32-30z', C.red)}
  ${shape('M8-40Q26-38 30-22H8z', C.glass)}${pilot}${at(-12, -28, prop.logo(0.8, C.white))}
  ${line('M-22 0H28M-10-10V0M16-10V0', C.ink, 3.5)}`;

const tower = (mood: Difficulty) => {
  const fake = mood === 'hard';
  return svg`
  ${fake ? line('M660 90L758 316M660 180L714 316M540 90L486 316', C.bark, 8) : nothing}
  ${line('M600 34V6', C.ink, 4)}${fake ? nothing : svg`<g class="blink">${dot(600, 6, 4, C.red)}</g>`}
  ${shape('M534 316V66Q534 34 566 34H634Q666 34 666 66V316z', fake ? C.card : PANE)}
  ${times(fake ? 5 : 14, (i) => line(`M536 ${(fake ? 222 : 86) + i * 17}H664`, fake ? C.bark : '#5a8fb8', 2))}
  ${line(fake ? 'M568 206V314M600 206V314M632 206V314' : 'M568 72V314M600 72V314M632 72V314', fake ? C.bark : '#5a8fb8', 2)}
  ${
    fake
      ? nothing
      : [
          [571, 88],
          [603, 105],
          [540, 122],
          [571, 207],
          [635, 224],
          [540, 241],
          [603, 258],
          [635, 275],
          [540, 292],
        ].map(([x, y]) => tint(rect(x!, y!, 27, 13), C.cream))
  }
  ${fake ? nothing : tint('M640 36Q665 38 665 66V315H640z', C.ink, 0.12)}
  ${fake ? svg`${line('M548 92h18v14h-18zM580 92h18v14h-18zM612 92h18v14h-18zM548 118h18v14h-18z', C.bark, 2)}${at(538, 54, prop.tape(44), { tilt: -46 })}${at(662, 54, prop.tape(44), { tilt: 46 })}${at(664, 300, prop.tape(40), { tilt: 70 })}${at(536, 300, prop.tape(40), { tilt: -70 })}` : nothing}
  ${at(600, 60, svg`${box(-32, -17, 64, 34, C.ink, 6)}${emblem(mood, 1.7)}`)}
  ${box(576, 282, 48, 34, C.ink)}${line('M600 283V315', C.steel, 2)}
  ${only(mood, {
    chaos: () =>
      svg`${at(
        664,
        104,
        monkey({
          hands: [
            [-14, -36],
            [22, -30],
          ],
          feet: [
            [-18, 12],
            [-14, 26],
          ],
          holds: banana(),
        }),
        { scale: 0.8 },
      )}${at(
        566,
        244,
        monkey({
          hands: [
            [-20, -28],
            [20, -28],
          ],
          feet: [
            [-12, 22],
            [12, 24],
          ],
        }),
        { scale: 0.62 },
      )}`,
  })}`;
};

const boardroom = (mood: Difficulty) => svg`
  ${shape('M478 150H722L708 200H492z', C.white)}${shape('M488 154H712L702 190H498z', '#fff6dc')}
  ${only(mood, {
    normal: () =>
      svg`${[530, 556, 582, 608, 634, 660].map((x, i) => at(x, 178, person('stand', i === 2 ? ADVISOR : STAFF[i]!, { half: true }), { scale: 0.34, flip: i > 2 }))}`,
    hard: () =>
      svg`${[540, 576, 628].map((x, i) => at(x, 178, person('stand', { ...STAFF[i]!, hair: 'beanie', hairColor: [C.red, C.green, C.blue][i]! }, { half: true }), { scale: 0.34, flip: i > 1 }))}${at(602, 178, prop.candle(), { scale: 0.6 })}`,
    chaos: () =>
      svg`${[530, 562, 640, 672].map((x, i) =>
        at(
          x,
          178,
          monkey({
            tie: CROWD[i],
            hands: [
              [-18, i % 2 ? -26 : 0],
              [18, i % 2 ? 0 : -26],
            ],
          }),
          { scale: 0.42 },
        ),
      )}${at(601, 180, person('sip', STAFF[3]!, { half: true, holds: prop.mug() }), { scale: 0.34 })}`,
  })}
  ${box(514, 178, 172, 5, C.bark)}${line('M534 184V190M666 184V190', C.ink, 3)}`;

const carriage = (mood: Difficulty, x: number, windows: unknown = nothing) =>
  svg`${box(x, RAIL - 34, 62, 30, C.white, 8)}${box(x + 6, RAIL - 28, 50, 11, C.glass, 3)}${windows}${line(`M${x + 2} ${RAIL - 12}h58`, C.red, 4)}${at(x + 31, RAIL - 12, mood === 'chaos' ? banana() : prop.logo(0.7, C.ink), { scale: 0.7 })}`;

const monorail = (mood: Difficulty) => svg`
  ${[20, 262, 505, 700, 940, 1180].map((x) => svg`${box(x - 6, RAIL + 4, 12, 316 - RAIL - 4, C.shade)}`)}
  ${box(-6, RAIL - 2, 1212, 10, C.white)}
  ${only(mood, {
    normal: () =>
      svg`<g class="ride">${[0, 64, 128].map((x) => carriage(mood, 700 + x))}${shape(`M892 ${RAIL - 34}q30 2 34 30h-34z`, C.white)}${shape(`M898 ${RAIL - 28}q14 2 20 12h-20z`, C.glass)}</g>`,
    hard: () => svg`${[0, 64].map((x) => carriage(mood, 726 + x))}${line(`M852 ${RAIL - 18}L884 ${RAIL - 26}L960 ${RAIL - 26}`, C.bark, 3)}
      ${[902, 934, 966].map((x, i) => at(x, RAIL - 2, person('push', STAFF[[0, 5, 3][i]!]!), { scale: 0.46 }))}`,
    chaos: () => svg`${carriage(mood, 726)}${carriage(mood, 790)}
      ${at(
        854,
        RAIL,
        svg`${at(-854, -RAIL, carriage(mood, 854))}${at(
          24,
          -44,
          monkey({
            hands: [
              [-22, -22],
              [22, -24],
            ],
          }),
          { scale: 0.6 },
        )}`,
        { tilt: 24 },
      )}
      ${at(
        752,
        RAIL - 44,
        monkey({
          hands: [
            [-22, -24],
            [22, -14],
          ],
          holds: banana(),
        }),
        { scale: 0.6 },
      )}${at(916, RAIL - 2, prop.sparks(), { scale: 0.9 })}`,
  })}`;

/** Still running, and by now it holds up everything. */
const monument = (mood: Difficulty) => svg`
  ${line('M340 292C372 318 400 330 534 304', C.yellow, 3.5)}
  ${shape('M296 324L304 282H356L364 324z', C.white)}${box(288, 320, 84, 8, C.shade)}${box(298, 276, 64, 8, C.shade)}
  ${at(330, 276, prop.laptop(mood === 'hard'), { scale: 0.92 })}
  ${only(mood, {
    normal: () =>
      svg`${at(394, 346, person('sip', FOUNDER, { holds: prop.mug() }), { scale: 0.46 })}`,
    hard: () =>
      svg`${at(280, 344, person('point', FOUNDER, { holds: line('M-10 30L8-18', C.bark, 5) }), { scale: 0.46 })}${at(386, 340, prop.bucket(C.red), { scale: 0.7 })}`,
    chaos: () =>
      svg`${at(394, 346, person('sip', FOUNDER, { holds: prop.mug(C.red) }), { scale: 0.46 })}${at(
        278,
        332,
        monkey({
          hands: [
            [-18, 2],
            [32, -26],
          ],
        }),
        { scale: 0.66 },
      )}`,
  })}`;

const crowd = (mood: Difficulty) =>
  mood === 'hard'
    ? svg`${times(9, (i) => passer(430 + i * 14 + (i % 2) * 2, 346, CROWD[i % 7]!))}${soupKitchen()}`
    : svg`${times(44, (i) => passer(432 + i * 17 + ((i * 7) % 5), 336 + ((i * 5) % 3) * 7, CROWD[(i * 3) % 7]!))}
      ${times(6, (i) => passer(20 + i * 38, 338 + (i % 3) * 5, CROWD[(i + 3) % 7]!))}
      ${
        mood === 'chaos'
          ? times(5, (i) =>
              at(
                470 + i * 160,
                342,
                monkey({
                  hands: [
                    [-22, -24],
                    [22, i % 2 ? -4 : -24],
                  ],
                }),
                { scale: 0.62 },
              ),
            )
          : nothing
      }`;

const soupKitchen = () =>
  svg`${at(
    600,
    348,
    svg`${box(-36, -24, 72, 24, C.wood)}${line('M-34-24V-58M34-24V-58', C.ink, 3)}${times(4, (i) => shape(`M${-42 + i * 21}-60h21v9q-10 8-21 0z`, i % 2 ? C.white : C.red))}
  ${shape('M-14-38H14V-24H-14z', C.steel)}${line('M-6-44q4-6 0-10M6-44q4-6 0-10', C.white, 2.5)}`,
  )}`;
