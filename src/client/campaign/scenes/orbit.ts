import { nothing, svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { ADVISOR, FOUNDER, STAFF, banana, monkey, person, plant } from './cast';
import type { Look } from './cast';
import { C, at, box, dot, limb, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const SKY: Record<Difficulty, string> = { normal: '#34497a', hard: '#46526a', chaos: '#53427a' };
const S = { scale: 0.52 };
const F = { scale: 0.52, flip: true };

/** Act VII: the poster of the dorm room, come true. */
export const orbit = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${SKY[mood]} />
  ${stars()}
  ${moon(mood)}
  ${earth(mood)}
  ${limb('M600 250V318', C.shade, 4)}${moving('drift', box(590, 272, 20, 24, C.yellow, 5))}
  ${wings(mood)}
  ${at(600, 158, ring(mood, 'M-262 0A262 46 0 0 1 262 0'), { tilt: mood === 'normal' ? 0 : mood === 'hard' ? -3 : 7 })}
  ${mood === 'hard' ? homes() : core(mood)}
  ${at(600, 158, svg`${ring(mood, 'M-262 0A262 46 0 0 0 262 0')}${pods(mood)}`, { tilt: mood === 'normal' ? 0 : mood === 'hard' ? -3 : 7 })}
  ${relic(mood)}
  ${visitors(mood)}`;

const stars =
  () => svg`<g stroke="none">${times(46, (i) => dot((i * 263) % 1200, (i * 97) % 250, i % 5 ? 1.5 : 2.6, C.white))}</g>
  <g class="blink">${[
    [90, 40],
    [322, 52],
    [760, 36],
    [930, 190],
    [1150, 210],
  ].map(([x, y]) => line(`M${x! - 5} ${y}h10M${x} ${y! - 5}v10`, C.white, 2))}</g>`;

const earth = (mood: Difficulty) => svg`
  ${tint('M-40 360Q600 170 1240 360z', C.white, 0.12)}
  ${shape('M-40 384Q600 210 1240 384z', '#3f9fc4')}
  ${tint('M150 337Q230 306 330 308Q360 318 320 330Q340 344 290 362H160Q190 350 150 337zM470 300Q560 296 590 306Q560 314 580 326Q540 340 520 324Q480 318 470 300zM760 304Q880 308 960 326Q930 340 960 362H800Q760 340 790 330Q740 318 760 304z', C.leaf)}
  ${tint('M380 334q30-8 60 0q30-6 50 4q-60 8-110-4zM660 344q40-8 80 2q-40 8-80-2z', C.white, 0.75)}
  ${mood === 'chaos' ? svg`${line('M716 304V262', C.ink, 4)}${shape('M716 262H758L748 274L758 286H716z', C.white)}${at(730, 272, banana(), { scale: 0.7 })}` : nothing}`;

const moon = (mood: Difficulty) =>
  only(mood, {
    normal:
      () => svg`${dot(1040, 98, 56, '#dfe5ea')}${tint('M1070 52A56 56 0 0 1 1040 154A70 70 0 0 0 1070 52z', C.ink, 0.12)}
      ${dot(1020, 116, 9, C.shade)}${dot(1062, 126, 6, C.shade)}${dot(1016, 84, 5, C.shade)}${at(1046, 92, prop.logo(1.7, C.ink))}
      ${at(1006, 53, prop.rack(2, 22), { scale: 0.8, tilt: -32 })}${at(1028, 43, prop.rack(3, 22), { scale: 0.8, tilt: -10 })}${at(1052, 43, prop.rack(2, 22), { scale: 0.8, tilt: 12 })}
      ${line('M1072 52L1082 22', C.ink, 3)}${shape('M1082 22l24 10l-26 8z', C.yellow)}`,
    hard: () => svg`${dot(1040, 98, 56, '#dfe5ea')}${tint('M1070 52A56 56 0 0 1 1040 154A70 70 0 0 0 1070 52z', C.ink, 0.12)}
      ${dot(1020, 116, 9, C.shade)}${dot(1062, 126, 6, C.shade)}${dot(1016, 84, 5, C.shade)}${at(1040, 66, prop.priceTag(2))}`,
    chaos:
      () => svg`${at(1030, 92, svg`${shape('M-34-62C-54 14 10 66 72 34C80 30 78 20 70 20C26 26-8-10-18-62C-20-72-32-72-34-62z', C.yellow)}${line('M-27-68V-80', C.ink, 7)}`)}
      ${at(
        1046,
        98,
        monkey({
          hands: [
            [-22, -24],
            [24, -18],
          ],
          hat: bowl(),
        }),
        { scale: 0.85 },
      )}`,
  });

/** A helmet, or what passes for one. */
const bowl = () =>
  svg`<circle cx="0" cy="10" r="21" fill=${C.glass} fill-opacity="0.35" />${line('M-12 2A15 15 0 0 1-2-5', C.white, 2.5)}`;

const astronaut = (
  pose: 'stand' | 'sip' | 'cheer' | 'point',
  look: Look,
  holds: unknown = nothing,
) => svg`
  ${box(-24, -72, 18, 34, C.shade, 5)}${person(pose, { ...look, legs: look.top }, { holds })}
  ${at(2, -86, svg`<circle r="20" fill=${C.glass} fill-opacity="0.35" />${line('M-12-8A15 15 0 0 1-2-15', C.white, 2.5)}`)}`;

const ring = (mood: Difficulty, d: string) =>
  mood === 'hard' ? svg`${limb(d, C.steel, 11)}${line(d, C.shade, 3)}` : limb(d, C.yellow, 13);

const pods = (mood: Difficulty) => svg`${[
  [-250, 14, -24],
  [-168, 36, 8],
  [168, 36, -8],
  [250, 14, 24],
].map(([x, y, tilt], i) =>
  at(
    x!,
    y!,
    svg`${box(-26, -17, 52, 34, mood === 'hard' && i % 2 ? C.card : C.white, 9)}${box(-17, -8, 34, 14, C.cream, 4)}
    ${tint('M-6 6V2q0-4 4-4t4 4v4zM6 6V3q0-4 4-4t4 4v3z', i % 2 ? C.teal : C.purple)}
    ${mood === 'hard' && i !== 2 ? at(14, -12, prop.tape(30), { tilt: 40 }) : nothing}`,
    { tilt: tilt! / 3 },
  ),
)}
  ${mood === 'hard' ? svg`${at(-90, 43, prop.tape(34), { tilt: 80 })}${at(96, 43, prop.tape(34), { tilt: 100 })}` : nothing}`;

const panel = () =>
  svg`${box(-58, -25, 116, 50, C.blue)}${line('M-29-25V25M0-25V25M29-25V25M-58 0H58', C.glass, 2)}`;

const wings = (mood: Difficulty) =>
  mood === 'hard'
    ? svg`${line('M664 58Q760 84 862 40M536 58Q440 84 338 40', C.white, 2.5)}
      ${[716, 756, 796].map((x, i) => shape(`M${x} 64h16l5 5l-5 3v14h-16v-14l-5-3z`, [C.yellow, C.white, C.red][i]))}
      ${at(420, 62, panel(), { scale: 0.7, tilt: -6 })}${at(404, 62, prop.tape(60), { tilt: 40 })}`
    : svg`${limb('M400 92H800', C.shade, 4)}${at(394, 92, panel())}${at(806, 92, panel())}
      ${
        mood === 'chaos'
          ? svg`${at(
              840,
              50,
              monkey({
                hands: [
                  [-22, -22],
                  [22, -24],
                ],
                hat: bowl(),
              }),
              { scale: 0.75 },
            )}${at(452, 94, prop.sparks())}`
          : nothing
      }`;

const core = (mood: Difficulty) => svg`
  ${shape('M546 80A54 74 0 0 1 654 80z', C.glass)}
  ${at(600, 78, plant(50, mood === 'chaos' ? 'bananas' : 'well'), { scale: 0.8 })}
  ${tint('M554 68Q556 34 576 20Q566 42 564 70z', C.white, 0.7)}
  ${shape('M536 90Q536 78 548 78H652Q664 78 664 90V226L640 256H560L536 226z', C.white)}
  ${shape(rect(546, 88, 108, 40), '#fff6dc')}${shape(rect(546, 134, 108, 40), '#fff6dc')}${box(546, 180, 108, 46, C.ink)}
  ${only(mood, {
    normal:
      () => svg`${at(572, 128, person('sip', ADVISOR, { holds: prop.mug(), half: false }), { scale: 0.34 })}${at(630, 128, person('point', STAFF[3]!), { scale: 0.34, flip: true })}
      ${times(4, (i) => at(563 + i * 25, 224, prop.rack(3, 28), { scale: 0.82 }))}
      ${at(566, 173, person('type', STAFF[0]!), { scale: 0.36 })}${at(634, 173, person('type', STAFF[1]!), { scale: 0.36, flip: true })}${at(600, 173, prop.table(80, 42), { scale: 0.42 })}`,
    chaos: () => svg`${at(
      572,
      122,
      monkey({
        hands: [
          [-20, -24],
          [20, -24],
        ],
        tie: C.red,
      }),
      { scale: 0.5 },
    )}${at(
      626,
      122,
      monkey({
        hands: [
          [-20, 0],
          [24, -20],
        ],
        holds: banana(),
        tie: C.blue,
      }),
      { scale: 0.5 },
    )}
      ${at(563, 224, prop.rack(3, 28), { scale: 0.82 })}${at(638, 224, prop.rack(3, 28), { scale: 0.82 })}${at(
        600,
        218,
        monkey({
          hands: [
            [-32, -20],
            [32, -20],
          ],
        }),
        { scale: 0.6 },
      )}
      ${at(576, 173, prop.fire(0.7))}${at(626, 173, person('type', STAFF[0]!), { scale: 0.36, flip: true })}`,
  })}
  ${at(600, 240, prop.logo(1.1, C.orange))}`;

/** On a budget, the headquarters is every place they ever had, and a lot of tape. */
const homes = () => svg`
  ${shape('M524 72L600 30L676 72z', '#6b4a5e')}${shape('M544 68L600 38L656 68z', '#f1e3c4')}${at(600, 58, prop.logo(0.8, C.ink))}
  ${shape(rect(532, 72, 136, 50), '#f1e3c4')}${box(546, 80, 108, 42, '#9aabbc')}${box(542, 76, 116, 8, C.white)}
  ${at(574, 121, person('type', { ...STAFF[0]!, hair: 'beanie', hairColor: C.red }), { scale: 0.36 })}${at(604, 121, prop.trestle(90, 42), { scale: 0.42 })}${at(638, 121, prop.rack(3, 26), { scale: 0.75 })}
  ${shape(rect(524, 122, 140, 62), '#c96f4e')}${shape(rect(534, 130, 120, 46), '#f3ead6')}
  ${at(560, 176, prop.rack(3, 30), { scale: 0.9 })}${at(592, 176, plant(30, 'dry'), { scale: 0.62 })}${at(622, 176, svg`${prop.homeTrainer()}${person('pedal', STAFF[2]!)}`, { scale: 0.4 })}
  ${shape('M540 184H668V226L640 250H566L540 226z', '#6f8db8')}${box(566, 217, 34, 26, '#22355a')}${dot(591, 225, 3.5, C.cream)}${line('M583 217V243', C.ink, 2)}
  ${box(610, 214, 26, 36, C.white)}${line('M610 226H636', C.ink, 2)}
  ${at(530, 122, prop.tape(46), { tilt: 74 })}${at(668, 120, prop.tape(46), { tilt: 100 })}${at(534, 184, prop.tape(46), { tilt: 80 })}${at(664, 186, prop.tape(46), { tilt: 104 })}`;

/** Billions of users, one laptop. */
const relic = (mood: Difficulty) => svg`
  ${line('M430 262C480 250 500 280 560 246', C.yellow, 3.5)}
  ${moving('drift', at(420, 282, svg`${prop.laptop(mood === 'hard')}`, { tilt: -8 }))}
  ${only(mood, {
    normal: () =>
      at(340, 296, astronaut('sip', FOUNDER, prop.mug(C.red)), { scale: 0.86, tilt: -10 }),
    hard: () =>
      at(340, 296, astronaut('point', FOUNDER, line('M-4 14L10-16', C.steel, 5)), {
        scale: 0.86,
        tilt: -10,
      }),
    chaos:
      () => svg`${at(340, 296, astronaut('sip', FOUNDER, prop.mug(C.red)), { scale: 0.86, tilt: -10 })}
      ${at(
        512,
        300,
        monkey({
          hands: [
            [-26, -28],
            [20, -36],
          ],
          hat: bowl(),
        }),
        { scale: 0.85, tilt: 16 },
      )}${at(478, 252, prop.sparks(), { scale: 0.7 })}`,
  })}`;

const shuttle =
  () => svg`${shape('M-78 0L-112-10V10z', C.orange)}${tint('M-78 0L-98-5V5z', C.yellow)}
  ${shape('M-60-14L-84-44H-62L-26-16z', C.red)}
  ${shape('M-80-14H30Q66-12 82 4Q60 16 30 16H-80z', C.white)}${shape('M34-10Q52-8 62 0H34z', C.glass)}${line('M-80 8H70', C.red, 3)}
  ${[-40, -20, 0].map((x) => dot(x, -3, 4.5, C.glass))}${at(16, -1, prop.logo(0.7, C.ink))}${shape('M-50 12L-74 34H-48L-14 14z', C.red)}`;

const visitors = (mood: Difficulty) =>
  only(mood, {
    normal: () => svg`${moving('drift', at(180, 110, shuttle(), { tilt: -8 }))}
      ${at(800, 290, astronaut('point', STAFF[3]!), { ...F, tilt: 12 })}${at(906, 250, astronaut('cheer', { ...STAFF[1]!, top: C.white }), { ...S, tilt: -14 })}
      ${at(1106, 262, satellite(), { tilt: 14 })}${at(120, 250, satellite(), { tilt: -20 })}`,
    hard: () => svg`${moving('drift', at(170, 130, svg`${at(-106, -34, svg`${shape('M0-13L-38-20L-26 0L-38 20L0 13z', C.orange)}${tint('M0-7L-20 0L0 7z', C.yellow)}${box(0, -14, 26, 28, C.steel)}`)}${at(0, 0, prop.car('#a5605a'), { flip: true })}${at(-86, -40, prop.tape(40), { tilt: 80 })}`, { tilt: -10 }))}
      ${at(806, 296, svg`${astronaut('cheer', { ...STAFF[1]!, top: C.white })}${at(2, -100, svg`${shape('M-22 26V-6Q-22-16-12-16H12Q22-16 22-6V26z', C.steel)}${dot(4, 8, 12, C.glass)}${dot(0, 8, 1.8)}${dot(8, 8, 1.8)}`)}`, { ...S, tilt: 10 })}
      ${line('M806 270Q770 292 700 210', C.wood, 3)}
      ${at(1090, 280, svg`${at(0, 0, prop.bucket(C.red), { scale: 1.3 })}${line('M-17-14H-70M17-14H70M0 0V14', C.ink, 3)}${box(-72, -26, 40, 24, C.blue)}${box(32, -26, 40, 24, C.blue)}`, { tilt: 14 })}`,
    chaos: () => svg`${moving(
      'drift',
      at(
        180,
        110,
        svg`${at(
          -20,
          -30,
          monkey({
            hands: [
              [-22, -24],
              [26, -20],
            ],
            hat: bowl(),
          }),
          { scale: 0.85 },
        )}${shuttle()}`,
        { tilt: 12 },
      ),
    )}
      ${at(790, 280, prop.rack(4, 34), { tilt: 34 })}${at(1030, 262, astronaut('cheer', { ...STAFF[1]!, top: C.white }), { ...S, tilt: -30 })}
      ${at(
        960,
        292,
        monkey({
          hands: [
            [-30, -20],
            [24, -30],
          ],
          feet: [
            [-20, 18],
            [18, 20],
          ],
          hat: bowl(),
          holds: banana(),
        }),
        { scale: 0.95, tilt: -18 },
      )}
      ${at(1100, 240, banana(), { scale: 1.3, tilt: 30 })}${at(100, 240, banana(), { scale: 1.3, tilt: -60 })}${at(232, 226, prop.rack(3, 34), { tilt: -28 })}`,
  });

/** A rack with wings: the nearest edge location. */
const satellite = () =>
  svg`${line('M-64 0H64', C.ink, 4)}${box(-70, -13, 44, 26, C.blue)}${box(26, -13, 44, 26, C.blue)}${line('M-48-13V13M48-13V13', C.glass, 2)}${at(0, 22, prop.rack(3, 34))}`;
