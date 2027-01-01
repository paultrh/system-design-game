import { localised } from '../shared/i18n';
import { COMPONENTS } from './components';
import { LEAN, parOf } from './par';
import type { OpsSim } from './sim';
import { DIFFICULTIES } from './types';
import type { Difficulty } from './types';

/**
 * What a win is worth. Surviving is one thing, surviving with a small board is the art. Our own solution sets
 * the par of a level, as in golf, and a design that was proven to work for less sets the best grade.
 */
export const GRADES = ['C', 'B', 'A', 'S'] as const;
export type Grade = (typeof GRADES)[number];

/** The most that a board may cost for each grade. Whatever costs more is a C. */
export type Targets = Record<Exclude<Grade, 'C'>, number>;

/** Won for less with endless money only: on Hard, its parts cannot all be bought in time. */
export const NEEDS_CREDIT: ReadonlySet<string> = new Set(['prime-time']);

/** A monkey has to be paid for, as in `difficulty.ts`. */
const MONKEY_ROOM = 1.4;

/** `undefined` for a stage that somebody built: nobody knows its par. */
export function targetsOf(levelId: string, difficulty: Difficulty): Targets | undefined {
  const par = parOf(levelId);
  if (par === undefined) return undefined;
  const room = difficulty === 'chaos' ? MONKEY_ROOM : 1;
  const upTo = (cost: number) => Math.floor((cost * room) / 5) * 5;
  // Nobody knows yet how little a board can cost that also survives the monkey.
  const isProven = difficulty === 'normal' || (difficulty === 'hard' && !NEEDS_CREDIT.has(levelId));
  const lean = isProven ? LEAN[levelId] : undefined;
  // Where nothing can be left out, our own solution is the best there is.
  return lean === undefined
    ? { S: upTo(par), A: upTo(par * 1.1), B: upTo(par * 1.25) }
    : { S: upTo(lean), A: upTo(par), B: upTo(par * 1.25) };
}

/** Levels with room for one server only, or that are about something else. */
const ONE_IS_ENOUGH: ReadonlySet<string> = new Set(['hello-world', 'upload-complete']);

/**
 * Does the board keep a second server at all times, for the day when one dies? An S asks for it: the cheapest way to
 * save money is to have no spare, and no engineer would be proud of that.
 */
export function hasSpareServer({
  nodes,
  level,
}: Pick<OpsSim, 'nodes'> & { level: object }): boolean {
  if ('id' in level && ONE_IS_ENOUGH.has(String(level.id))) return true;
  const kept = [...nodes].reduce((sum, { kind, minimum }) => {
    const { runsCode, instances } = COMPONENTS[kind];
    return runsCode ? sum + (instances ? minimum : 1) : sum;
  }, 0);
  // None at all: still to be built, or the provider runs the code.
  return kept !== 1;
}

export function gradeOf(cost: number, targets: Targets, hasSpare = true): Grade {
  if (cost <= targets.S) return hasSpare ? 'S' : 'A';
  if (cost <= targets.A) return 'A';
  return cost <= targets.B ? 'B' : 'C';
}

/** What the next grade costs at most, or `null` for the best one. */
export function nextGrade(
  cost: number,
  targets: Targets,
  hasSpare = true,
): { grade: Grade; upTo: number } | null {
  const now = gradeOf(cost, targets, hasSpare);
  if (now === 'S') return null;
  const grade = GRADES[GRADES.indexOf(now) + 1] as keyof Targets;
  return { grade, upTo: targets[grade] };
}

/** Investors like a company that does more with less. */
const GRADE_WORTH: Record<Grade, number> = { C: 1, B: 1.5, A: 2, S: 3 };
const DIFFICULTY_WORTH: Record<Difficulty, number> = { normal: 1, hard: 1.5, chaos: 2 };

/**
 * What each level won in a harder mode adds to the value of the whole company: early levels are small change for a
 * late company, and would not be worth a second visit otherwise.
 */
const FAME: Record<Difficulty, number> = { normal: 0, hard: 0.02, chaos: 0.04 };

/** What each wave that was foreseen adds to the value of a level. */
export const CALL_WORTH = 0.1;

/** Each level is a bigger company than the one before. */
const FIRST_VALUE = 100_000;
const GROWTH = 1.25;

/** What the player holds, as the save has it: positions in `DIFFICULTIES` and in `GRADES`. */
export interface Results {
  stars: Readonly<Record<string, number>>;
  ranks: Readonly<Record<string, number>>;
  grades: Readonly<Record<string, number>>;
  /** Waves whose load the player foresaw. */
  calls: Readonly<Record<string, number>>;
}

/** What the company is worth, with the best result of each level. */
export function valueOf(
  levelIds: readonly string[],
  { stars, ranks, grades, calls }: Results,
): number {
  const won = levelIds.map((id, i) => {
    if (!stars[id]) return 0;
    const grade = GRADES[grades[id] ?? 0] ?? 'C';
    const difficulty = DIFFICULTIES[ranks[id] ?? 0] ?? 'normal';
    const foresight = 1 + (calls[id] ?? 0) * CALL_WORTH;
    return (
      FIRST_VALUE * GROWTH ** i * GRADE_WORTH[grade] * DIFFICULTY_WORTH[difficulty] * foresight
    );
  });
  const fame = levelIds
    .filter((id) => stars[id])
    .reduce((sum, id) => sum + FAME[DIFFICULTIES[ranks[id] ?? 0] ?? 'normal'], 1);
  return won.reduce((sum, value) => sum + value, 0) * fame;
}

interface Stage {
  name: string;
  from: number;
}

/** The last one takes the best grades with good calls, or a hard mode: not only every level. */
export const STAGES: readonly Stage[] = localised([
  { name: 'An idea', from: 0 },
  { name: 'Seed', from: 100_000 },
  { name: 'Series A', from: 1_000_000 },
  { name: 'Series B', from: 5_000_000 },
  { name: 'Series C', from: 25_000_000 },
  { name: 'Scale-up', from: 100_000_000 },
  { name: 'Series D', from: 300_000_000 },
  { name: 'Unicorn', from: 1_000_000_000 },
]);

/** Where the company is, how far on the way to the next stage, from 0 to 1. */
export function stageOf(value: number): { stage: Stage; next: Stage | null; progress: number } {
  const i = STAGES.findLastIndex(({ from }) => value >= from);
  const stage = STAGES[i]!;
  const next = STAGES[i + 1] ?? null;
  return { stage, next, progress: next ? (value - stage.from) / (next.from - stage.from) : 1 };
}
