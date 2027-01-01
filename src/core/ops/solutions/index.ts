import { localised } from '../../shared/i18n';
import type { Solution } from '../solution';
import { act1 } from './act1';
import { act2 } from './act2';
import { act3 } from './act3';
import { act4 } from './act4';
import { act5 } from './act5';
import { act6 } from './act6';
import { act7 } from './act7';

/** One good way to win each level, by its id. */
export const SOLUTIONS: Readonly<Record<string, Solution>> = localised({
  ...act1,
  ...act2,
  ...act3,
  ...act4,
  ...act5,
  ...act6,
  ...act7,
});
