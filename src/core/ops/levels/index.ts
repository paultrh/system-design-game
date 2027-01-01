import { localised } from '../../shared/i18n';
import { COMPONENTS } from '../components';
import type { Level } from '../level';
import type { ComponentKind } from '../types';
import { act1 } from './act1';
import { act2 } from './act2';
import { act3 } from './act3';
import { act4 } from './act4';
import { act5 } from './act5';
import { act6 } from './act6';
import { act7 } from './act7';

/** From the third act on, seeing the risk is part of the exercise. */
const onTheirOwn = [...act3, ...act4, ...act5, ...act6, ...act7].map((level) => ({
  ...level,
  unwarned: true,
}));

const KINDS = Object.keys(COMPONENTS) as ComponentKind[];
/** What a provider can run just as it is. The other cloud parts take the place of something simpler. */
const RENTABLE = KINDS.filter(
  (kind) =>
    COMPONENTS[kind].managed && !KINDS.some((other) => COMPONENTS[other].evolvesInto === kind),
);

/**
 * Nothing can be rented before it was built by hand. Until the level that earns it, a part is your own machine, and
 * from the next one on, what your provider offers in its place is sold next to it.
 */
function withTheCloud(levels: readonly Level[]): Level[] {
  return levels.map((level, i) => {
    const earned = new Set(levels.slice(0, i).map(({ earns }) => earns));
    const andRented = (kinds: readonly ComponentKind[]) => {
      // A group is still made of servers: whether to run one is a question of the level.
      const simple = kinds.filter((kind) => kind !== 'server');
      const rented = simple.flatMap((kind) => COMPONENTS[kind].evolvesInto ?? []);
      return [...new Set([...kinds, ...rented.filter((kind) => earned.has(kind))])];
    };
    return {
      ...level,
      own: RENTABLE.filter((kind) => !earned.has(kind)),
      unlocked: andRented(level.unlocked),
      given: level.given && andRented(level.given),
    };
  });
}

/** The level that hands a part over to your provider, once you have built it yourself. */
export const earnedIn = (kind: ComponentKind): Level | undefined =>
  LEVELS.find(({ earns }) => earns === kind);

export const LEVELS: readonly Level[] = localised(withTheCloud([...act1, ...act2, ...onTheirOwn]));

/** The titles of the acts, in order. */
export const ACTS: readonly string[] = [...new Set(LEVELS.map(({ act }) => act))];

export function levelById(id: string): Level | undefined {
  return LEVELS.find((level) => level.id === id);
}
