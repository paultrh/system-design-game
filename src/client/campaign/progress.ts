import { LEVELS } from '../../core/ops/levels';

/** The best stars of each level, by its id. Nothing or 0 means that it was never won. */
export type Stars = Readonly<Record<string, number>>;
export type LevelState = 'locked' | 'open' | 'next' | 'done';

const won = (stars: Stars, index: number) => (stars[LEVELS[index]?.id ?? ''] ?? 0) > 0;

export const countWon = (stars: Stars): number => LEVELS.filter((_, i) => won(stars, i)).length;

/** Where the player stands: the first level that is not won. Past the last one, everything is. */
export function currentStop(stars: Stars): number {
  const next = LEVELS.findIndex((_, i) => !won(stars, i));
  return next < 0 ? LEVELS.length : next;
}

export function stateOf(index: number, stars: Stars, unlockAll = false): LevelState {
  if (won(stars, index)) return 'done';
  if (index === currentStop(stars)) return 'next';
  // A level that was added after somebody had passed this point is open to them.
  const reached = LEVELS.some((_, i) => i >= index - 1 && won(stars, i));
  return unlockAll || reached ? 'open' : 'locked';
}
