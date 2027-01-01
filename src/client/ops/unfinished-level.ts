import type { Difficulty } from '../../core/ops/types';

/** A level that was left between two waves, or during one: then it goes back to before that wave. */
interface Kept {
  level: string;
  difficulty: Difficulty;
  /** The build of the game that wrote it. Another one may have changed the level. */
  build: string;
  game: string;
}

const KEY = 'five-nines-level';
/** The name of this file, once built, changes with its content. */
const BUILD = import.meta.url;

/** Only the latest level is kept. */
export function keepLevel(level: string, difficulty: Difficulty, game: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ level, difficulty, build: BUILD, game }));
  } catch {
    // Blocked or full storage: the level goes on without it.
  }
}

export function forgetLevel(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Blocked storage has nothing to forget.
  }
}

/** The game to go on with, as `OpsSim.save` wrote it, or null. */
export function unfinishedLevel(level: string, difficulty: Difficulty): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
    const fits = kept?.level === level && kept.difficulty === difficulty && kept.build === BUILD;
    return fits ? kept.game : null;
  } catch {
    return null;
  }
}

/** The wave it goes on with, the first one being 1. */
export const waveOf = (game: string): number =>
  (JSON.parse(game) as { waveIndex: number }).waveIndex + 1;
