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
  /** Best grade for the price of the board: a position in `GRADES`. */
  grades: z.record(z.string(), z.number()).default({}),
  /** The least that a healthy win has cost, in dollars. */
  costs: z.record(z.string(), z.number()).default({}),
  /** The most waves of each level that the player foresaw in one go. */
  calls: z.record(z.string(), z.number()).default({}),
  difficulty: z.enum(DIFFICULTIES).catch('normal').default('normal'),
  /** Best interview scores, in points. */
  interviews: z.record(z.string(), z.number()).default({}),
  /** Best score at rapid fire. */
  drill: z.number().default(0),
  /** The last deck of the day that was played, and how many days in a row that makes. */
  daily: z
    .object({ day: z.string(), streak: z.number(), answers: z.array(z.boolean()) })
    .optional()
    .catch(undefined),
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
const BEST_GRADE = 3;
const count = z.number().int().nonnegative();
const BackupSchema = z.object({
  game: z.literal(KEY),
  stars: z.record(z.string(), count.max(3)),
  // Older files have none.
  ranks: z.record(z.string(), count.max(DIFFICULTIES.length - 1)).default({}),
  grades: z.record(z.string(), count.max(BEST_GRADE)).default({}),
  costs: z.record(z.string(), z.number().nonnegative()).default({}),
  calls: z.record(z.string(), count).default({}),
  interviews: z.record(z.string(), z.number().nonnegative()),
  drill: z.number().nonnegative().default(0),
});
type Progress = Pick<
  Save,
  'stars' | 'ranks' | 'grades' | 'costs' | 'calls' | 'interviews' | 'drill'
>;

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

interface Win {
  stars: number;
  difficulty: Difficulty;
  /** Only a board that kept its error budget is judged by its price. */
  thrift?: { grade: number; cost: number } | undefined;
  /** Waves whose load was foreseen. */
  calls?: number;
}

export function recordWin(levelId: string, { stars, difficulty, thrift, calls = 0 }: Win): void {
  const save = loadSave();
  updateSave({
    stars: highest(save.stars, { [levelId]: stars }),
    ranks: highest(save.ranks, { [levelId]: DIFFICULTIES.indexOf(difficulty) }),
    ...(calls > 0 && { calls: highest(save.calls, { [levelId]: calls }) }),
    ...(thrift && {
      grades: highest(save.grades, { [levelId]: thrift.grade }),
      costs: lowest(save.costs, { [levelId]: thrift.cost }),
    }),
  });
}

export function recordInterview(id: string, points: number): void {
  const { interviews } = loadSave();
  updateSave({ interviews: { ...interviews, [id]: Math.max(interviews[id] ?? 0, points) } });
}

export function recordDrill(score: number): void {
  updateSave({ drill: Math.max(loadSave().drill, score) });
}

/** Only the first deal of a day counts: the second time, the answers are known. */
export function recordDaily(day: string, yesterday: string, answers: readonly boolean[]): void {
  const { daily } = loadSave();
  if (daily?.day === day) return;
  const streak = daily?.day === yesterday ? daily.streak + 1 : 1;
  updateSave({ daily: { day, streak, answers: [...answers] } });
}

/** Would anything be lost with this save? */
export function hasProgress(): boolean {
  const { stars, interviews, drill } = loadSave();
  return drill > 0 || Object.keys({ ...stars, ...interviews }).length > 0;
}

export function exportSave(): string {
  const { stars, ranks, grades, costs, calls, interviews, drill } = loadSave();
  const progress: Progress = { stars, ranks, grades, costs, calls, interviews, drill };
  return JSON.stringify({ game: KEY, ...progress }, null, 2);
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
    grades: highest(a.grades, b.grades),
    costs: lowest(a.costs, b.costs),
    calls: highest(a.calls, b.calls),
    interviews: highest(a.interviews, b.interviews),
    drill: Math.max(a.drill, b.drill),
  };
}

type Results = Record<string, number>;
const highest = (a: Results, b: Results): Results => merged(a, b, Math.max);
const lowest = (a: Results, b: Results): Results => merged(a, b, Math.min);

function merged(a: Results, b: Results, better: (...values: number[]) => number): Results {
  const best = { ...a };
  for (const [id, value] of Object.entries(b)) best[id] = better(best[id] ?? value, value);
  return best;
}

/** A day where the player is, as 2027-01-31. */
export function dayName(daysAgo = 0): string {
  const day = new Date();
  day.setDate(day.getDate() - daysAgo);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}
