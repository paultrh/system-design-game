import { localised } from '../../shared/i18n';
import type { Level } from '../level';
import { act1 } from './act1';
import { act2 } from './act2';
import { act3 } from './act3';
import { act4 } from './act4';
import { act5 } from './act5';
import { act6 } from './act6';

/** From the third act on, seeing the risk is part of the exercise. */
const onTheirOwn = [...act3, ...act4, ...act5, ...act6].map((level) => ({
  ...level,
  unwarned: true,
}));

export const LEVELS: readonly Level[] = localised([...act1, ...act2, ...onTheirOwn]);

/** The titles of the acts, in order. */
export const ACTS: readonly string[] = [...new Set(LEVELS.map(({ act }) => act))];

export function levelById(id: string): Level | undefined {
  return LEVELS.find((level) => level.id === id);
}
