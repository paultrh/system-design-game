import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { STAFF, banana, monkey, person, plant } from './cast';
import { C, at, box, dot, limb, line, moving, only, rect, shape, times, tint } from './ink';
import type { Art } from './ink';
import * as prop from './props';

const WALL: Record<Difficulty, string> = { normal: '#3f5478', hard: '#37455f', chaos: '#5a4a63' };
const FLOOR = 318;

/** Act IV: people started to knock who were not customers. */
export const lobby = (mood: Difficulty): Art => svg`
  <rect class="sky" stroke="none" width="1200" height="360" fill=${WALL[mood]} />
  ${times(8, (i) => line(`M${i * 160 + 60} 0V${FLOOR}`, '#ffffff14', 2))}
  ${tint(rect(0, FLOOR, 1200, 42), '#8fa0b3')}${line(`M0 ${FLOOR}H1200`)}
  ${tint(`M300 ${FLOOR}H960L1010 360H250z`, C.red, 0.55)}
  ${entrance()}
  ${queue(mood)}
  ${gate()}
  ${desk(mood)}
  ${vault(mood)}`;

/** The way in, and the daylight outside. */
const entrance = () => svg`
  ${shape(rect(-10, 70, 190, 248), '#bfe0e6')}${tint('M-10 270Q60 236 180 266V318H-10z', '#9ccdb6')}
  ${line('M85 70V318M180 70V318M-10 70H180', C.ink, 5)}
  ${box(20, 40, 128, 24, C.yellow)}${at(84, 52, prop.logo(1.1, C.ink))}`;

/** One of a botnet: cheap, rude, and never alone. */
const bot = (color: string, late: boolean) => svg`
  ${line('M-9-14V0M9-14V0M0-58V-68', C.ink, 4)}${dot(0, -70, 4, C.red)}
  ${box(-17, -40, 34, 28, color, 5)}${box(-14, -60, 28, 20, C.shade, 5)}
  <g class=${late ? 'blink blink--late' : 'blink'} stroke="none">${dot(-6, -50, 3.4, C.red)}${dot(6, -50, 3.4, C.red)}</g>
  ${line('M-17-32H-26V-22M17-32H28V-40', C.ink, 4)}`;

const queue = (mood: Difficulty) => {
  const count = mood === 'normal' ? 4 : 6;
  return svg`${times(count, (i) =>
    at(
      92 + i * (mood === 'normal' ? 62 : 44),
      FLOOR + (i % 2) * 9,
      bot([C.steel, C.purple, C.slate][i % 3]!, i % 2 === 1),
    ),
  )}`;
};

/** A scanner arch, and a guard who counts. */
const gate = () => svg`
  ${limb('M400 318V168H480V318', C.shade, 12)}${box(404, 146, 72, 26, C.ink, 4)}
  <g class="blink" stroke="none">${dot(424, 159, 5, C.red)}</g>${dot(440, 159, 5, C.yellow)}${dot(456, 159, 5, C.green)}
  ${box(512, 262, 26, 56, C.slate, 4)}${limb('M525 270H584', C.yellow, 7)}${line('M540 267l8 6M556 267l8 6', C.ink, 3)}
  ${at(610, FLOOR, person('point', { ...STAFF[1]!, hair: 'beanie', hairColor: C.ink }, {}), { flip: true, scale: 1.12 })}`;

/** Every camera, and somebody who looks at them. */
const desk = (mood: Difficulty) => svg`
  ${times(6, (i) => {
    const [x, y] = [660 + (i % 3) * 74, 74 + Math.floor(i / 3) * 56];
    return svg`${box(x, y, 66, 48, C.ink, 4)}${box(x + 5, y + 5, 56, 38, mood === 'hard' && i % 2 ? C.slate : C.glass, 2)}
      ${i % 3 === 0 ? line(`M${x + 12} ${y + 34}l10-12l8 7l14-18`, C.red, 3) : i % 3 === 1 ? at(x + 33, y + 38, bot(C.steel, true), { scale: 0.42 }) : at(x + 33, y + 24, prop.logo(1.2, C.blue))}`;
  })}
  ${at(700, FLOOR, prop.chair())}${at(700, FLOOR, person('type', STAFF[2]!))}
  ${at(794, FLOOR, prop.table(130, 46))}${at(752, FLOOR - 50, prop.screen())}
  ${only(mood, {
    normal: () => at(824, FLOOR - 50, prop.mug(C.red)),
    hard: () =>
      svg`${at(820, FLOOR - 50, prop.candle())}${at(560, 0, prop.leak(290))}${at(560, FLOOR + 14, prop.bucket())}`,
    chaos: () =>
      svg`${at(
        776,
        58,
        monkey({
          hands: [
            [-26, -22],
            [24, -28],
          ],
          holds: banana(),
        }),
      )}${at(690, 100, prop.sparks())}`,
  })}`;

/** What all this is about: the data. */
const vault = (mood: Difficulty) => svg`
  ${shape(rect(930, 60, 280, 258), '#8495a6')}${line('M930 60V318', C.ink, 4)}
  ${dot(1066, 190, 104, C.slate)}${dot(1066, 190, 88, C.shade)}
  ${times(8, (i) => {
    const angle = (i * Math.PI) / 4;
    return dot(1066 + 96 * Math.cos(angle), 190 + 96 * Math.sin(angle), 5, C.yellow);
  })}
  ${dot(1066, 190, 46, C.steel)}
  ${line('M1066 144V236M1020 190H1112M1034 158L1098 222M1098 158L1034 222', C.ink, 6)}${dot(1066, 190, 15, C.yellow)}
  ${only(mood, {
    normal: () => at(916, FLOOR, plant(52)),
    hard: () => at(916, FLOOR, plant(52, 'dry')),
    chaos: () =>
      svg`${at(916, FLOOR, plant(52, 'bananas'))}${moving('swing', at(1130, 88, prop.priceTag()))}`,
  })}`;
