import { z } from 'zod';
import type { Interview } from '../../core/interview/types';

/** The stages before the whiteboard. The board itself is not kept: it is drawn again from the answers. */
const STAGES = ['clarify', 'estimate', 'decide', 'sketch', 'consequences'] as const;

const UnfinishedSchema = z.object({
  stage: z.enum(STAGES),
  position: z.number().int().nonnegative(),
  asked: z.array(z.string()),
  estimates: z.record(z.string(), z.number()),
  choices: z.record(z.string(), z.string()),
  traced: z.array(z.string()),
  slips: z.number(),
  strict: z.boolean(),
  drafts: z.record(z.string(), z.string()),
  timed: z.boolean(),
  secondsLeft: z.number(),
  seed: z.number(),
});
/** An interview that was left before its end. */
export type Unfinished = z.infer<typeof UnfinishedSchema>;
const KeptSchema = z.object({ id: z.string(), unfinished: UnfinishedSchema });

const KEY = 'five-nines-interview';

export const isKept = (stage: string): stage is Unfinished['stage'] =>
  (STAGES as readonly string[]).includes(stage);

/** Only the latest interview is kept. */
/** On the campaign road, the questions are not quite the same. */
const nameOf = ({ id, covered }: Interview) => (covered ? `${id}/campaign` : id);

export function keepUnfinished(interview: Interview, unfinished: Unfinished): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id: nameOf(interview), unfinished }));
  } catch {
    // Blocked or full storage: the interview goes on without it.
  }
}

export function forgetUnfinished(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Blocked storage has nothing to forget.
  }
}

/** What is left of this interview, if anything. */
export function unfinishedOf(interview: Interview): Unfinished | null {
  try {
    const { id, unfinished: found } = KeptSchema.parse(
      JSON.parse(localStorage.getItem(KEY) ?? 'null'),
    );
    if (id !== nameOf(interview) || found.position >= lengthOf(interview, found.stage)) {
      return null;
    }
    // Steps are kept as text, which another language or a new version of the game may have changed.
    const steps = interview.trace.steps.flat();
    return found.traced.every((step) => steps.includes(step)) ? found : { ...found, traced: [] };
  } catch {
    return null;
  }
}

function lengthOf(interview: Interview, stage: Unfinished['stage']): number {
  if (stage === 'estimate') return interview.estimates.length;
  if (stage === 'decide') return interview.decisions.length;
  return stage === 'sketch' ? 2 : 1;
}
