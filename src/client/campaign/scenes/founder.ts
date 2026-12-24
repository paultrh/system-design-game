import { svg } from 'lit';
import type { Difficulty } from '../../../core/ops/types';
import { FOUNDER, banana, monkey, person } from './cast';
import type { Look } from './cast';
import { C, at } from './ink';
import type { Art } from './ink';

/** The player on the map. No heating at Hard, and never alone with the chaos monkey. */
const LOOKS: Record<Difficulty, Look> = {
  normal: FOUNDER,
  hard: { ...FOUNDER, hair: 'beanie', hairColor: C.red },
  chaos: FOUNDER,
};

const passenger = () =>
  at(
    -17,
    -60,
    monkey({
      hands: [
        [13, -20],
        [-14, -34],
      ],
      feet: [
        [10, 10],
        [15, 4],
      ],
      holds: banana(),
    }),
    { scale: 0.62 },
  );

/** Two pictures: the stylesheet shows them in turn while the founder walks. */
export function founder(mood: Difficulty, proud: boolean): Art {
  const look = LOOKS[mood];
  const load = mood === 'chaos' ? passenger() : '';
  return svg`<svg class="scene" viewBox="-44 -112 88 114" aria-hidden="true">
    <g class="stride stride--rest">${load}${person(proud ? 'cheer' : 'stand', look)}</g>
    <g class="stride stride--step">${load}${person('walk', look)}</g>
  </svg>`;
}
