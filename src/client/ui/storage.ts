import { z } from 'zod';
// This is read before the language is known, so it may not load anything that holds texts.
import { DIFFICULTIES } from '../../core/ops/types';
import type { Difficulty } from '../../core/ops/types';

/** Zod would test whether it may write code as it runs. Our security policy says no, and Firefox reports the attempt. */
z.config({ jitless: true });

/** The game goes from 2 to the power of minus this, to 2 to the power of this. */
export const SPEED_RANGE = 2;

/** Everything the game remembers between visits, in localStorage. */
const SaveSchema = z.object({
  stars: z.record(z.string(), z.number()).default({}),
  /** Hardest difficulty at which each level was won: a position in `DIFFICULTIES`. */
  ranks: z.record(z.string(), z.number()).default({}),
  difficulty: z.enum(DIFFICULTIES).catch('normal').default('normal'),
  /** Best interview scores, in points. */
  interviews: z.record(z.string(), z.number()).default({}),
  /** Where the founder stood when the map was last open: a level by its number, from 1. */
  stop: z.number().optional().catch(undefined),
  muted: z.boolean().default(false),
  /** Speed of the game, as a power of two. */
  speed: z.number().min(-SPEED_RANGE).max(SPEED_RANGE).catch(0).default(0),
  /** Chosen by the player. Until then, the browser decides. */
  language: z.enum(['en', 'fr', 'es']).optional().catch(undefined),
});
export type Save = z.infer<typeof SaveSchema>;

/** The first name of the game. Changing it would lose everybody's progress. */
const KEY = 'five-nines';

/** A progress file. Stricter than the save, because it can come from anywhere. */
const count = z.number().int().nonnegative();
const BackupSchema = z.object({
  game: z.literal(KEY),
  stars: z.record(z.string(), count.max(3)),
  // Older files have none.
  ranks: z.record(z.string(), count.max(DIFFICULTIES.length - 1)).default({}),
  interviews: z.record(z.string(), z.number().nonnegative()),
});
type Progress = Pick<Save, 'stars' | 'ranks' | 'interviews'>;

export function loadSave(): Save {
  try {
    return SaveSchema.parse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    // Unreadable or blocked storage: start fresh rather than refuse to run.
    return SaveSchema.parse({});
  }
}

/** Returns whether the browser accepted to store it. */
export function updateSave(change: Partial<Save>): boolean {
  const save = { ...loadSave(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    // Blocked or full storage: the game goes on without saving.
    return false;
  }
}

export function recordWin(levelId: string, stars: number, difficulty: Difficulty): void {
  const save = loadSave();
  updateSave({
    stars: highest(save.stars, { [levelId]: stars }),
    ranks: highest(save.ranks, { [levelId]: DIFFICULTIES.indexOf(difficulty) }),
  });
}

export function recordInterview(id: string, points: number): void {
  const { interviews } = loadSave();
  updateSave({ interviews: { ...interviews, [id]: Math.max(interviews[id] ?? 0, points) } });
}

export function exportSave(): string {
  const { stars, ranks, interviews } = loadSave();
  return JSON.stringify({ game: KEY, stars, ranks, interviews }, null, 2);
}

/** Throws when the text is not a progress file. Returns whether it could be stored. */
export function importSave(text: string): boolean {
  return updateSave(bestOf(loadSave(), BackupSchema.parse(JSON.parse(text))));
}

/** The better result of each, so that importing never loses anything. */
function bestOf(a: Progress, b: Progress): Progress {
  return {
    stars: highest(a.stars, b.stars),
    ranks: highest(a.ranks, b.ranks),
    interviews: highest(a.interviews, b.interviews),
  };
}

function highest(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const best = { ...a };
  for (const [id, value] of Object.entries(b)) best[id] = Math.max(best[id] ?? 0, value);
  return best;
}
